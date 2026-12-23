"""Os indicadores do painel, com as fórmulas de docs/dados/metricas.md, sobre as tabelas finais.

Nada aqui depende do Streamlit: cada função recebe uma conexão DuckDB e um filtro, e devolve números
e listas. Assim, os testes comparam cada indicador com a consulta de referência da documentação.

Só as tabelas de `TABELAS_LIDAS` são lidas, todas finais. O staging e as tabelas de falhas podem mudar
sem aviso; as finais têm contrato.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import duckdb

TABELAS_LIDAS = ("dim_data", "dim_horario", "dim_cliente", "fct_reservas", "fct_ocupacao_horario")

# As faixas de metricas.md, na ordem em que aparecem no painel.
FAIXAS_DO_CANCELAMENTO = ("Depois do horário", "No mesmo dia", "De 1 a 3 dias antes", "Mais de 3 dias antes")
FAIXAS_DA_RESERVA = ("No mesmo dia", "1 a 2 dias", "3 a 7 dias", "8 a 30 dias", "Mais de 30 dias")
DIAS_PARA_VOLTAR = 90


@dataclass(frozen=True)
class Filtro:
    """Período pelo dia da reserva, com início e fim inclusive, e os horários escolhidos."""

    inicio: date
    fim: date
    horarios: tuple[str, ...]

    def parametros(self) -> dict:
        return {"inicio": self.inicio, "fim": self.fim, "horarios": list(self.horarios)}


@dataclass(frozen=True)
class Limites:
    """O que existe no armazém: para montar os filtros."""

    primeiro_dia: date
    ultimo_dia: date
    data_de_referencia: date
    horarios: tuple[str, ...]


def limites(conexao: duckdb.DuckDBPyConnection) -> Limites:
    primeiro, ultimo = conexao.sql("SELECT min(data_reserva), max(data_reserva) FROM fct_reservas").fetchall()[0]
    (referencia,) = conexao.sql("SELECT max(data) FILTER (WHERE dia_passado) FROM dim_data").fetchall()[0]
    horarios = tuple(h for (h,) in conexao.sql("SELECT horario FROM dim_horario ORDER BY ordem").fetchall())
    return Limites(primeiro, ultimo, referencia, horarios)


def _linhas(conexao: duckdb.DuckDBPyConnection, consulta: str, parametros: dict) -> list[dict]:
    cursor = conexao.execute(consulta, parametros)
    nomes = [coluna[0] for coluna in cursor.description]
    return [dict(zip(nomes, linha, strict=True)) for linha in cursor.fetchall()]


def _numero(valor) -> float | None:
    """DuckDB devolve DECIMAL como Decimal; o painel trabalha com float."""
    return None if valor is None else float(valor)


# Taxa de ocupação = Σ reservas_ativas / Σ capacidade, em fct_ocupacao_horario.
_OCUPACAO = """
    FROM fct_ocupacao_horario o
    JOIN dim_data d USING (data)
    JOIN dim_horario h USING (horario)
    WHERE o.data BETWEEN $inicio AND $fim AND list_contains($horarios, o.horario)
