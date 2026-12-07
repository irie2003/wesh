import json
import re
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.core.config import settings

MAX_DOCUMENT_CHARS = 40_000


class LLMConfigurationError(RuntimeError):
    """Levée lorsque la clé API du moteur LLM n'est pas configurée."""


class LLMServiceError(RuntimeError):
    """Levée en cas d'erreur lors de l'appel au fournisseur LLM."""


class ExtractedDeadlineSchema(BaseModel):
    label: str = Field(description="Intitulé de l'échéance (ex. Dépôt des offres, Réunion d'info)")
    date_text: str = Field(description="Date et heure exactes mentionnées dans le document (format ISO si possible)")


class TenderAnalysisSchema(BaseModel):
    relevance_score: float = Field(
        ge=0,
        le=100,
        description="Score de pertinence sur 100 pour une ESN / entreprise IT en Côte d'Ivoire",
    )
    summary: str = Field(description="Synthèse exécutive claire en français de l'appel d'offres")
    key_requirements: list[str] = Field(
        description="Exigences techniques, livrables et compétences demandées"
    )
    eligibility_conditions: list[str] = Field(
        description="Conditions d'éligibilité administratives, financières et légales (RCCM, DFE, CNPS, cautions, etc.)"
    )
    extracted_deadlines: list[ExtractedDeadlineSchema] = Field(
        description="Toutes les dates limites et jalons identifiés dans le texte"
    )
    risks_and_alerts: list[str] = Field(
        description="Points de vigilance, clauses contraignantes, pénalités ou risques identifiés"
    )
    detected_title: str | None = Field(
        default=None, description="Intitulé principal de l'appel d'offres détecté dans le texte"
    )
    detected_organization: str | None = Field(
        default=None, description="Nom de l'organisme ou entreprise émettrice détecté"
    )
    detected_sector: str | None = Field(
        default=None,
        description="Domaine IT principal parmi : Cloud & Infra, Cybersécurité, Dev / ERP, Réseaux & Télécoms, Data & IA, Support & Infogérance",
    )


ANALYSIS_JSON_TEMPLATE = """{
  "relevance_score": 0,
  "summary": "synthèse exécutive en français",
  "key_requirements": ["exigence 1"],
  "eligibility_conditions": ["condition 1"],
  "extracted_deadlines": [{"label": "Dépôt des offres", "date_text": "2026-01-15 10:00"}],
  "risks_and_alerts": ["risque 1"],
  "detected_title": null,
  "detected_organization": null,
  "detected_sector": null
}"""


