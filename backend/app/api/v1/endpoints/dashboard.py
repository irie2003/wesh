from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import check_database_connection, get_db
from app.models import Application, ApplicationStatus, CompanyDocument, Notification, Tender, TenderAnalysis
from app.services.matching import get_or_create_profile
from app.schemas.common import (
    DashboardAnalyticsResponse,
    DashboardSummaryResponse,
    MonthlyStatPoint,
    SectorStatPoint,
)
from app.schemas.tender import TenderOut

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

MONTH_ABBR_FR = [
    "Jan",
    "Fév",
    "Mar",
    "Avr",
    "Mai",
    "Juin",
    "Juil",
    "Août",
    "Sept",
    "Oct",
    "Nov",
    "Déc",
]


def _last_six_months_keys(now: datetime) -> list[tuple[int, int, str]]:
    keys: list[tuple[int, int, str]] = []
    year = now.year
    month = now.month
    for _ in range(6):
        keys.append((year, month, MONTH_ABBR_FR[month - 1]))
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    keys.reverse()
    return keys


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(db: Session = Depends(get_db)) -> DashboardSummaryResponse:
    if not check_database_connection():
        return DashboardSummaryResponse(
            total_tenders=0,
            analyzed_tenders=0,
            active_applications=0,
            upcoming_deadlines=0,
            company_documents_count=0,
            unread_notifications_count=0,
            matched_tenders_count=0,
            data_source="database_unavailable",
        )

    now = datetime.now(timezone.utc)
    total_tenders = db.scalar(select(func.count(Tender.id))) or 0
    analyzed_tenders = db.scalar(select(func.count(TenderAnalysis.id))) or 0
    active_applications = (
        db.scalar(
            select(func.count(Application.id)).where(
                Application.status.in_([ApplicationStatus.DRAFT, ApplicationStatus.IN_PREPARATION])
            )
        )
        or 0
    )
    upcoming_deadlines = (
        db.scalar(
            select(func.count(Tender.id)).where(
                Tender.deadline_at.is_not(None), Tender.deadline_at >= now
            )
        )
        or 0
    )
    company_documents_count = db.scalar(select(func.count(CompanyDocument.id))) or 0
    unread_notifications_count = (
        db.scalar(select(func.count(Notification.id)).where(Notification.is_read.is_(False))) or 0
    )
    profile = get_or_create_profile(db)
    matched_tenders_count = (
        db.scalar(
            select(func.count(Tender.id)).where(
                Tender.match_score.is_not(None),
                Tender.match_score >= profile.min_match_score,
            )
        )
        or 0
    )

    return DashboardSummaryResponse(
        total_tenders=total_tenders,
        analyzed_tenders=analyzed_tenders,
        active_applications=active_applications,
        upcoming_deadlines=upcoming_deadlines,
        company_documents_count=company_documents_count,
        unread_notifications_count=unread_notifications_count,
        matched_tenders_count=matched_tenders_count,
        data_source="postgresql",
    )


@router.get("/analytics", response_model=DashboardAnalyticsResponse)
def get_dashboard_analytics(db: Session = Depends(get_db)) -> DashboardAnalyticsResponse:
    now = datetime.now(timezone.utc)
    month_keys = _last_six_months_keys(now)

    if not check_database_connection():
        return DashboardAnalyticsResponse(
            monthly_series=[MonthlyStatPoint(month=label, detected=0, analyzed=0) for _, _, label in month_keys],
            sector_series=[],
            recent_tenders=[],
            recommended_tenders=[],
            upcoming_deadlines=[],
            data_source="database_unavailable",
        )

    all_tenders = db.scalars(select(Tender).options(selectinload(Tender.analysis))).all()

    monthly_detected: dict[tuple[int, int], int] = {(y, m): 0 for y, m, _ in month_keys}
    monthly_analyzed: dict[tuple[int, int], int] = {(y, m): 0 for y, m, _ in month_keys}
    sector_counts: dict[str, int] = {}

    for tender in all_tenders:
        key = (tender.created_at.year, tender.created_at.month)
        if key in monthly_detected:
            monthly_detected[key] += 1
        if tender.analysis is not None:
            a_key = (tender.analysis.analyzed_at.year, tender.analysis.analyzed_at.month)
            if a_key in monthly_analyzed:
                monthly_analyzed[a_key] += 1
        sector_counts[tender.sector] = sector_counts.get(tender.sector, 0) + 1

    monthly_series = [
        MonthlyStatPoint(
            month=label,
            detected=monthly_detected[(y, m)],
            analyzed=monthly_analyzed[(y, m)],
        )
        for y, m, label in month_keys
    ]

    sector_series = [
        SectorStatPoint(category=cat, count=count)
        for cat, count in sorted(sector_counts.items(), key=lambda item: item[1], reverse=True)
    ]

    recent = db.scalars(
        select(Tender)
        .options(selectinload(Tender.analysis))
        .order_by(Tender.created_at.desc())
        .limit(5)
    ).all()

    profile = get_or_create_profile(db)
    matched = [
        t
        for t in all_tenders
        if t.match_score is not None and t.match_score >= profile.min_match_score
    ]
    matched.sort(key=lambda t: t.match_score or 0, reverse=True)
    analyzed_with_score = [
        t for t in all_tenders if t.analysis is not None and t.analysis.relevance_score is not None
    ]
    analyzed_with_score.sort(
        key=lambda t: t.analysis.relevance_score if t.analysis and t.analysis.relevance_score is not None else 0,
        reverse=True,
    )
    recommended = matched[:5] or analyzed_with_score[:5]

    upcoming = db.scalars(
        select(Tender)
        .options(selectinload(Tender.analysis))
        .where(Tender.deadline_at.is_not(None), Tender.deadline_at >= now)
        .order_by(Tender.deadline_at.asc())
        .limit(10)
    ).all()

    return DashboardAnalyticsResponse(
        monthly_series=monthly_series,
        sector_series=sector_series,
        recent_tenders=[TenderOut.from_tender(t) for t in recent],
        recommended_tenders=[TenderOut.from_tender(t) for t in recommended],
        upcoming_deadlines=[TenderOut.from_tender(t) for t in upcoming],
        data_source="postgresql",
    )
