"""O painel usa as fórmulas de docs/dados/metricas.md e lê somente as tabelas finais."""

import re
from datetime import timedelta
from pathlib import Path

import duckdb
import pytest
from banco import apagar
from pipeline_temporario import PROJETO, Pipeline, preparar_origem

from painel import indicadores

METRICAS = PROJETO.parents[1] / "docs" / "dados" / "metricas.md"
APP = Path(indicadores.__file__).with_name("app.py")
BANCO = "nobre_painel_teste"


@pytest.fixture(scope="module")
def armazem_so_com_finais(tmp_path_factory) -> Path:
    """O armazém construído pelo dbt, copiado com somente as tabelas que o painel declara ler.

    Se o painel consultar qualquer outra tabela, as consultas falham aqui.
    """
    pasta = tmp_path_factory.mktemp("painel")
    # Seis meses: com três, quase nenhum cliente teria os 90 dias de janela para o retorno.
    etapas = Pipeline(preparar_origem(BANCO, meses=6), pasta)
    etapas.ingerir()
    etapas.construir()
    apagar(BANCO)
    destino = pasta / "so_finais.duckdb"
    with duckdb.connect(str(destino)) as conexao:
        conexao.execute(f"ATTACH '{etapas.armazem}' AS completo (READ_ONLY)")
        for tabela in indicadores.TABELAS_LIDAS:
            conexao.execute(f"CREATE TABLE {tabela} AS SELECT * FROM completo.main.{tabela}")
    return destino


@pytest.fixture
def conexao(armazem_so_com_finais):
    with duckdb.connect(str(armazem_so_com_finais), read_only=True) as aberta:
        yield aberta


@pytest.fixture
def tudo(conexao) -> indicadores.Filtro:
    limites = indicadores.limites(conexao)
    return indicadores.Filtro(limites.primeiro_dia, limites.ultimo_dia, limites.horarios)


def consulta_de_referencia(metrica: str) -> str:
    """O bloco SQL da seção da métrica em metricas.md, com os parâmetros no formato do DuckDB."""
    secoes = re.split(r"^## ", METRICAS.read_text("utf-8"), flags=re.M)
    secao = next(s for s in secoes if s.startswith(metrica + "\n"))
    sql = re.search(r"```sql\n(.*?)```", secao, re.S).group(1)
    return sql.replace(":data_de_referencia", "$referencia::date").replace(":inicio", "$inicio").replace(":fim", "$fim")


def referencia(conexao, metrica: str, **parametros) -> list[tuple]:
    return conexao.execute(consulta_de_referencia(metrica), parametros).fetchall()


class TestLeSomenteAsTabelasFinais:
    def test_as_tabelas_lidas_sao_finais(self):
        finais = {arquivo.stem for arquivo in (PROJETO / "models" / "marts").glob("*.sql")}
        assert set(indicadores.TABELAS_LIDAS) <= finais

    def test_o_painel_abre_com_somente_elas(self, armazem_so_com_finais, monkeypatch):
        from streamlit.testing.v1 import AppTest

        monkeypatch.setenv("NOBRE_ARMAZEM", str(armazem_so_com_finais))
        tela = AppTest.from_file(str(APP), default_timeout=60).run()
        assert not tela.exception
        assert [m.label for m in tela.metric] == [
            "Taxa de ocupação",
            "Taxa de cancelamento",
            "Cancelamento, mediana",
            "Antecedência da reserva, mediana",
            "Retorno em 90 dias",
        ]
        assert all(m.value != "—" for m in tela.metric)

        # Com um horário só, o painel recalcula sem erro.
        tela.pills[0].set_value(["20:00"]).run()
        assert not tela.exception
        # Sem nenhum, pede para escolher.
        tela.pills[0].set_value([]).run()
        assert not tela.exception
        assert [aviso.value for aviso in tela.info] == ["Escolha ao menos um horário."]

    def test_sem_armazem_explica_o_que_fazer(self, tmp_path, monkeypatch):
        from streamlit.testing.v1 import AppTest

        monkeypatch.setenv("NOBRE_ARMAZEM", str(tmp_path / "nao_existe.duckdb"))
        tela = AppTest.from_file(str(APP), default_timeout=60).run()
        assert not tela.exception
        assert "Rode a ingestão e o dbt build" in tela.error[0].value


