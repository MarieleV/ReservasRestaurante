"""Painel de indicadores do Restaurante Nobre. Rode na pasta dados: streamlit run src/painel/app.py

Lê o armazém DuckDB que o dbt constrói, somente leitura e somente as tabelas finais. A conexão abre e
fecha a cada interação: aberta, ela travaria o arquivo e impediria o próximo dbt build.
"""

from __future__ import annotations

import os
from datetime import date, timedelta
from pathlib import Path

import altair as alt
import duckdb
import pandas as pd
import streamlit as st

from painel import indicadores

ARMAZEM = Path(os.environ.get("NOBRE_ARMAZEM", Path(__file__).resolve().parents[2] / "armazem" / "nobre.duckdb"))
METRICAS = "https://github.com/MarieleV/ReservasRestaurante/blob/main/docs/dados/metricas.md"

# Paleta: um azul para as séries e a mesma rampa, do claro ao escuro, para a ocupação.
AZUL = "#257de0"
RAMPA = ["#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"]
TEXTO_SECUNDARIO = "#666666"
GRADE = "#e6e6e6"


def porcentagem(valor: float | None) -> str:
    return "—" if valor is None else f"{valor:.1%}".replace(".", ",")


def numero(valor: float | None, unidade: str) -> str:
    return "—" if valor is None else f"{valor:.1f}".replace(".", ",").removesuffix(",0") + f" {unidade}"


def grafico(base: alt.Chart, altura: int) -> alt.Chart:
    """Eixos e grade discretos, para os dados aparecerem primeiro."""
    return (
        base.properties(height=altura)
        .configure_axis(gridColor=GRADE, domain=False, labelColor=TEXTO_SECUNDARIO, titleColor=TEXTO_SECUNDARIO)
        .configure_view(stroke=None)
    )


def tabela(dados: pd.DataFrame, formatos: dict[str, str]) -> None:
    with st.expander("Ver os dados"):
        st.dataframe(dados.style.format(formatos, decimal=",", thousands="."), hide_index=True, width="stretch")


def barras_de_faixas(faixas: list[dict], rotulo: str) -> None:
    """Barras horizontais na ordem natural das faixas, com a parte de cada uma escrita no fim da barra."""
    dados = pd.DataFrame(faixas)
    ordem = list(dados["faixa"])
    base = alt.Chart(dados).encode(
        y=alt.Y("faixa:N", sort=ordem, title=None),
        x=alt.X("parte:Q", axis=alt.Axis(format="%", tickCount=4), title=f"Parte das {rotulo}"),
        tooltip=[
            alt.Tooltip("faixa:N", title="Faixa"),
            alt.Tooltip("reservas:Q", title="Reservas", format=",d"),
            alt.Tooltip("parte:Q", title="Parte", format=".1%"),
        ],
    )
    barras = base.mark_bar(color=AZUL, cornerRadiusEnd=4, height={"band": 0.6})
    rotulos = base.mark_text(align="left", dx=6, color=TEXTO_SECUNDARIO).encode(text=alt.Text("parte:Q", format=".0%"))
    st.altair_chart(grafico(barras + rotulos, 40 * len(ordem) + 40), width="stretch")
    tabela(dados.rename(columns={"faixa": "Faixa", "reservas": "Reservas", "parte": "Parte"}), {"Parte": "{:.1%}"})


def ler(filtro: indicadores.Filtro, referencia: date) -> dict:
    with duckdb.connect(str(ARMAZEM), read_only=True) as conexao:
        return {
            "ocupacao": indicadores.taxa_de_ocupacao(conexao, filtro),
            "ocupacao_por_dia_e_horario": indicadores.ocupacao_por_dia_e_horario(conexao, filtro),
            "ocupacao_por_mes": indicadores.ocupacao_por_mes(conexao, filtro),
            "cancelamento": indicadores.cancelamento(conexao, filtro),
            "antecedencia_do_cancelamento": indicadores.antecedencia_do_cancelamento(conexao, filtro),
            "antecedencia_da_reserva": indicadores.antecedencia_da_reserva(conexao, filtro),
            "retorno": indicadores.retorno(conexao, filtro, referencia),
        }


