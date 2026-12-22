"""Bancos temporários no PostgreSQL do Docker, com o mesmo esquema que a API usa."""

import re
from pathlib import Path

import psycopg
import pytest

SERVIDOR = "postgresql://nobre:nobre@127.0.0.1:5433"
MIGRATIONS = Path(__file__).resolve().parents[2] / "back-end" / "migrations"


def aplicar_migrations(url: str) -> None:
    """Aplica a parte "Up" de cada migration do back-end, em ordem."""
    with psycopg.connect(url, autocommit=True) as conexao:
        for arquivo in sorted(MIGRATIONS.glob("*.sql")):
            subida = re.search(r"-- Up Migration(.*?)-- Down Migration", arquivo.read_text("utf-8"), re.S)
            assert subida, arquivo
            conexao.execute(subida.group(1))


def administrar(comando: str) -> None:
    """Roda um comando no banco `nobre`. Pula o teste se o PostgreSQL não estiver no ar."""
    try:
        conexao = psycopg.connect(f"{SERVIDOR}/nobre", autocommit=True, connect_timeout=3)
    except psycopg.OperationalError:
        pytest.skip('PostgreSQL indisponível. Rode "docker compose up -d --wait" na raiz do repositório.')
    with conexao:
        conexao.execute(comando)


def recriar(nome: str, modelo: str | None = None) -> str:
    administrar(f"DROP DATABASE IF EXISTS {nome} WITH (FORCE)")
    administrar(f"CREATE DATABASE {nome}" + (f" TEMPLATE {modelo}" if modelo else ""))
    return f"{SERVIDOR}/{nome}"


def apagar(nome: str) -> None:
    administrar(f"DROP DATABASE IF EXISTS {nome} WITH (FORCE)")
