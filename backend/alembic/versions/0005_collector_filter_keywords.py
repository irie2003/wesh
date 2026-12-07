"""Filtre par mots-clés des sources de collecte

Revision ID: 0005_filter_keywords
Revises: 0004_phase5_matching
Create Date: 2026-12-03
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005_filter_keywords"
down_revision: Union[str, Sequence[str], None] = "0004_phase5_matching"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "collector_sources",
        sa.Column("filter_keywords", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("collector_sources", "filter_keywords")
