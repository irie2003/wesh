"""Collecte automatisée d'appels d'offres (Phase 4).

Deux stratégies sont supportées :

- ``html`` : rendu d'une page publique avec Playwright (Chromium) puis extraction
  des cartes d'appels d'offres via des sélecteurs CSS configurables.
- ``rss`` : lecture directe d'un flux RSS/Atom avec ``httpx`` (aucun navigateur requis).

Les appels d'offres collectés sont dédoublonnés avant insertion et une notification
est créée pour chaque nouvelle détection.
"""

from __future__ import annotations

import importlib.util
import logging
import os
import re
import unicodedata
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from functools import lru_cache
from urllib.parse import urljoin
from xml.etree import ElementTree

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.models import CollectorSource, Notification, Tender, TenderStatus

logger = logging.getLogger(__name__)

FRENCH_MONTHS = {
    "janvier": 1,
    "fevrier": 2,
    "février": 2,
    "mars": 3,
    "avril": 4,
    "mai": 5,
    "juin": 6,
    "juillet": 7,
    "aout": 8,
    "août": 8,
    "septembre": 9,
    "octobre": 10,
    "novembre": 11,
    "decembre": 12,
    "décembre": 12,
}


class CollectorError(RuntimeError):
    """Erreur fonctionnelle levée pendant une collecte."""


def _clean_text(value: str | None) -> str | None:
    if value is None:
        return None
    text = re.sub(r"\s+", " ", value).strip()
    return text or None


def _fold(value: str | None) -> str:
    """Minuscules sans accents, pour un filtrage tolérant (ex. « réseau » = « reseau »)."""
    if not value:
        return ""
    normalized = unicodedata.normalize("NFKD", value.lower())
    return "".join(char for char in normalized if not unicodedata.combining(char))


def _strip_html(value: str | None) -> str | None:
    if not value:
        return None
    text = re.sub(r"<[^>]+>", " ", value)
    return _clean_text(text)


def _ensure_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def parse_datetime(value: str | None) -> datetime | None:
    """Convertit les formats de date courants (ISO, RFC 822, français) en UTC."""
    if not value:
        return None
    text = str(value).strip()
    if not text:
        return None

    # RFC 822, très courant dans les flux RSS.
    try:
        parsed = parsedate_to_datetime(text)
        if parsed is not None:
            return _ensure_utc(parsed)
    except (TypeError, ValueError):
        pass

    # ISO 8601 (avec ou sans fuseau).
    try:
        return _ensure_utc(datetime.fromisoformat(text.replace("Z", "+00:00")))
    except ValueError:
        pass

    # Heure éventuelle (ex. « 10h00 » ou « 10:00 »).
    time_match = re.search(r"(\d{1,2})\s*[h:]\s*(\d{2})", text, re.IGNORECASE)
    hour = int(time_match.group(1)) if time_match else 0
    minute = int(time_match.group(2)) if time_match else 0

    # Format numérique : jj/mm/aaaa ou jj-mm-aaaa.
    numeric = re.search(r"(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})", text)
    if numeric:
        day, month, year = int(numeric.group(1)), int(numeric.group(2)), int(numeric.group(3))
        if year < 100:
            year += 2000
        try:
            return datetime(year, month, day, hour, minute, tzinfo=timezone.utc)
        except ValueError:
            pass

    # Format français : « 15 janvier 2026 ».
    french = re.search(r"(\d{1,2})\s+([A-Za-zÀ-ÿ]+)\s+(\d{4})", text, re.IGNORECASE)
    if french:
        month = FRENCH_MONTHS.get(french.group(2).lower())
        if month:
            try:
                return datetime(
                    int(french.group(3)), month, int(french.group(1)), hour, minute, tzinfo=timezone.utc
                )
            except ValueError:
                pass

    return None


