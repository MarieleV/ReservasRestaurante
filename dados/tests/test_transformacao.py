"""`dbt build` cria o modelo da D01 a partir do Parquet, e o resultado bate com o banco de origem."""

import os
import re
import shutil
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

import duckdb
import psycopg
import pytest
from banco import apagar, aplicar_migrations, recriar

from gerador.carga import carregar
from gerador.simulacao import Parametros, gerar
from ingestao.execucao import ingerir
from ingestao.lago import Lago
from ingestao.tabelas import Pseudonimo

PROJETO = Path(__file__).resolve().parents[1] / "transformacao"
DICIONARIO = Path(__file__).resolve().parents[2] / "docs" / "dados" / "dicionario.md"
BANCO = "nobre_transformacao_teste"
FINAIS = ("dim_data", "dim_horario", "dim_cliente", "fct_reservas", "fct_eventos_reserva", "fct_ocupacao_horario")
PESSOAIS = {"nome", "cpf", "email", "telefone", "observacoes", "cliente_id", "usuario_id"}


class Pipeline:
    def __init__(self, url: str, pasta: Path) -> None:
        self.url = url
        self.pasta = pasta
        self.lago = Lago(pasta / "lago")
        self.armazem = pasta / "nobre.duckdb"
        self.pseudonimo = Pseudonimo("chave-de-teste-com-mais-de-32-caracteres")

    def ingerir(self) -> None:
        ingerir(self.url, self.lago, self.pseudonimo)

    def construir(self) -> None:
        # Em outro processo, como na linha de comando: o dbt solta o arquivo do DuckDB quando termina.
        dbt = shutil.which("dbt", path=str(Path(sys.executable).parent))
        argumentos = [dbt, "build", "--project-dir", str(PROJETO), "--profiles-dir", str(PROJETO)]
        argumentos += ["--target-path", str(self.pasta / "target"), "--log-path", str(self.pasta / "logs")]
        ambiente = os.environ | {"NOBRE_LAGO": str(self.lago.raiz), "NOBRE_ARMAZEM": str(self.armazem)}
        resultado = subprocess.run(argumentos, env=ambiente, capture_output=True, text=True, encoding="utf-8")
        assert resultado.returncode == 0, f"dbt build falhou:\n{resultado.stdout[-3000:]}"

    def armazem_sql(self, consulta: str) -> list[tuple]:
        with duckdb.connect(str(self.armazem), read_only=True) as conexao:
            return conexao.sql(consulta).fetchall()

    def origem(self, consulta: str) -> list[tuple]:
        with psycopg.connect(self.url) as conexao:
            return conexao.execute(consulta).fetchall()

    def alterar_origem(self, comando: str) -> None:
        with psycopg.connect(self.url, autocommit=True) as conexao:
            conexao.execute(comando)


@pytest.fixture(scope="module")
def pipeline(tmp_path_factory):
    url = recriar(BANCO)
    aplicar_migrations(url)
    # Antes de hoje: tudo o que foi gerado já está no passado, e as reservas futuras vão até 30 dias adiante.
    carregar(gerar(Parametros(referencia=date.today() - timedelta(days=2), meses=3)), url, limpar=False)
    etapas = Pipeline(url, tmp_path_factory.mktemp("pipeline"))
    etapas.ingerir()
    etapas.construir()
    yield etapas
    apagar(BANCO)


def colunas_do_dicionario() -> dict[str, list[str]]:
    """As colunas de cada tabela final, na ordem em que o dicionário da D01 as lista."""
    tabelas, atual = {}, None
    for linha in DICIONARIO.read_text("utf-8").splitlines():
        if linha.startswith("## "):
            atual = linha[3:] if linha[3:] in FINAIS else None
            tabelas.setdefault(atual, [])
        elif atual and (coluna := re.match(r"\| `(\w+)`", linha)):
            tabelas[atual].append(coluna.group(1))
    tabelas.pop(None, None)
    return tabelas


class TestModelo:
    def test_cria_as_tabelas_do_dicionario(self, pipeline):
        dicionario = colunas_do_dicionario()
        assert set(dicionario) == set(FINAIS)
        for tabela, colunas in dicionario.items():
            criadas = [
                nome
                for (nome,) in pipeline.armazem_sql(
                    f"SELECT column_name FROM information_schema.columns WHERE table_name = '{tabela}' "
                    "ORDER BY ordinal_position"
                )
            ]
            assert criadas == colunas, tabela

    def test_nenhuma_coluna_pessoal(self, pipeline):
        colunas = {nome for (nome,) in pipeline.armazem_sql("SELECT column_name FROM information_schema.columns")}
        assert not colunas & PESSOAIS