class TestFormulasDaDocumentacao:
    """Cada indicador dá o mesmo número que a consulta de referência de metricas.md."""

    def test_toda_metrica_com_consulta_e_conferida(self):
        com_consulta = {
            s.split("\n")[0] for s in re.split(r"^## ", METRICAS.read_text("utf-8"), flags=re.M) if "```sql" in s
        }
        assert com_consulta == {
            "Taxa de ocupação",
            "Taxa de cancelamento",
            "Antecedência do cancelamento",
            "Antecedência da reserva",
            "Taxa de retorno em 90 dias",
        }

    def test_taxa_de_ocupacao(self, conexao, tudo):
        esperado = {
            (turno, dia): float(taxa)
            for turno, dia, taxa in referencia(conexao, "Taxa de ocupação", inicio=tudo.inicio, fim=tudo.fim)
        }
        somas = {}
        for linha in indicadores.ocupacao_por_dia_e_horario(conexao, tudo):
            chave = (linha["turno"], linha["nome_dia_da_semana"])
            ativas, capacidade = somas.get(chave, (0, 0))
            somas[chave] = (ativas + linha["reservas_ativas"], capacidade + linha["capacidade"])
        assert {chave: a / c for chave, (a, c) in somas.items()} == pytest.approx(esperado)

        total = sum(a for a, _ in somas.values()) / sum(c for _, c in somas.values())
        assert indicadores.taxa_de_ocupacao(conexao, tudo) == pytest.approx(total)

    def test_taxa_de_cancelamento(self, conexao, tudo):
        [(esperado,)] = referencia(conexao, "Taxa de cancelamento", inicio=tudo.inicio, fim=tudo.fim)
        resultado = indicadores.cancelamento(conexao, tudo)
        assert resultado["taxa_de_cancelamento"] == pytest.approx(esperado)
        assert resultado["canceladas"] == resultado["pelo_cliente"] + resultado["pelo_restaurante"] > 0

    def test_antecedencia_do_cancelamento(self, conexao, tudo):
        [(esperado,)] = referencia(conexao, "Antecedência do cancelamento", inicio=tudo.inicio, fim=tudo.fim)
        assert indicadores.antecedencia_do_cancelamento(conexao, tudo)["mediana_em_horas"] == float(esperado)

    def test_antecedencia_da_reserva(self, conexao, tudo):
        [(esperado,)] = referencia(conexao, "Antecedência da reserva", inicio=tudo.inicio, fim=tudo.fim)
        assert indicadores.antecedencia_da_reserva(conexao, tudo)["mediana_em_dias"] == float(esperado)

    def test_taxa_de_retorno(self, conexao, tudo):
        limites = indicadores.limites(conexao)
        esperado = referencia(conexao, "Taxa de retorno em 90 dias", referencia=limites.data_de_referencia)
        resultado = indicadores.retorno(conexao, tudo, limites.data_de_referencia)
        assert resultado["coortes"], "sem clientes com a janela de 90 dias, o teste não confere nada"
        assert [(c["mes_da_coorte"], c["taxa_de_retorno"]) for c in resultado["coortes"]] == [
            (mes, pytest.approx(taxa)) for mes, taxa in esperado
        ]


class TestFaixas:
    """As faixas seguem os limites de metricas.md, conferidos um a um em Python."""

    def test_do_cancelamento(self, conexao, tudo):
        horas = [
            float(h)
            for (h,) in conexao.sql(
                "SELECT horas_entre_cancelamento_e_reserva FROM fct_reservas WHERE foi_cancelada AND historico_completo"
            ).fetchall()
        ]
        esperado = [
            sum(h < 0 for h in horas),
            sum(0 <= h < 24 for h in horas),
            sum(24 <= h < 72 for h in horas),
            sum(h >= 72 for h in horas),
        ]
        faixas = indicadores.antecedencia_do_cancelamento(conexao, tudo)["faixas"]
        assert [f["faixa"] for f in faixas] == list(indicadores.FAIXAS_DO_CANCELAMENTO)
        assert [f["reservas"] for f in faixas] == esperado
        assert sum(f["parte"] for f in faixas) == pytest.approx(1)

    def test_da_reserva(self, conexao, tudo):
        dias = [d for (d,) in conexao.sql("SELECT dias_de_antecedencia FROM fct_reservas").fetchall()]
        esperado = [
            sum(d == 0 for d in dias),
            sum(1 <= d <= 2 for d in dias),
            sum(3 <= d <= 7 for d in dias),
            sum(8 <= d <= 30 for d in dias),
            sum(d > 30 for d in dias),
        ]
        faixas = indicadores.antecedencia_da_reserva(conexao, tudo)["faixas"]
        assert [f["reservas"] for f in faixas] == esperado


class TestFiltros:
    def test_periodo_e_horario(self, conexao, tudo):
        filtro = indicadores.Filtro(tudo.fim - timedelta(days=60), tudo.fim - timedelta(days=30), ("12:30", "20:00"))
        [(reservas, canceladas)] = conexao.execute(
            """SELECT count(*), count(*) FILTER (WHERE foi_cancelada) FROM fct_reservas
               WHERE data_reserva BETWEEN $inicio AND $fim AND horario IN ('12:30', '20:00')""",
            {"inicio": filtro.inicio, "fim": filtro.fim},
        ).fetchall()
        resultado = indicadores.cancelamento(conexao, filtro)
        assert 0 < resultado["reservas"] == reservas < indicadores.cancelamento(conexao, tudo)["reservas"]
        assert resultado["canceladas"] == canceladas

        [(ativas, capacidade)] = conexao.execute(
            """SELECT sum(reservas_ativas), sum(capacidade) FROM fct_ocupacao_horario
               WHERE data BETWEEN $inicio AND $fim AND horario IN ('12:30', '20:00')""",
            {"inicio": filtro.inicio, "fim": filtro.fim},
        ).fetchall()
        assert indicadores.taxa_de_ocupacao(conexao, filtro) == pytest.approx(ativas / capacidade)
        assert {linha["horario"] for linha in indicadores.ocupacao_por_dia_e_horario(conexao, filtro)} == {
            "12:30",
            "20:00",
        }

    def test_periodo_sem_dados(self, conexao, tudo):
        filtro = indicadores.Filtro(tudo.inicio - timedelta(days=60), tudo.inicio - timedelta(days=30), tudo.horarios)
        assert indicadores.taxa_de_ocupacao(conexao, filtro) is None
        assert indicadores.cancelamento(conexao, filtro)["reservas"] == 0
        assert indicadores.antecedencia_da_reserva(conexao, filtro)["mediana_em_dias"] is None
        assert indicadores.retorno(conexao, filtro, tudo.fim)["taxa_de_retorno"] is None

    def test_retorno_so_com_a_janela_completa(self, conexao, tudo):
        limites = indicadores.limites(conexao)
        coortes = indicadores.retorno(conexao, tudo, limites.data_de_referencia)["coortes"]
        [(ultimo_mes_possivel,)] = conexao.execute(
            "SELECT date_trunc('month', $referencia::date - 90)::date", {"referencia": limites.data_de_referencia}
        ).fetchall()
        assert max(c["mes_da_coorte"] for c in coortes) <= ultimo_mes_possivel
