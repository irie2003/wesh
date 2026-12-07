"""Phase 5 : profil entreprise et scores de matching

Revision ID: 0004_phase5_matching
Revises: 0003_unaccent
Create Date: 2026-12-02
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_phase5_matching"
down_revision: Union[str, Sequence[str], None] = "0003_unaccent"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "company_profiles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("company_name", sa.String(length=200), nullable=False, server_default=""),
        sa.Column("activities", sa.Text(), nullable=False, server_default=""),
        sa.Column("keywords", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.Column("sectors", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.Column("cities", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.Column(
            "excluded_keywords",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'[]'::json"),
        ),
        sa.Column("min_match_score", sa.Integer(), nullable=False, server_default="40"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.add_column("tenders", sa.Column("match_score", sa.Integer(), nullable=True))
    op.add_column("tenders", sa.Column("match_reasons", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("tenders", "match_reasons")
    op.drop_column("tenders", "match_score")
    op.drop_table("company_profiles")