class TestBateComAOrigem:
    def test_uma_linha_por_reserva_com_o_status_atual(self, pipeline):
        origem = dict(pipeline.origem("SELECT id, status FROM reservas"))
        destino = dict(pipeline.armazem_sql("SELECT reserva_id, status_atual FROM fct_reservas"))
        assert destino == origem

    def test_dia_e_horario_no_fuso_do_restaurante(self, pipeline):
        origem = pipeline.origem(
            """SELECT id, (data_hora AT TIME ZONE 'America/Sao_Paulo')::date,
                      to_char(data_hora AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI'),
                      (criado_em AT TIME ZONE 'America/Sao_Paulo')::date
               FROM reservas"""
        )
        destino = pipeline.armazem_sql("SELECT reserva_id, data_reserva, horario, data_criacao FROM fct_reservas")
        assert sorted(destino) == sorted(origem)
        # O caso que importa: o dia em São Paulo e em UTC é diferente.
        (diferentes,) = pipeline.origem(
            """SELECT count(*) FROM reservas
               WHERE (data_hora AT TIME ZONE 'America/Sao_Paulo')::date <> (data_hora AT TIME ZONE 'UTC')::date"""
        )[0]
        assert diferentes > 0

    def test_um_evento_por_evento(self, pipeline):
        (origem,) = pipeline.origem("SELECT count(*) FROM reservas_eventos")[0]
        (destino, distintos) = pipeline.armazem_sql(
            "SELECT count(*), count(DISTINCT evento_id) FROM fct_eventos_reserva"
        )[0]
        assert destino == distintos == origem

    def test_etapas_vindas_dos_eventos(self, pipeline):
        origem = dict(
            pipeline.origem(
                "SELECT reserva_id, min(ocorrido_em) FROM reservas_eventos WHERE status_novo = 'cancelada' GROUP BY 1"
            )
        )
        destino = dict(pipeline.armazem_sql("SELECT reserva_id, cancelada_em FROM fct_reservas WHERE foi_cancelada"))
        assert destino == origem
        assert pipeline.armazem_sql(
            "SELECT count(*) FROM fct_reservas WHERE cancelada_em IS NOT NULL AND NOT foi_cancelada"
        ) == [(0,)]

    def test_reserva_futura_nao_foi_realizada(self, pipeline):
        (futuras, realizadas) = pipeline.armazem_sql(
            """SELECT count(*), count(*) FILTER (WHERE foi_realizada) FROM fct_reservas
               WHERE data_reserva > timezone('America/Sao_Paulo', current_timestamp)::date"""
        )[0]
        assert futuras > 0
        assert realizadas == 0
        assert pipeline.armazem_sql("SELECT count(*) > 0 FROM fct_reservas WHERE foi_realizada") == [(True,)]

    def test_antecedencias_nunca_negativas(self, pipeline):
        # A API não aceita reserva no passado: toda reserva é criada antes do horário dela.
        assert pipeline.armazem_sql("SELECT min(dias_de_antecedencia) >= 0 FROM fct_reservas") == [(True,)]
        assert pipeline.armazem_sql(
            "SELECT min(horas_antes_da_reserva) > 0 FROM fct_eventos_reserva WHERE status_anterior IS NULL"
        ) == [(True,)]

    def test_um_cliente_por_cliente(self, pipeline):
        (origem,) = pipeline.origem("SELECT count(*) FROM clientes")[0]
        assert pipeline.armazem_sql("SELECT count(*), count(DISTINCT cliente_chave) FROM dim_cliente") == [
            (origem, origem)
        ]


class TestOcupacao:
    def test_todos_os_horarios_de_todos_os_dias_de_atendimento(self, pipeline):
        (dias, horarios, linhas) = pipeline.armazem_sql(
            "SELECT count(DISTINCT data), count(DISTINCT horario), count(*) FROM fct_ocupacao_horario"
        )[0]
        assert horarios == 13
        assert linhas == dias * 13
        assert pipeline.armazem_sql("SELECT count(*) FROM fct_ocupacao_horario WHERE isodow(data) > 5") == [(0,)]
        # Horários vazios aparecem com zero.
        assert pipeline.armazem_sql("SELECT count(*) > 0 FROM fct_ocupacao_horario WHERE reservas_ativas = 0") == [
            (True,)
        ]

    def test_soma_as_reservas_ativas_da_origem(self, pipeline):
        (inicio, fim, ativas) = pipeline.armazem_sql(
            "SELECT min(data), max(data), sum(reservas_ativas) FROM fct_ocupacao_horario"
        )[0]
        (origem,) = pipeline.origem(
            f"""SELECT count(*) FROM reservas
                WHERE status <> 'cancelada'
                  AND (data_hora AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN '{inicio}' AND '{fim}'"""
        )[0]
        assert ativas == origem
        assert pipeline.armazem_sql("SELECT max(reservas_ativas) <= 15 FROM fct_ocupacao_horario") == [(True,)]


