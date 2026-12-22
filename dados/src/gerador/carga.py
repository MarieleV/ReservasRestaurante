"""Carrega os dados gerados no PostgreSQL da API, em lote, com COPY."""

from __future__ import annotations

import os
from collections.abc import Iterable, Sequence

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict

from .simulacao import DadosGerados

# 127.0.0.1, e não localhost: no Windows, localhost tenta antes o IPv6, que o Docker não expõe, e cada
# conexão espera 2 segundos até desistir.
BANCO_PADRAO = "postgresql://nobre:nobre@127.0.0.1:5433/nobre"
SERVIDORES_LOCAIS = {"localhost", "127.0.0.1", "::1"}

# Igual para todas as contas geradas, para quem quiser entrar na API com uma delas: "senha-ficticia".
# Calculado com o bcrypt do back-end, de custo 10.
HASH_DA_SENHA = "$2b$10$SW9FwsDhLdgZOLiIETGaPewJjJIaDjd40FJkJMyT9L60mrB9pJknW"


class BancoRecusado(Exception):
    """O banco não é local, ou já tem dados que a carga apagaria."""


def exigir_banco_local(url: str) -> None:
    """Os dados são fictícios, mas a carga apaga tabelas: nunca deve atingir um banco de verdade."""
    if os.environ.get("NODE_ENV") == "production":
        raise BancoRecusado("A carga não roda com NODE_ENV=production.")
    servidor = conninfo_to_dict(url).get("host") or "localhost"
    if servidor not in SERVIDORES_LOCAIS:
        raise BancoRecusado(f"A carga só roda em um banco local, e o servidor informado é {servidor}.")


def _linhas(dados: DadosGerados) -> list[tuple[str, Sequence[str], Iterable[tuple]]]:
    """Tabela, colunas e linhas, na ordem em que as chaves estrangeiras exigem."""
    return [
        (
            "usuarios",
            ("id", "nome", "cpf", "email", "telefone", "senha_hash", "criado_em", "atualizado_em"),
            (
                (u.id, u.nome, u.cpf, u.email, u.telefone, HASH_DA_SENHA, u.criado_em, u.criado_em)
                for u in dados.usuarios
            ),
        ),
        (
            "clientes",
            ("id", "usuario_id", "criado_em", "atualizado_em"),
            ((c.id, c.usuario_id, c.criado_em, c.criado_em) for c in dados.clientes),
        ),
        (
            "reservas",
            ("id", "cliente_id", "numero_pessoas", "data_hora", "status", "observacoes", "criado_em", "atualizado_em"),
            (
                (
                    r.id,
                    r.cliente_id,
                    r.numero_pessoas,
                    r.data_hora,
                    r.status,
                    r.observacoes,
                    r.criado_em,
                    r.atualizado_em,
                )
                for r in dados.reservas
            ),
        ),
        (
            "reservas_eventos",
            ("id", "reserva_id", "status_anterior", "status_novo", "autor", "ocorrido_em"),
            ((e.id, e.reserva.id, e.status_anterior, e.status_novo, e.autor, e.ocorrido_em) for e in dados.eventos),
        ),
    ]


def carregar(dados: DadosGerados, url: str = BANCO_PADRAO, limpar: bool = False) -> dict[str, int]:
    """Grava tudo em uma transação: se algo falhar, o banco fica como estava.

    Sem `limpar`, recusa um banco que já tenha usuários. Com `limpar`, apaga todos os dados antes.
    Devolve quantas linhas entraram em cada tabela.
    """
    exigir_banco_local(url)
    contagem = {}
    with psycopg.connect(url) as conexao, conexao.cursor() as cursor:
        if limpar:
            cursor.execute("TRUNCATE usuarios RESTART IDENTITY CASCADE")
        elif cursor.execute("SELECT EXISTS (SELECT 1 FROM usuarios)").fetchone()[0]:
            raise BancoRecusado("O banco já tem usuários. Use --limpar para apagar tudo e carregar de novo.")

        for tabela, colunas, linhas in _linhas(dados):
            # O COPY não grava em colunas GENERATED ALWAYS AS IDENTITY. Os dados passam por uma tabela
            # temporária e entram com OVERRIDING SYSTEM VALUE, mantendo os ids gerados.
            temporaria = sql.Identifier(f"carga_{tabela}")
            lista = sql.SQL(", ").join(map(sql.Identifier, colunas))
            cursor.execute(
                sql.SQL("CREATE TEMP TABLE {} ON COMMIT DROP AS SELECT {} FROM {} WITH NO DATA").format(
                    temporaria, lista, sql.Identifier(tabela)
                )
            )
            with cursor.copy(sql.SQL("COPY {} ({}) FROM STDIN").format(temporaria, lista)) as copia:
                for linha in linhas:
                    copia.write_row(linha)
            cursor.execute(
                sql.SQL("INSERT INTO {} ({}) OVERRIDING SYSTEM VALUE SELECT {} FROM {}").format(
                    sql.Identifier(tabela), lista, lista, temporaria
                )
            )
            contagem[tabela] = cursor.rowcount
            # O próximo id criado pela API continua depois dos gerados.
            cursor.execute(
                sql.SQL("SELECT setval(pg_get_serial_sequence(%s, 'id'), (SELECT max(id) FROM {}))").format(
                    sql.Identifier(tabela)
                ),
                (tabela,),
            )
        # Estatísticas novas para o planejador: sem elas, as primeiras consultas escolhem planos ruins.
        for tabela in contagem:
            cursor.execute(sql.SQL("ANALYZE {}").format(sql.Identifier(tabela)))
    return contagem
