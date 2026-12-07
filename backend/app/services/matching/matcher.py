"""Score d'adéquation d'un appel d'offres au profil de l'entreprise.

Le matching est déterministe (mots-clés, secteurs, villes) afin de rester
opérationnel sans appel LLM. Il alimente le dashboard et les notifications.
"""

from __future__ import annotations

import unicodedata
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models import Notification, Tender
from app.models.company_profile import CompanyProfile


def fold(value: str | None) -> str:
    if not value:
        return ""
    normalized = unicodedata.normalize("NFKD", value.lower())
    return "".join(char for char in normalized if not unicodedata.combining(char))


def _as_list(value) -> list[str]:
    if not value:
        return []
    if isinstance(value, str):
        return [item.strip() for item in value.split(",") if item.strip()]
    return [str(item).strip() for item in value if str(item).strip()]


def get_or_create_profile(db: Session) -> CompanyProfile:
    profile = db.get(CompanyProfile, 1)
    if profile is not None:
        return profile

    profile = CompanyProfile(
        id=1,
        company_name="",
        activities="",
        keywords=[],
        sectors=[],
        cities=[],
        excluded_keywords=[],
        min_match_score=40,
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def score_tender(tender: Tender, profile: CompanyProfile) -> tuple[int, list[str]]:
    keywords = _as_list(profile.keywords)
    sectors = _as_list(profile.sectors)
    cities = _as_list(profile.cities)
    excluded = _as_list(profile.excluded_keywords)

    haystack_title = fold(tender.title)
    haystack_org = fold(tender.organization)
    haystack_desc = fold(tender.description)
    haystack_sector = fold(tender.sector)
    haystack_city = fold(tender.city)
    haystack_all = " ".join(
        [haystack_title, haystack_org, haystack_desc, haystack_sector, haystack_city]
    )

    if not any([keywords, sectors, cities, excluded, fold(profile.activities)]):
        return 0, []

    score = 0
    reasons: list[str] = []

    title_hits = [kw for kw in keywords if fold(kw) and fold(kw) in haystack_title]
    desc_hits = [
        kw
        for kw in keywords
        if fold(kw) and fold(kw) in haystack_desc and kw not in title_hits
    ]
    if title_hits:
        gained = min(54, 18 * len(title_hits))
        score += gained
        reasons.append(
            f"Mots-clés dans le titre : {', '.join(title_hits[:4])}"
        )
    if desc_hits:
        gained = min(24, 8 * len(desc_hits))
        score += gained
        reasons.append(
            f"Mots-clés dans la description : {', '.join(desc_hits[:4])}"
        )

    activities = fold(profile.activities)
    if activities:
        activity_tokens = [token for token in activities.split() if len(token) >= 4]
        activity_hits = [token for token in activity_tokens if token in haystack_all]
        if activity_hits:
            score += min(12, 4 * len(activity_hits))
            reasons.append("Activités du profil présentes dans l'annonce")

    sector_hits = [
        sector for sector in sectors if fold(sector) and fold(sector) in haystack_sector
    ]
    if not sector_hits:
        sector_hits = [
            sector for sector in sectors if fold(sector) and fold(sector) in haystack_all
        ]
    if sector_hits:
        score += 15
        reasons.append(f"Secteur aligné : {sector_hits[0]}")

    city_hits = [
        city
        for city in cities
        if fold(city) and (fold(city) in haystack_city or fold(city) in haystack_all)
    ]
    if city_hits:
        score += 10
        reasons.append(f"Zone géographique : {city_hits[0]}")

    excluded_hits = [kw for kw in excluded if fold(kw) and fold(kw) in haystack_all]
    if excluded_hits:
        score -= 25
        reasons.append(f"Mot-clé exclu détecté : {excluded_hits[0]}")

    score = max(0, min(100, score))
    return score, reasons[:6]


class CompanyMatchingService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def apply_to_tender(
        self, tender: Tender, profile: CompanyProfile | None = None, notify: bool = True
    ) -> int:
        profile = profile or get_or_create_profile(self.db)
        score, reasons = score_tender(tender, profile)
        tender.match_score = score
        tender.match_reasons = reasons

        if notify and score >= profile.min_match_score and reasons:
            existing = self.db.scalar(
                select(Notification.id).where(
                    Notification.dedup_key == f"matched:{tender.id}"
                )
            )
            if existing is None:
                self.db.add(
                    Notification(
                        title="Opportunité alignée avec votre profil",
                        message=(
                            f"« {tender.title} » correspond à {score}% "
                            f"({reasons[0]})."
                        ),
                        level="warning" if score >= 70 else "info",
                        kind="matched_tender",
                        tender_id=tender.id,
                        dedup_key=f"matched:{tender.id}",
                    )
                )
        return score

    def rematch_all(self) -> dict:
        profile = get_or_create_profile(self.db)
        tenders = self.db.scalars(select(Tender)).all()
        updated = 0
        matched = 0
        for tender in tenders:
            previous = tender.match_score
            score = self.apply_to_tender(tender, profile, notify=True)
            if previous != score:
                updated += 1
            if score >= profile.min_match_score:
                matched += 1
        self.db.commit()
        return {
            "scanned": len(tenders),
            "updated": updated,
            "matched": matched,
            "min_match_score": profile.min_match_score,
        }


def run_matching_once() -> dict:
    db = SessionLocal()
    try:
        return CompanyMatchingService(db).rematch_all()
    finally:
        db.close()