"""


def taxa_de_ocupacao(conexao: duckdb.DuckDBPyConnection, filtro: Filtro) -> float | None:
    (taxa,) = conexao.execute(
        f"SELECT sum(o.reservas_ativas) / sum(o.capacidade) {_OCUPACAO}", filtro.parametros()
    ).fetchall()[0]
    return _numero(taxa)


def ocupacao_por_dia_e_horario(conexao: duckdb.DuckDBPyConnection, filtro: Filtro) -> list[dict]:
    return _linhas(
        conexao,
        f"""SELECT d.dia_da_semana, d.nome_dia_da_semana, h.horario, h.ordem, h.turno,
                   sum(o.reservas_ativas)::integer AS reservas_ativas, sum(o.capacidade)::integer AS capacidade,
                   sum(o.reservas_ativas) / sum(o.capacidade) AS taxa_de_ocupacao
            {_OCUPACAO}
            GROUP BY ALL
            ORDER BY d.dia_da_semana, h.ordem""",
        filtro.parametros(),
    )


def ocupacao_por_mes(conexao: duckdb.DuckDBPyConnection, filtro: Filtro) -> list[dict]:
    return _linhas(
        conexao,
        f"""SELECT date_trunc('month', o.data)::date AS mes,
                   sum(o.reservas_ativas) / sum(o.capacidade) AS taxa_de_ocupacao
            {_OCUPACAO}
            GROUP BY ALL
            ORDER BY mes""",
        filtro.parametros(),
    )


# Reservas do período e dos horários escolhidos, em fct_reservas.
_RESERVAS = "FROM fct_reservas WHERE data_reserva BETWEEN $inicio AND $fim AND list_contains($horarios, horario)"


def cancelamento(conexao: duckdb.DuckDBPyConnection, filtro: Filtro) -> dict:
    """Taxa de cancelamento = reservas com foi_cancelada / todas as reservas. E quem cancelou."""
    return _linhas(
        conexao,
        f"""SELECT count(*) AS reservas,
                   count(*) FILTER (WHERE foi_cancelada) AS canceladas,
                   avg(foi_cancelada::integer) AS taxa_de_cancelamento,
                   count(*) FILTER (WHERE cancelada_por = 'cliente') AS pelo_cliente,
                   count(*) FILTER (WHERE cancelada_por = 'admin') AS pelo_restaurante
            {_RESERVAS}""",
        filtro.parametros(),
    )[0]


def _faixas(conexao, filtro: Filtro, expressao: str, condicao: str, nomes: tuple[str, ...]) -> list[dict]:
    contagem = {
        linha["faixa"]: linha["reservas"]
        for linha in _linhas(
            conexao,
            f"SELECT {expressao} AS faixa, count(*) AS reservas {_RESERVAS} AND {condicao} GROUP BY 1",
            filtro.parametros(),
        )
    }
    total = sum(contagem.values())
    return [
        {"faixa": nome, "reservas": contagem.get(nome, 0), "parte": contagem.get(nome, 0) / total if total else None}
        for nome in nomes
    ]


def antecedencia_do_cancelamento(conexao: duckdb.DuckDBPyConnection, filtro: Filtro) -> dict:
    """Horas entre cancelar e o horário: só canceladas com histórico completo. Mediana e faixas."""
    condicao = "foi_cancelada AND historico_completo"
    (mediana,) = conexao.execute(
        f"SELECT median(horas_entre_cancelamento_e_reserva) {_RESERVAS} AND {condicao}", filtro.parametros()
    ).fetchall()[0]
    faixa = """CASE
        WHEN horas_entre_cancelamento_e_reserva < 0 THEN 'Depois do horário'
        WHEN horas_entre_cancelamento_e_reserva < 24 THEN 'No mesmo dia'
        WHEN horas_entre_cancelamento_e_reserva < 72 THEN 'De 1 a 3 dias antes'
        ELSE 'Mais de 3 dias antes' END"""
    return {
        "mediana_em_horas": _numero(mediana),
        "faixas": _faixas(conexao, filtro, faixa, condicao, FAIXAS_DO_CANCELAMENTO),
    }


def antecedencia_da_reserva(conexao: duckdb.DuckDBPyConnection, filtro: Filtro) -> dict:
    """Dias entre fazer a reserva e o dia dela: todas as reservas, inclusive as canceladas. Mediana e faixas."""
    (mediana,) = conexao.execute(f"SELECT median(dias_de_antecedencia) {_RESERVAS}", filtro.parametros()).fetchall()[0]
    faixa = """CASE
        WHEN dias_de_antecedencia = 0 THEN 'No mesmo dia'
        WHEN dias_de_antecedencia <= 2 THEN '1 a 2 dias'
        WHEN dias_de_antecedencia <= 7 THEN '3 a 7 dias'
        WHEN dias_de_antecedencia <= 30 THEN '8 a 30 dias'
        ELSE 'Mais de 30 dias' END"""
    return {
        "mediana_em_dias": _numero(mediana),
        "faixas": _faixas(conexao, filtro, faixa, "true", FAIXAS_DA_RESERVA),
    }


def retorno(conexao: duckdb.DuckDBPyConnection, filtro: Filtro, data_de_referencia: date) -> dict:
    """Taxa de retorno em 90 dias, em dim_cliente, por mês da coorte e no total.

    O período escolhe as coortes pelo dia da primeira reserva realizada. Só entram clientes com a
    janela de 90 dias completa até a data de referência. O filtro de horário não se aplica: o cliente
    não tem horário.
    """
    coortes = _linhas(
        conexao,
        """SELECT mes_da_coorte,
                  count(*) AS clientes,
                  -- Sem segunda reserva, a comparação dá nulo: coalesce conta o cliente como "não voltou".
                  count(*) FILTER (WHERE coalesce(data_segunda_reserva <= data_primeira_reserva + $dias, false))
                      AS voltaram
           FROM dim_cliente
           WHERE data_primeira_reserva BETWEEN $inicio AND $fim
             AND data_primeira_reserva <= $referencia::date - $dias
           GROUP BY mes_da_coorte
           ORDER BY mes_da_coorte""",
        {"inicio": filtro.inicio, "fim": filtro.fim, "referencia": data_de_referencia, "dias": DIAS_PARA_VOLTAR},
    )
    for coorte in coortes:
        coorte["taxa_de_retorno"] = coorte["voltaram"] / coorte["clientes"]
    clientes = sum(c["clientes"] for c in coortes)
    voltaram = sum(c["voltaram"] for c in coortes)
    return {
        "taxa_de_retorno": voltaram / clientes if clientes else None,
        "clientes": clientes,
        "voltaram": voltaram,
        "coortes": coortes,
    }
