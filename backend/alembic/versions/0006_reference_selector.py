"""Sélecteur de référence des avis pour les sources de collecte

Revision ID: 0006_reference_selector
Revises: 0005_filter_keywords
Create Date: 2026-12-03
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006_reference_selector"
down_revision: Union[str, Sequence[str], None] = "0005_filter_keywords"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "collector_sources",
        sa.Column("reference_selector", sa.String(length=300), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("collector_sources", "reference_selector")