class TestCliente:
    def test_primeira_e_segunda_reserva_realizadas_em_dias_diferentes(self, pipeline):
        assert pipeline.armazem_sql(
            "SELECT count(*) FROM dim_cliente WHERE data_segunda_reserva <= data_primeira_reserva"
        ) == [(0,)]
        assert pipeline.armazem_sql(
            "SELECT (SELECT sum(reservas_realizadas) FROM dim_cliente) = "
            "(SELECT count(*) FROM fct_reservas WHERE foi_realizada)"
        ) == [(True,)]

    def test_cliente_que_so_cancelou_nao_tem_primeira_reserva(self, pipeline):
        assert pipeline.armazem_sql(
            """SELECT count(*) FROM dim_cliente c
               WHERE data_primeira_reserva IS NOT NULL
                 AND NOT EXISTS (
                     SELECT 1 FROM fct_reservas r WHERE r.cliente_chave = c.cliente_chave AND foi_realizada
                 )"""
        ) == [(0,)]


class TestPerguntasDeNegocio:
    """As quatro perguntas da D01 em SQL simples, sobre as tabelas finais."""

    @pytest.mark.parametrize("arquivo", sorted((PROJETO / "analyses").glob("pergunta_*.sql")), ids=lambda a: a.stem)
    def test_responde(self, pipeline, arquivo):
        linhas = pipeline.armazem_sql(arquivo.read_text("utf-8"))
        assert linhas
        assert all(None not in linha for linha in linhas)

    def test_sao_quatro(self):
        assert len(list((PROJETO / "analyses").glob("pergunta_*.sql"))) == 4

    def test_ocupacao_entre_zero_e_um(self, pipeline):
        taxas = [
            linha[-1]
            for linha in pipeline.armazem_sql((PROJETO / "analyses" / "pergunta_1_ocupacao.sql").read_text("utf-8"))
        ]
        assert len(taxas) == 10  # 5 dias x 2 turnos
        assert all(0 < taxa <= 1 for taxa in taxas)


@pytest.fixture(scope="module")
def depois(pipeline):
    """Altera a origem e constrói de novo sobre o mesmo armazém. Só os testes de TestIncremental usam."""
    (reserva, dono) = pipeline.origem(
        "SELECT id, cliente_id FROM reservas WHERE status = 'confirmada' AND data_hora > now() ORDER BY id LIMIT 1"
    )[0]
    # Uma linha a mais, que só sobrevive se o fato de eventos não for reconstruído do zero.
    with duckdb.connect(str(pipeline.armazem)) as conexao:
        conexao.execute(
            f"""INSERT INTO fct_eventos_reserva
                SELECT -1, reserva_id, cliente_chave, ocorrido_em, data_evento, status_anterior, status_novo,
                       autor, horas_antes_da_reserva, data_ingestao
                FROM fct_eventos_reserva WHERE reserva_id = {reserva} ORDER BY evento_id LIMIT 1"""
        )
    # Quem exclui a conta é outro cliente, com várias reservas.
    (cliente, usuario) = pipeline.origem(
        f"""SELECT c.id, c.usuario_id FROM clientes c JOIN reservas r ON r.cliente_id = c.id
            WHERE c.id <> {dono} GROUP BY c.id ORDER BY count(*) DESC LIMIT 1"""
    )[0]
    pipeline.alterar_origem(
        f"""UPDATE reservas SET status = 'cancelada' WHERE id = {reserva};
            INSERT INTO reservas_eventos (reserva_id, status_anterior, status_novo, autor)
            VALUES ({reserva}, 'confirmada', 'cancelada', 'admin');
            DELETE FROM usuarios WHERE id = {usuario};"""
    )
    pipeline.ingerir()
    pipeline.construir()
    return {"reserva": reserva, "excluido": pipeline.pseudonimo(cliente)}


class TestIncremental:
    """Roda por último: a fixture `depois` altera a origem."""

    def test_nao_reconstroi_o_fato_de_eventos(self, pipeline, depois):
        assert pipeline.armazem_sql("SELECT count(*) FROM fct_eventos_reserva WHERE evento_id = -1") == [(1,)]

    def test_traz_o_evento_novo_e_o_status_novo(self, pipeline, depois):
        reserva = depois["reserva"]
        assert pipeline.armazem_sql(
            f"SELECT status_novo, autor FROM fct_eventos_reserva WHERE reserva_id = {reserva} ORDER BY ocorrido_em"
        )[-1] == ("cancelada", "admin")
        assert pipeline.armazem_sql(
            f"SELECT status_atual, cancelada_por FROM fct_reservas WHERE reserva_id = {reserva}"
        ) == [("cancelada", "admin")]

    def test_sem_duplicar(self, pipeline, depois):
        (origem,) = pipeline.origem("SELECT count(*) FROM reservas_eventos")[0]
        # A linha -1 é a única a mais.
        assert pipeline.armazem_sql("SELECT count(*), count(DISTINCT evento_id) FROM fct_eventos_reserva") == [
            (origem + 1, origem + 1)
        ]

    def test_quem_excluiu_a_conta_sai_de_todas_as_tabelas(self, pipeline, depois):
        for tabela in ("dim_cliente", "fct_reservas", "fct_eventos_reserva"):
            assert pipeline.armazem_sql(
                f"SELECT count(*) FROM {tabela} WHERE cliente_chave = '{depois['excluido']}'"
            ) == [(0,)], tabela
