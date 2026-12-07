"""Phase 4 : sources de collecte et notifications enrichies

Revision ID: 0002_phase4_collector
Revises: 0001_initial_schema
Create Date: 2026-12-02
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_phase4_collector"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "collector_sources",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("url", sa.String(length=1000), nullable=False),
        sa.Column("source_type", sa.String(length=20), nullable=False, server_default="html"),
        sa.Column("item_selector", sa.String(length=300), nullable=True),
        sa.Column("title_selector", sa.String(length=300), nullable=True),
        sa.Column("link_selector", sa.String(length=300), nullable=True),
        sa.Column("organization_selector", sa.String(length=300), nullable=True),
        sa.Column("published_selector", sa.String(length=300), nullable=True),
        sa.Column("deadline_selector", sa.String(length=300), nullable=True),
        sa.Column(
            "default_sector",
            sa.String(length=120),
            nullable=False,
            server_default="IT & Solutions Numériques",
        ),
        sa.Column(
            "default_country",
            sa.String(length=80),
            nullable=False,
            server_default="Côte d'Ivoire",
        ),
        sa.Column("default_city", sa.String(length=100), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_status", sa.String(length=30), nullable=True),
        sa.Column("last_message", sa.Text(), nullable=True),
        sa.Column(
            "last_created_count", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name"),
    )

    op.add_column("notifications", sa.Column("tender_id", sa.Integer(), nullable=True))
    op.add_column(
        "notifications",
        sa.Column("kind", sa.String(length=40), nullable=False, server_default="info"),
    )
    op.add_column("notifications", sa.Column("dedup_key", sa.String(length=200), nullable=True))

    op.create_foreign_key(
        "fk_notifications_tender_id",
        "notifications",
        "tenders",
        ["tender_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        op.f("ix_notifications_tender_id"), "notifications", ["tender_id"], unique=False
    )
    op.create_index(
        op.f("ix_notifications_dedup_key"), "notifications", ["dedup_key"], unique=True
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_notifications_dedup_key"), table_name="notifications")
    op.drop_index(op.f("ix_notifications_tender_id"), table_name="notifications")
    op.drop_constraint("fk_notifications_tender_id", "notifications", type_="foreignkey")
    op.drop_column("notifications", "dedup_key")
    op.drop_column("notifications", "kind")
    op.drop_column("notifications", "tender_id")
    op.drop_table("collector_sources")