@lru_cache(maxsize=1)
def _detect_playwright() -> tuple[bool, bool, str | None]:
    """Retourne (paquet installé, navigateur installé, message d'erreur)."""
    if importlib.util.find_spec("playwright") is None:
        return False, False, "Le paquet Playwright n'est pas installé."
    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as playwright:
            executable = playwright.chromium.executable_path
            if executable and os.path.exists(executable):
                return True, True, None
            return True, False, "Chromium n'est pas téléchargé pour Playwright."
    except Exception as exc:  # pragma: no cover - dépend de l'environnement
        return True, False, f"Playwright indisponible : {exc}"


def run_collector_once() -> dict:
    """Exécute une passe de collecte dans une session autonome (tâche de fond)."""
    db = SessionLocal()
    try:
        return TenderCollectorService(db).collect_all()
    finally:
        db.close()


def collector_status() -> dict:
    installed, browser, message = _detect_playwright()
    http_fallback = importlib.util.find_spec("bs4") is not None
    if not browser and http_fallback and message:
        message = (
            f"{message} Repli HTTP (BeautifulSoup) actif pour les pages HTML statiques."
        )
    return {
        "playwright_installed": installed,
        "browser_installed": browser,
        "http_fallback_installed": http_fallback,
        "message": message,
    }


