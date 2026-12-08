from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings


class Base(DeclarativeBase):
    """Classe de base déclarative pour tous les modèles SQLAlchemy."""


_connect_args: dict[str, object] = {}
if settings.database_url.startswith("postgresql+psycopg://"):
    # psycopg 3 met en cache des requêtes préparées côté serveur, ce qui casse
    # les poolers en mode transaction (Neon "-pooler", PgBouncer) : on désactive
    # la préparation automatique, sans impact fonctionnel.
    _connect_args["prepare_threshold"] = None

engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    # Les connexions inactives coupées par un proxy/pooler (Neon, PgBouncer,
    # Docker) provoquent des ECONNRESET : on recycle avant que ça n'arrive.
    pool_recycle=300,
    connect_args=_connect_args,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Fournit une session de base de données par requête."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_database_connection() -> bool:
    """Teste la connectivité PostgreSQL sans lever d'exception bloquante."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