class LLMAnalyzerService:
    """Analyse structurée des appels d'offres et assistant conversationnel via une API LLM compatible OpenAI."""

    def _get_endpoint(self) -> str:
        api_key = settings.llm_api_key.strip()
        if not api_key:
            raise LLMConfigurationError(
                "La variable LLM_API_KEY n'est pas configurée dans l'environnement."
            )
        if api_key.startswith("hf_") and "featherless" in settings.llm_base_url:
            raise LLMConfigurationError(
                "LLM_API_KEY ressemble à un token Hugging Face (hf_...). "
                "Le modèle configuré n'est pas servi par le routeur Hugging Face : "
                "créez une clé Featherless (rc_...) sur https://featherless.ai/account/api-keys, "
                "ou configurez un endpoint d'inférence dédié avec son URL dans LLM_BASE_URL."
            )
        return f"{settings.llm_base_url.rstrip('/')}/chat/completions"

    def _chat_completion(
        self,
        messages: list[dict[str, Any]],
        temperature: float,
        max_tokens: int | None = None,
    ) -> tuple[str, str]:
        endpoint = self._get_endpoint()

        payload: dict[str, Any] = {
            "model": settings.llm_model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens or settings.llm_max_tokens,
            "stream": False,
        }

        # Paramètre vLLM/Featherless pour piloter le raisonnement Qwen3.
        # Mettre LLM_SEND_CHAT_TEMPLATE_KWARGS=false si votre fournisseur refuse ce champ.
        if settings.llm_send_chat_template_kwargs:
            payload["chat_template_kwargs"] = {
                "enable_thinking": settings.llm_enable_thinking
            }

        try:
            with httpx.Client(timeout=settings.llm_timeout_seconds) as client:
                response = client.post(
                    endpoint,
                    headers={
                        "Authorization": f"Bearer {settings.llm_api_key.strip()}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
        except httpx.TimeoutException as exc:
            raise LLMServiceError(
                f"Délai dépassé ({settings.llm_timeout_seconds:.0f}s) lors de l'appel au moteur LLM."
            ) from exc
        except httpx.HTTPError as exc:
            raise LLMServiceError(f"Impossible de joindre le moteur LLM : {exc}") from exc

        if response.status_code >= 400:
            detail = response.text.strip()
            if len(detail) > 500:
                detail = f"{detail[:500]}…"
            raise LLMServiceError(
                f"Le fournisseur LLM a renvoyé l'erreur HTTP {response.status_code} : {detail}"
            )

        try:
            body = response.json()
        except ValueError as exc:
            raise LLMServiceError("Réponse non JSON reçue depuis le fournisseur LLM.") from exc

        choices = body.get("choices") or []
        if not choices:
            raise LLMServiceError("Réponse vide reçue depuis le fournisseur LLM.")

        message = choices[0].get("message") or {}
        content = message.get("content")

        if isinstance(content, list):
            content = "".join(
                part.get("text", "") for part in content if isinstance(part, dict)
            )

        text = (content or "").strip()
        if not text:
            # Certains serveurs vLLM placent la réponse dans reasoning_content.
            text = (message.get("reasoning_content") or "").strip()

        if not text:
            raise LLMServiceError("Réponse vide reçue depuis le fournisseur LLM.")

        return text, str(body.get("model") or settings.llm_model)

    @staticmethod
    def _iter_json_objects(text: str):
        """Génère les objets JSON de premier niveau, même entourés de texte de raisonnement."""
        depth = 0
        start: int | None = None
        in_string = False
        escaped = False

        for index, char in enumerate(text):
            if in_string:
                if escaped:
                    escaped = False
                elif char == "\\":
                    escaped = True
                elif char == '"':
                    in_string = False
                continue

            if char == '"':
                in_string = True
            elif char == "{":
                if depth == 0:
                    start = index
                depth += 1
            elif char == "}" and depth > 0:
                depth -= 1
                if depth == 0 and start is not None:
                    yield text[start : index + 1]
                    start = None

    @classmethod
    def _extract_json_object(cls, raw_text: str) -> dict[str, Any]:
        candidate = raw_text.strip()

        fenced = re.search(r"```(?:json)?\s*(.*?)```", candidate, re.DOTALL | re.IGNORECASE)
        if fenced:
            candidate = fenced.group(1).strip()

        parsed_objects: list[dict[str, Any]] = []
        for raw_object in cls._iter_json_objects(candidate):
            try:
                parsed = json.loads(raw_object)
            except json.JSONDecodeError:
                continue
            if isinstance(parsed, dict):
                parsed_objects.append(parsed)

        if not parsed_objects:
            raise LLMServiceError(
                f"Aucun objet JSON exploitable dans la réponse du modèle : {candidate[:300]}"
            )

        # Le modèle de raisonnement peut produire un exemple puis la réponse finale :
        # on privilégie le dernier objet contenant les clés attendues.
        for parsed in reversed(parsed_objects):
            if "relevance_score" in parsed and "summary" in parsed:
                return parsed

        return parsed_objects[-1]

    def analyze_document(
        self,
        document_text: str,
        company_context: str | None = None,
    ) -> dict[str, Any]:
        cleaned = document_text.strip()
        if not cleaned:
            raise ValueError("Le texte à analyser est vide.")

        if len(cleaned) > MAX_DOCUMENT_CHARS:
            cleaned = cleaned[:MAX_DOCUMENT_CHARS]

        system_instruction = (
            "Tu es un expert senior en réponse aux appels d'offres informatiques (IT) en Côte d'Ivoire. "
            "Analyse rigoureusement le dossier fourni en français. "
            "N'invente aucune information absente du texte : si une information (ex. budget ou date) "
            "n'apparaît pas, indique-le explicitement ou ne la fabrique pas. "
            "Évalue la pertinence (0 à 100) pour une entreprise de services numériques / intégrateur IT. "
            "Tu réponds UNIQUEMENT avec un objet JSON valide, sans texte avant ou après, "
            "sans conclusion et sans balises Markdown."
        )

        prompt_parts = [
            "Analyse cet appel d'offres / document TdR / DAO et extrais les informations structurées.",
            "Respecte exactement ce format JSON (mêmes clés, mêmes types) :\n" + ANALYSIS_JSON_TEMPLATE,
        ]
        if company_context and company_context.strip():
            prompt_parts.append(f"Contexte de l'entreprise candidate :\n{company_context.strip()}")
        prompt_parts.append(f"Contenu du document :\n{cleaned}")

        raw_text, model_name = self._chat_completion(
            messages=[
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": "\n\n".join(prompt_parts)},
            ],
            temperature=settings.llm_temperature,
        )

        payload = self._extract_json_object(raw_text)
        try:
            data = TenderAnalysisSchema.model_validate(payload).model_dump()
        except Exception as exc:
            raise LLMServiceError(
                f"La réponse du modèle ne respecte pas le schéma attendu : {exc}"
            ) from exc

        data["model_used"] = model_name
        return data

    def chat_assistant(
        self,
        message: str,
        context_text: str | None = None,
        history: list[dict[str, str]] | None = None,
    ) -> str:
        user_message = message.strip()
        if not user_message:
            raise ValueError("Le message ne peut pas être vide.")

        system_instruction = (
            "Tu es l'assistant IA de TENDER AI, spécialisé dans les appels d'offres privés "
            "du secteur informatique et des solutions IT en Côte d'Ivoire. "
            "Réponds en français, de manière claire, structurée et actionnable. "
            "Appuie-toi en priorité sur le contexte fourni (appel d'offres, analyse IA, "
            "documents de l'entreprise). Si une donnée n'est pas présente dans le contexte, "
            "dis-le honnêtement sans inventer de faits."
        )

        messages: list[dict[str, Any]] = [{"role": "system", "content": system_instruction}]

        if context_text and context_text.strip():
            messages.append(
                {
                    "role": "user",
                    "content": f"Contexte disponible dans la plateforme :\n{context_text.strip()}",
                }
            )
            messages.append(
                {
                    "role": "assistant",
                    "content": "Bien compris, je m'appuierai sur ce contexte pour répondre précisément.",
                }
            )

        for turn in history or []:
            role = "assistant" if turn.get("role") == "assistant" else "user"
            text = (turn.get("content") or "").strip()
            if text:
                messages.append({"role": role, "content": text})

        messages.append({"role": "user", "content": user_message})

        answer, _ = self._chat_completion(messages=messages, temperature=0.3)
        return answer
