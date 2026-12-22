"""A carga só aceita banco local, grava tudo ou nada e mantém o banco utilizável pela API."""

import re
from datetime import date
from pathlib import Path

import psycopg
import pytest

from gerador import carga
from gerador.carga import BancoRecusado, carregar, exigir_banco_local
from gerador.simulacao import Parametros, gerar

SERVIDOR = "postgresql://nobre:nobre@127.0.0.1:5433"
BANCO_DE_TESTE = "nobre_dados_teste"
MIGRATIONS = Path(__file__).resolve().parents[2] / "back-end" / "migrations"


class TestBancoLocal:
    @pytest.mark.parametrize(
        "url",
        [
            "postgresql://nobre:nobre@localhost:5433/nobre",
            "postgresql://nobre:nobre@127.0.0.1/nobre",
            "dbname=nobre user=nobre",
        ],
    )
    def test_aceita_banco_local(self, url):
        exigir_banco_local(url)

    @pytest.mark.parametrize(
        "url",
        [
            "postgresql://postgres:senha@db.exemplo.supabase.co:5432/postgres",
            "postgresql://nobre:nobre@10.0.0.5/nobre",
            "host=rds.amazonaws.com dbname=nobre",
        ],
    )
    def test_recusa_banco_remoto(self, url):
        with pytest.raises(BancoRecusado, match="banco local"):
            exigir_banco_local(url)

    def test_recusa_ambiente_de_producao(self, monkeypatch):
        monkeypatch.setenv("NODE_ENV", "production")
        with pytest.raises(BancoRecusado, match="production"):
            exigir_banco_local("postgresql://nobre:nobre@localhost:5433/nobre")


def aplicar_migrations(url: str) -> None:
    """Aplica a parte "Up" de cada migration do back-end, em ordem: o mesmo esquema que a API usa."""
    with psycopg.connect(url, autocommit=True) as conexao:
        for arquivo in sorted(MIGRATIONS.glob("*.sql")):
            subida = re.search(r"-- Up Migration(.*?)-- Down Migration", arquivo.read_text("utf-8"), re.S)
            assert subida, arquivo
            conexao.execute(subida.group(1))


@pytest.fixture(scope="module")
def banco():
    """Um banco vazio, recriado para estes testes e apagado no fim."""
    try:
        administracao = psycopg.connect(f"{SERVIDOR}/nobre", autocommit=True, connect_timeout=3)
    except psycopg.OperationalError:
        pytest.skip('PostgreSQL indisponível. Rode "docker compose up -d --wait" na raiz do repositório.')
    with administracao:
        administracao.execute(f"DROP DATABASE IF EXISTS {BANCO_DE_TESTE} WITH (FORCE)")
        administracao.execute(f"CREATE DATABASE {BANCO_DE_TESTE}")
    url = f"{SERVIDOR}/{BANCO_DE_TESTE}"
    aplicar_migrations(url)
    yield url
    with psycopg.connect(f"{SERVIDOR}/nobre", autocommit=True) as administracao:
        administracao.execute(f"DROP DATABASE IF EXISTS {BANCO_DE_TESTE} WITH (FORCE)")


@pytest.fixture(scope="module")
def dados():
    return gerar(Parametros(referencia=date(2026, 12, 22), meses=3))


def contar(url: str) -> dict[str, int]:
    with psycopg.connect(url) as conexao:
        return {
            tabela: conexao.execute(f"SELECT count(*) FROM {tabela}").fetchone()[0]
            for tabela in ("usuarios", "clientes", "reservas", "reservas_eventos")
        }


class TestCarga:
    def test_grava_tudo_o_que_foi_gerado(self, banco, dados):
        esperado = {
            "usuarios": len(dados.usuarios),
            "clientes": len(dados.clientes),
            "reservas": len(dados.reservas),
            "reservas_eventos": len(dados.eventos),
        }
        assert carregar(dados, banco, limpar=True) == esperado
        assert contar(banco) == esperado

    def test_status_atual_e_o_do_ultimo_evento(self, banco, dados):
        carregar(dados, banco, limpar=True)
        with psycopg.connect(banco) as conexao:
            divergentes = conexao.execute(
                """SELECT count(*) FROM reservas r
                   JOIN (SELECT DISTINCT ON (reserva_id) reserva_id, status_novo FROM reservas_eventos
                         ORDER BY reserva_id, id DESC) u ON u.reserva_id = r.id
                   WHERE u.status_novo <> r.status"""
            ).fetchone()[0]
        assert divergentes == 0

    def test_a_api_continua_criando_ids_depois_dos_gerados(self, banco, dados):
        carregar(dados, banco, limpar=True)
        with psycopg.connect(banco) as conexao:
            novo = conexao.execute(
                """INSERT INTO usuarios (nome, cpf, email, senha_hash)
                   VALUES ('Nova', '39053344705', 'nova@example.com', 'x') RETURNING id"""
            ).fetchone()[0]
            conexao.rollback()
        assert novo == len(dados.usuarios) + 1

    def test_recusa_banco_com_dados_sem_limpar(self, banco, dados):
        carregar(dados, banco, limpar=True)
        antes = contar(banco)
        with pytest.raises(BancoRecusado, match="--limpar"):
            carregar(dados, banco)
        assert contar(banco) == antes

    def test_uma_falha_no_meio_nao_deixa_nada_gravado(self, banco, dados, monkeypatch):
        carregar(dados, banco, limpar=True)
        # Uma linha que só continua no banco se a limpeza da carga com falha for desfeita.
        with psycopg.connect(banco) as conexao:
            conexao.execute(
                """INSERT INTO usuarios (nome, cpf, email, senha_hash)
                   VALUES ('Marcador', '39053344705', 'marcador@example.com', 'x')"""
            )
        originais = carga._linhas

        def com_reserva_invalida(gerados):
            tabelas = originais(gerados)
            tabela, colunas, linhas = tabelas[2]
            invalida = (10**6, 1, 2, dados.reservas[0].data_hora, "talvez", None, dados.reservas[0].criado_em, None)
            tabelas[2] = (tabela, colunas, [*linhas, invalida])
            return tabelas

        monkeypatch.setattr(carga, "_linhas", com_reserva_invalida)
        with pytest.raises(psycopg.Error):
            carregar(dados, banco, limpar=True)
        # A limpeza e os usuários já gravados foram desfeitos junto com a falha.
        assert contar(banco)["usuarios"] == len(dados.usuarios) + 1