def main() -> None:
    st.set_page_config(page_title="Indicadores · Restaurante Nobre", layout="wide")
    st.title("Indicadores de reservas")
    st.caption(
        "Restaurante Nobre. **Os dados são sintéticos**, gerados para demonstrar o pipeline: os padrões vêm das "
        f"premissas do gerador, não de um restaurante real. As fórmulas estão em [metricas.md]({METRICAS})."
    )

    if not ARMAZEM.exists():
        st.error(f"Armazém não encontrado em {ARMAZEM}. Rode a ingestão e o dbt build antes, como no README de dados.")
        st.stop()
    with duckdb.connect(str(ARMAZEM), read_only=True) as conexao:
        limites = indicadores.limites(conexao)

    # Filtros numa linha, acima de tudo. Padrão: os últimos 12 meses até a data de referência.
    coluna_periodo, coluna_horarios = st.columns([1, 2])
    periodo = coluna_periodo.date_input(
        "Período (dia da reserva)",
        value=(max(limites.primeiro_dia, limites.data_de_referencia - timedelta(days=364)), limites.data_de_referencia),
        min_value=limites.primeiro_dia,
        max_value=limites.ultimo_dia,
        format="DD/MM/YYYY",
    )
    horarios = coluna_horarios.pills("Horários", limites.horarios, selection_mode="multi", default=limites.horarios)
    if len(periodo) != 2:
        st.info("Escolha a data final do período.")
        st.stop()
    if not horarios:
        st.info("Escolha ao menos um horário.")
        st.stop()
    filtro = indicadores.Filtro(periodo[0], periodo[1], tuple(horarios))
    st.caption(
        f"Data de referência: {limites.data_de_referencia:%d/%m/%Y}, o dia da última ingestão. "
        "Reservas depois dela ainda não aconteceram e não entram na ocupação."
    )

    dados = ler(filtro, limites.data_de_referencia)
    cancelamento = dados["cancelamento"]
    retorno = dados["retorno"]

    destaques = st.columns(5)
    destaques[0].metric("Taxa de ocupação", porcentagem(dados["ocupacao"]))
    destaques[1].metric("Taxa de cancelamento", porcentagem(cancelamento["taxa_de_cancelamento"]))
    destaques[2].metric(
        "Cancelamento, mediana", numero(dados["antecedencia_do_cancelamento"]["mediana_em_horas"], "h antes")
    )
    destaques[3].metric(
        "Antecedência da reserva, mediana", numero(dados["antecedencia_da_reserva"]["mediana_em_dias"], "dias")
    )
    destaques[4].metric("Retorno em 90 dias", porcentagem(retorno["taxa_de_retorno"]))

    st.header("Ocupação por dia e horário")
    por_dia = pd.DataFrame(dados["ocupacao_por_dia_e_horario"])
    if por_dia.empty:
        st.info("Nenhum dia de atendimento no período, até a data de referência.")
    else:
        por_dia["taxa_de_ocupacao"] = por_dia["taxa_de_ocupacao"].astype(float)
        mapa = (
            alt.Chart(por_dia)
            .mark_rect(cornerRadius=2, stroke="white", strokeWidth=2)
            .encode(
                x=alt.X("horario:N", sort=list(horarios), title=None, axis=alt.Axis(labelAngle=0)),
                y=alt.Y("nome_dia_da_semana:N", sort=alt.SortField("dia_da_semana"), title=None),
                color=alt.Color(
                    "taxa_de_ocupacao:Q",
                    scale=alt.Scale(domain=[0, 1], range=RAMPA),
                    legend=alt.Legend(title="Ocupação", format="%", orient="right"),
                ),
                tooltip=[
                    alt.Tooltip("nome_dia_da_semana:N", title="Dia"),
                    alt.Tooltip("horario:N", title="Horário"),
                    alt.Tooltip("taxa_de_ocupacao:Q", title="Ocupação", format=".1%"),
                    alt.Tooltip("reservas_ativas:Q", title="Reservas", format=",d"),
                    alt.Tooltip("capacidade:Q", title="Capacidade", format=",d"),
                ],
            )
        )
        st.altair_chart(grafico(mapa, 260), width="stretch")
        tabela(
            por_dia[["nome_dia_da_semana", "horario", "reservas_ativas", "capacidade", "taxa_de_ocupacao"]].rename(
                columns={
                    "nome_dia_da_semana": "Dia",
                    "horario": "Horário",
                    "reservas_ativas": "Reservas",
                    "capacidade": "Capacidade",
                    "taxa_de_ocupacao": "Ocupação",
                }
            ),
            {"Ocupação": "{:.1%}"},
        )

        st.subheader("Mês a mês")
        por_mes = pd.DataFrame(dados["ocupacao_por_mes"])
        por_mes["taxa_de_ocupacao"] = por_mes["taxa_de_ocupacao"].astype(float)
        base = alt.Chart(por_mes).encode(
            # Um rótulo por mês, no máximo; o Vega-Lite esconde os que se sobreporiam.
            x=alt.X(
                "mes:T",
                title=None,
                axis=alt.Axis(format="%m/%Y", labelAngle=0, tickCount={"interval": "month", "step": 1}),
            ),
            y=alt.Y("taxa_de_ocupacao:Q", title="Ocupação", axis=alt.Axis(format="%", tickCount=5)),
            tooltip=[
                alt.Tooltip("mes:T", title="Mês", format="%m/%Y"),
                alt.Tooltip("taxa_de_ocupacao:Q", title="Ocupação", format=".1%"),
            ],
        )
        linha = base.mark_line(color=AZUL, strokeWidth=2) + base.mark_point(color=AZUL, filled=True, size=64)
        st.altair_chart(grafico(linha, 220), width="stretch")
        tabela(
            por_mes.rename(columns={"mes": "Mês", "taxa_de_ocupacao": "Ocupação"}),
            {"Mês": lambda m: f"{m:%m/%Y}", "Ocupação": "{:.1%}"},
        )

    st.header("Cancelamentos")
    if cancelamento["canceladas"]:
        st.markdown(
            f"{cancelamento['canceladas']:,} de {cancelamento['reservas']:,} reservas foram canceladas. ".replace(
                ",", "."
            )
            + f"{porcentagem(cancelamento['pelo_cliente'] / cancelamento['canceladas'])} pelo cliente e "
            f"{porcentagem(cancelamento['pelo_restaurante'] / cancelamento['canceladas'])} pelo restaurante."
        )
        st.subheader("Quanto tempo antes do horário")
        st.caption("Só as reservas com o histórico completo, em que o momento do cancelamento é conhecido.")
        barras_de_faixas(dados["antecedencia_do_cancelamento"]["faixas"], "reservas canceladas")
    else:
        st.info("Nenhuma reserva cancelada no período.")

    st.header("Antecedência da reserva")
    if cancelamento["reservas"]:
        st.markdown("Com quantos dias de antecedência os clientes reservam, contando também as canceladas.")
        barras_de_faixas(dados["antecedencia_da_reserva"]["faixas"], "reservas")
    else:
        st.info("Nenhuma reserva no período.")

    st.header("Recorrência")
    if retorno["coortes"]:
        st.markdown(
            f"Dos {retorno['clientes']:,} clientes que vieram pela primeira vez no período, ".replace(",", ".")
            + f"{porcentagem(retorno['taxa_de_retorno'])} voltaram em até 90 dias."
        )
        coortes = pd.DataFrame(retorno["coortes"])
        # Uma coluna por coorte, com o rótulo embaixo dela: eixo de categorias, na ordem dos meses.
        coortes["rotulo"] = [f"{mes:%m/%Y}" for mes in coortes["mes_da_coorte"]]
        colunas = (
            alt.Chart(coortes)
            .mark_bar(color=AZUL, cornerRadiusEnd=4)
            .encode(
                x=alt.X(
                    "rotulo:O",
                    sort=list(coortes["rotulo"]),
                    title="Mês da primeira visita",
                    axis=alt.Axis(labelAngle=0, labelOverlap="greedy"),
                    scale=alt.Scale(paddingInner=0.3),
                ),
                y=alt.Y("taxa_de_retorno:Q", title="Voltaram em 90 dias", axis=alt.Axis(format="%", tickCount=5)),
                tooltip=[
                    alt.Tooltip("rotulo:O", title="Coorte"),
                    alt.Tooltip("clientes:Q", title="Clientes", format=",d"),
                    alt.Tooltip("voltaram:Q", title="Voltaram", format=",d"),
                    alt.Tooltip("taxa_de_retorno:Q", title="Taxa de retorno", format=".1%"),
                ],
            )
        )
        st.altair_chart(grafico(colunas, 240), width="stretch")
        st.caption(
            "O período escolhe as coortes pelo dia da primeira visita; o filtro de horário não se aplica. Só entram "
            "clientes cuja primeira visita foi há 90 dias ou mais da data de referência. As primeiras coortes do "
            "histórico parecem melhores porque recebem os clientes frequentes, que aparecem logo no início."
        )
        tabela(
            coortes.drop(columns="rotulo").rename(
                columns={
                    "mes_da_coorte": "Coorte",
                    "clientes": "Clientes",
                    "voltaram": "Voltaram",
                    "taxa_de_retorno": "Taxa de retorno",
                }
            ),
            {"Coorte": lambda m: f"{m:%m/%Y}", "Taxa de retorno": "{:.1%}"},
        )
    else:
        st.info("Nenhum cliente com a janela de 90 dias completa no período.")


main()
