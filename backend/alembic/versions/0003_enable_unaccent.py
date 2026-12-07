"""Active l'extension unaccent pour la recherche insensible aux accents

Revision ID: 0003_unaccent
Revises: 0002_phase4_collector
Create Date: 2026-12-02
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0003_unaccent"
down_revision: Union[str, Sequence[str], None] = "0002_phase4_collector"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")


def downgrade() -> None:
    op.execute("DROP EXTENSION IF EXISTS unaccent")