class TenderCollectorService:
    """Orchestre la collecte des sources configurées et l'insertion en base."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # ------------------------------------------------------------------ public
    def collect_all(self, source_ids: list[int] | None = None) -> dict:
        if not settings.collector_enabled:
            return {
                "results": [],
                "total_fetched": 0,
                "total_created": 0,
                "total_skipped": 0,
                "total_expired": 0,
                "total_filtered": 0,
                "status": "disabled",
                "message": "La collecte automatisée est désactivée (COLLECTOR_ENABLED=false).",
            }

        stmt = select(CollectorSource).where(CollectorSource.active.is_(True))
        if source_ids:
            stmt = stmt.where(CollectorSource.id.in_(source_ids))
        sources = self.db.scalars(stmt.order_by(CollectorSource.name)).all()

        if not sources:
            return {
                "results": [],
                "total_fetched": 0,
                "total_created": 0,
                "total_skipped": 0,
                "total_expired": 0,
                "total_filtered": 0,
                "status": "ok",
                "message": "Aucune source active à collecter.",
            }

        results = [self._collect_one(source) for source in sources]
        return {
            "results": results,
            "total_fetched": sum(r["fetched"] for r in results),
            "total_created": sum(r["created"] for r in results),
            "total_skipped": sum(r["skipped"] for r in results),
            "total_expired": sum(r.get("expired", 0) for r in results),
            "total_filtered": sum(r.get("filtered", 0) for r in results),
            "status": "ok",
            "message": None,
        }

    # ----------------------------------------------------------------- private
    def _collect_one(self, source: CollectorSource) -> dict:
        now = datetime.now(timezone.utc)
        try:
            raw_items = (
                self._fetch_rss(source)
                if source.source_type == "rss"
                else self._fetch_html(source)
            )
        except CollectorError as exc:
            return self._finish_error(source, now, str(exc))
        except Exception as exc:  # pragma: no cover - robustesse réseau
            return self._finish_error(source, now, f"Erreur inattendue : {exc}")

        fetched = len(raw_items)
        expired = 0
        filtered = 0

        # Filtre optionnel par mots-clés sur l'intitulé (sources généralistes).
        keywords = [
            keyword.strip()
            for keyword in (source.filter_keywords or "").split(",")
            if keyword.strip()
        ]
        if keywords:
            folded_keywords = [_fold(keyword) for keyword in keywords]
            relevant: list[dict] = []
            for item in raw_items:
                title = _fold(item.get("title"))
                if any(keyword in title for keyword in folded_keywords):
                    relevant.append(item)
                else:
                    filtered += 1
            raw_items = relevant

        # Ne conserve que les opportunités encore ouvertes (échéance à venir).
        if settings.collector_skip_expired:
            active_items: list[dict] = []
            for item in raw_items:
                deadline = parse_datetime(item.get("deadline_at"))
                if deadline is not None and deadline < now:
                    expired += 1
                    continue
                active_items.append(item)
            raw_items = active_items

        # Les avis les plus urgents d'abord, puis on limite le volume par source.
        def _deadline_sort_key(item: dict):
            deadline = parse_datetime(item.get("deadline_at"))
            return (deadline is None, deadline or datetime.max.replace(tzinfo=timezone.utc))

        raw_items.sort(key=_deadline_sort_key)
        raw_items = raw_items[: settings.collector_max_items_per_source]

        created = 0
        skipped = expired
        for item in raw_items:
            try:
                with self.db.begin_nested():
                    if self._upsert(source, item):
                        created += 1
                    else:
                        skipped += 1
            except Exception:
                skipped += 1

        if fetched == 0:
            status = "partial"
            message = (
                "Aucun appel d'offres extrait. Vérifiez les sélecteurs CSS "
                "ou la structure de la page."
            )
        elif not raw_items:
            status = "partial"
            parts = []
            if filtered:
                parts.append(f"{filtered} avis hors périmètre écarté(s)")
            if expired:
                parts.append(f"{expired} avis expiré(s) ignoré(s)")
            message = (
                " ; ".join(parts) + " ; aucun avis actif à enregistrer."
                if parts
                else "Aucun avis actif à enregistrer."
            )
        else:
            status = "success"
            message = None

        source.last_run_at = now
        source.last_status = status
        source.last_message = message
        source.last_created_count = created
        self.db.commit()

        return {
            "source_id": source.id,
            "source_name": source.name,
            "fetched": fetched,
            "created": created,
            "skipped": skipped,
            "expired": expired,
            "filtered": filtered,
            "status": status,
            "message": message,
        }

    def _finish_error(self, source: CollectorSource, now: datetime, message: str) -> dict:
        self.db.rollback()
        source.last_run_at = now
        source.last_status = "error"
        source.last_message = message[:1000]
        source.last_created_count = 0
        self.db.commit()
        return {
            "source_id": source.id,
            "source_name": source.name,
            "fetched": 0,
            "created": 0,
            "skipped": 0,
            "expired": 0,
            "filtered": 0,
            "status": "error",
            "message": message[:1000],
        }

    def _upsert(self, source: CollectorSource, item: dict) -> bool:
        """Insère un appel d'offres s'il est nouveau. Retourne True si créé."""
        title = _clean_text(item.get("title"))
        if not title:
            return False

        source_url = _clean_text(item.get("source_url"))
        reference = _clean_text(item.get("reference"))
        organization = (_clean_text(item.get("organization")) or source.name)[:200]
        deadline_at = parse_datetime(item.get("deadline_at"))

        # Un lien de repli identique à la page source (portails sans lien par avis,
        # ex. DGMP) ne peut pas servir de clé de dédoublonnage : toutes les annonces
        # partageraient la même URL. On se rabat alors sur la référence/l'intitulé.
        dedup_url = source_url
        if dedup_url and source.url and dedup_url.rstrip("/") == source.url.rstrip("/"):
            dedup_url = None

        existing = None
        if dedup_url:
            existing = self.db.scalar(select(Tender).where(Tender.source_url == dedup_url))
        if existing is None and reference:
            # Un même portail peut réutiliser un intitulé générique pour plusieurs avis :
            # le numéro d'avis est alors le seul identifiant fiable.
            existing = self.db.scalar(
                select(Tender).where(
                    Tender.source_name == source.name,
                    Tender.reference == reference[:120],
                )
            )
        if existing is None:
            conditions = [
                Tender.source_name == source.name,
                Tender.title == title[:300],
                Tender.organization == organization,
            ]
            conditions.append(
                Tender.deadline_at == deadline_at
                if deadline_at is not None
                else Tender.deadline_at.is_(None)
            )
            existing = self.db.scalar(select(Tender).where(*conditions))
        if existing is not None:
            # Auto-guérison : les avis collectés avant l'ajout du lien source
            # reçoivent leur URL de consultation au prochain passage.
            if source_url and not existing.source_url:
                existing.source_url = source_url
                self.db.flush()
            return False

        tender = Tender(
            reference=reference[:120] if reference else None,
            title=title[:300],
            organization=organization,
            sector=(_clean_text(item.get("sector")) or source.default_sector)[:120],
            country=(_clean_text(item.get("country")) or source.default_country)[:80],
            city=_clean_text(item.get("city")) or source.default_city,
            source_name=source.name,
            source_url=source_url,
            description=_clean_text(item.get("description")),
            estimated_budget=_clean_text(item.get("estimated_budget")),
            published_at=parse_datetime(item.get("published_at")),
            deadline_at=deadline_at,
            status=TenderStatus.DETECTED,
        )
        self.db.add(tender)
        self.db.flush()

        from app.services.matching import CompanyMatchingService

        CompanyMatchingService(self.db).apply_to_tender(tender, notify=True)

        self.db.add(
            Notification(
                title="Nouvel appel d'offres détecté",
                message=f"« {tender.title} » — source : {source.name}.",
                level="info",
                kind="new_tender",
                tender_id=tender.id,
                dedup_key=f"new_tender:{tender.id}",
            )
        )
        return True

    # ------------------------------------------------------------ HTML source
    def _fetch_html(self, source: CollectorSource) -> list[dict]:
        """Récupère une source HTML : Playwright si disponible, sinon HTTP simple.

        Le repli HTTP permet à l'hébergement serverless (Vercel) de collecter les
        portails dont le tableau est rendu côté serveur (cas du DGMP).
        """
        if not (source.item_selector or "").strip():
            raise CollectorError("item_selector manquant pour cette source HTML.")

        try:
            return self._fetch_html_playwright(source)
        except Exception as playwright_error:  # noqa: BLE001 - on tente le repli
            logger.warning(
                "Playwright indisponible ou en échec (%s) : repli HTTP pour %s",
                playwright_error,
                source.url,
            )
            try:
                return self._fetch_html_httpx(source)
            except CollectorError as http_error:
                raise CollectorError(
                    f"Échec de la collecte HTML (Playwright : {playwright_error} ; "
                    f"HTTP : {http_error})."
                ) from http_error

    def _fetch_html_http_headers(self) -> dict[str, str]:
        return {
            "User-Agent": settings.collector_user_agent,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.7",
            "Connection": "keep-alive",
        }

    def _fetch_html_httpx(self, source: CollectorSource) -> list[dict]:
        """Extraction sans navigateur (BeautifulSoup) pour les pages statiques."""
        try:
            from bs4 import BeautifulSoup
        except ImportError as exc:  # pragma: no cover
            raise CollectorError(
                "Ni Playwright ni BeautifulSoup ne sont installés : collecte HTML impossible."
            ) from exc

        timeout = settings.collector_timeout_seconds
        response = None
        last_error: Exception | None = None
        # Une coupure TCP (ECONNRESET) est fréquente sur les portails publics :
        # on retente une fois avant d'abandonner.
        for attempt in range(2):
            try:
                response = httpx.get(
                    source.url,
                    headers=self._fetch_html_http_headers(),
                    timeout=timeout,
                    follow_redirects=True,
                )
                response.raise_for_status()
                break
            except httpx.HTTPError as exc:
                last_error = exc
                response = None
                if attempt == 0:
                    continue

        if response is None:
            raise CollectorError(f"Page HTML inaccessible : {last_error}")

        try:
            soup = BeautifulSoup(response.text, "lxml")
        except Exception:
            soup = BeautifulSoup(response.text, "html.parser")

        elements = soup.select(source.item_selector)[:2000]
        items: list[dict] = []

        def pick(element, selector: str | None) -> str | None:
            if not selector:
                return None
            target = element.select_one(selector)
            return target.get_text(" ", strip=True) if target else None

        for element in elements:
            link_element = (
                element.select_one(source.link_selector)
                if source.link_selector
                else element.find("a")
            )
            href = (link_element.get("href") if link_element else None) or element.get("href")

            text = element.get_text(" ", strip=True)
            title = _clean_text(pick(element, source.title_selector)) or _clean_text(text)
            if not title:
                continue

            items.append(
                {
                    "title": title,
                    "source_url": urljoin(source.url, href) if href else source.url,
                    "reference": _clean_text(pick(element, source.reference_selector)),
                    "organization": _clean_text(pick(element, source.organization_selector)),
                    "published_at": _clean_text(pick(element, source.published_selector)),
                    "deadline_at": _clean_text(pick(element, source.deadline_selector)),
                    "description": (_clean_text(text) or "")[:4000] or None,
                }
            )

        return items

    def _fetch_html_playwright(self, source: CollectorSource) -> list[dict]:
        if not (source.item_selector or "").strip():
            raise CollectorError("item_selector manquant pour cette source HTML.")

        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:  # pragma: no cover
            raise CollectorError(
                "Playwright n'est pas installé dans l'environnement backend."
            ) from exc

        timeout_ms = int(settings.collector_timeout_seconds * 1000)
        items: list[dict] = []

        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(headless=True)
                try:
                    page = browser.new_page(
                        user_agent=settings.collector_user_agent, locale="fr-FR"
                    )
                    page.goto(source.url, timeout=timeout_ms, wait_until="domcontentloaded")
                    try:
                        page.wait_for_selector(source.item_selector, timeout=timeout_ms)
                    except Exception:
                        # La page peut charger les éléments plus tard : on tente quand même.
                        pass
                    # Certaines pages remplissent leur tableau en JavaScript (DataTables).
                    if settings.collector_render_delay_ms > 0:
                        page.wait_for_timeout(settings.collector_render_delay_ms)
                    # DataTables ne garde que 10 lignes dans le DOM : on demande
                    # l'affichage de toutes les entrées avant l'extraction.
                    try:
                        page.evaluate(
                            """() => {
                                const jq = window.jQuery;
                                if (!jq || !jq.fn || !jq.fn.dataTable) return 0;
                                let count = 0;
                                jq('table').each(function () {
                                    if (jq.fn.DataTable.isDataTable(this)) {
                                        jq(this).DataTable().page.len(-1).draw(false);
                                        count += 1;
                                    }
                                });
                                return count;
                            }"""
                        )
                        if settings.collector_render_delay_ms > 0:
                            page.wait_for_timeout(500)
                    except Exception:
                        # Page sans jQuery/DataTables : on continue normalement.
                        pass
                    # Extraction en une seule passe JavaScript : beaucoup plus rapide
                    # qu'un aller-retour Playwright par cellule.
                    raw_elements = page.evaluate(
                        """(cfg) => {
                            const pick = (el, selector) => {
                                if (!selector) return null;
                                const target = el.querySelector(selector);
                                return target ? target.textContent : null;
                            };
                            return Array.from(document.querySelectorAll(cfg.item))
                                .slice(0, 2000)
                                .map((el) => {
                                    const linkEl = cfg.link
                                        ? el.querySelector(cfg.link)
                                        : el.querySelector('a');
                                    const href =
                                        (linkEl && linkEl.getAttribute('href')) ||
                                        el.getAttribute('href');
                                    return {
                                        title: pick(el, cfg.title),
                                        text: el.textContent,
                                        href: href,
                                        reference: pick(el, cfg.reference),
                                        organization: pick(el, cfg.organization),
                                        published_at: pick(el, cfg.published),
                                        deadline_at: pick(el, cfg.deadline),
                                    };
                                });
                        }""",
                        {
                            "item": source.item_selector,
                            "title": source.title_selector,
                            "link": source.link_selector,
                            "reference": source.reference_selector,
                            "organization": source.organization_selector,
                            "published": source.published_selector,
                            "deadline": source.deadline_selector,
                        },
                    )
                    for raw in raw_elements:
                        title = _clean_text(raw.get("title")) or _clean_text(raw.get("text"))
                        if not title:
                            continue
                        href = raw.get("href")
                        # Beaucoup de portails (ex. tableau DGMP) n'exposent aucun lien
                        # par avis. Dans ce cas on pointe vers la page source elle-même
                        # pour que l'utilisateur puisse consulter l'appel d'offres.
                        source_url = urljoin(source.url, href) if href else source.url
                        items.append(
                            {
                                "title": title,
                                "source_url": source_url,
                                "reference": _clean_text(raw.get("reference")),
                                "organization": _clean_text(raw.get("organization")),
                                "published_at": _clean_text(raw.get("published_at")),
                                "deadline_at": _clean_text(raw.get("deadline_at")),
                                "description": (_clean_text(raw.get("text")) or "")[:4000] or None,
                            }
                        )
                finally:
                    browser.close()
        except CollectorError:
            raise
        except Exception as exc:
            raise CollectorError(
                "Impossible de lancer Chromium pour Playwright. "
                "Exécutez `playwright install --with-deps chromium` dans le conteneur backend. "
                f"Détail : {exc}"
            ) from exc

        return items

    def _item_from_element(self, element, source: CollectorSource) -> dict | None:
        try:
            title = self._element_text(element, source.title_selector)
            if not title:
                title = _clean_text(element.text_content())
            if not title:
                return None

            link_element = (
                element.query_selector(source.link_selector)
                if source.link_selector
                else element.query_selector("a")
            )
            href = link_element.get_attribute("href") if link_element else None
            if not href:
                # L'élément peut être lui-même le lien (ex. carte <a href="...">).
                href = element.get_attribute("href")
            # Pas de lien par ligne (ex. tableau DGMP) : on pointe vers la page
            # source pour permettre la consultation de l'avis.
            source_url = urljoin(source.url, href) if href else source.url

            return {
                "title": title,
                "source_url": source_url,
                "organization": self._element_text(element, source.organization_selector),
                "published_at": self._element_text(element, source.published_selector),
                "deadline_at": self._element_text(element, source.deadline_selector),
                "description": _clean_text(element.text_content())[:4000],
            }
        except Exception:
            return None

    @staticmethod
    def _element_text(element, selector: str | None) -> str | None:
        if not selector:
            return None
        try:
            target = element.query_selector(selector)
            return _clean_text(target.text_content()) if target else None
        except Exception:
            return None

    # ------------------------------------------------------------- RSS source
    def _fetch_rss(self, source: CollectorSource) -> list[dict]:
        try:
            response = httpx.get(
                source.url,
                headers={"User-Agent": settings.collector_user_agent},
                timeout=settings.collector_timeout_seconds,
                follow_redirects=True,
            )
            response.raise_for_status()
        except httpx.HTTPError as exc:
            raise CollectorError(f"Flux RSS inaccessible : {exc}") from exc

        try:
            root = ElementTree.fromstring(response.content)
        except ElementTree.ParseError as exc:
            raise CollectorError(f"Flux RSS invalide : {exc}") from exc

        entries = root.findall(".//item")
        atom_ns = "{http://www.w3.org/2005/Atom}"
        if not entries:
            entries = root.findall(f".//{atom_ns}entry")

        items: list[dict] = []
        # Plafond de sécurité uniquement : le tri/filtrage final se fait après.
        for entry in entries[:500]:
            title = _find_text(entry, "title") or _find_text(entry, f"{atom_ns}title")
            if not title:
                continue

            link = _find_text(entry, "link")
            if not link:
                atom_link = entry.find(f"{atom_ns}link")
                if atom_link is not None:
                    link = atom_link.get("href")

            published = (
                _find_text(entry, "pubDate")
                or _find_text(entry, f"{atom_ns}updated")
                or _find_text(entry, f"{atom_ns}published")
            )
            description = (
                _strip_html(_find_text(entry, "description"))
                or _strip_html(_find_text(entry, f"{atom_ns}summary"))
                or _strip_html(_find_text(entry, f"{atom_ns}content"))
            )

            items.append(
                {
                    "title": title,
                    "source_url": urljoin(source.url, link) if link else source.url,
                    "organization": None,
                    "published_at": published,
                    "deadline_at": None,
                    "description": description,
                }
            )
        return items


def _find_text(element, tag: str) -> str | None:
    child = element.find(tag)
    if child is None:
        return None
    return _clean_text(child.text)
