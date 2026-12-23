"""Um erro nos dados interrompe o pipeline antes das tabelas finais, e a falha diz a regra e os registros."""

import json
import shutil
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pyarrow.parquet as pq
import pytest
from banco import apagar
from pipeline_temporario import Pipeline, preparar_origem

BANCO = "nobre_qualidade_teste"
FINAIS = ("dim_data", "dim_cliente", "fct_reservas", "fct_eventos_reserva", "fct_ocupacao_horario")
REGRAS = (
    "reservas_somente_em_dias_de_atendimento",
    "horario_nao_passa_da_capacidade",
    "uma_reserva_ativa_por_cliente_por_dia",
    "quantidades_iguais_a_origem",
    "ingestao_recente",
    "numero_de_pessoas_entre_1_e_20",
    "reserva_de_cliente_existente",
    "reserva_em_horario_de_atendimento",
    "status_da_reserva_valido",
    "evento_de_reserva_existente",
    "ocupacao_de_ate_100_por_cento",
    "um_registro_por_dia_e_horario",
    "ocupacao_tem_todos_os_horarios",
    "ultimo_evento_igual_ao_status_atual",
    "cancelamento_datado_somente_se_cancelada",
    "reservas_finais_iguais_a_origem",
    "sem_colunas_pessoais",
)


@pytest.fixture(scope="module")
def origem():
    url = preparar_origem(BANCO)
    yield url
    apagar(BANCO)


@pytest.fixture(scope="module")
def limpo(origem, tmp_path_factory):
    etapas = Pipeline(origem, tmp_path_factory.mktemp("limpo"))
    etapas.ingerir()
    etapas.construir()
    return etapas


def copia(limpo: Pipeline, pasta) -> Pipeline:
    """Outro pipeline sobre o mesmo banco, a partir de uma cópia do lago limpo e com um armazém vazio."""
    etapas = Pipeline(limpo.url, pasta)
    shutil.copytree(limpo.lago.raiz, etapas.lago.raiz)
    return etapas


def estragar_origem(etapas: Pipeline) -> dict:
    """Grava erros direto no banco, sem passar pela API, e devolve o que foi gravado."""
    sabado = date.today() - timedelta(days=7 + (date.today().weekday() - 5) % 7)
    ((no_sabado,),) = etapas.alterar_origem(
        f"""INSERT INTO reservas (cliente_id, numero_pessoas, data_hora, status)
            VALUES (1, 2, '{sabado} 20:00:00-03', 'confirmada') RETURNING id"""
    )
    # Completa até 16 reservas ativas o horário passado mais cheio, com clientes livres naquele dia.
    lotado = etapas.alterar_origem(
        """WITH alvo AS (
               SELECT data_hora FROM reservas WHERE status <> 'cancelada' AND data_hora < now()
               GROUP BY data_hora ORDER BY count(*) DESC, data_hora LIMIT 1
           ),
           faltam AS (
               SELECT 16 - count(*) AS n FROM reservas JOIN alvo USING (data_hora) WHERE status <> 'cancelada'
           ),
           livres AS (
               SELECT c.id FROM clientes c CROSS JOIN alvo
               WHERE NOT EXISTS (
                   SELECT 1 FROM reservas r
                   WHERE r.cliente_id = c.id AND r.status <> 'cancelada'
                     AND (r.data_hora AT TIME ZONE 'America/Sao_Paulo')::date
                       = (alvo.data_hora AT TIME ZONE 'America/Sao_Paulo')::date
               )
               ORDER BY c.id LIMIT (SELECT n FROM faltam)
           )
           INSERT INTO reservas (cliente_id, numero_pessoas, data_hora, status)
           SELECT id, 2, (SELECT data_hora FROM alvo), 'confirmada' FROM livres
           RETURNING (data_hora AT TIME ZONE 'America/Sao_Paulo')::date,
                     to_char(data_hora AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI')"""
    )
    ((grande,),) = etapas.alterar_origem(
        "UPDATE reservas SET numero_pessoas = 25 WHERE id = (SELECT min(id) FROM reservas) RETURNING id"
    )
    return {"sabado": no_sabado, "lotado": lotado[0], "grande": grande}


@pytest.fixture(scope="module")
def cenarios(limpo, tmp_path_factory):
    """Os três cenários de erro, cada um com o seu lago e o seu armazém, copiados do pipeline limpo.
    Os três dbt build rodam ao mesmo tempo, porque não dividem nenhum arquivo."""
    incompleto = copia(limpo, tmp_path_factory.mktemp("incompleto"))
    (arquivo,) = incompleto.lago.arquivos("reservas")
    reservas = pq.read_table(arquivo)
    pq.write_table(reservas.slice(1), arquivo)  # uma reserva se perdeu no caminho

    # Os dados estão certos, mas a última ingestão é mais antiga do que o aceito (zero horas).
    atrasado = copia(limpo, tmp_path_factory.mktemp("atrasado"))

    # Por último, porque altera a origem. Os outros dois cenários não leem o banco.
    errados = copia(limpo, tmp_path_factory.mktemp("errados"))
    inseridos = estragar_origem(errados)
    errados.ingerir()

    construcoes = [(incompleto, None), (atrasado, {"horas_sem_ingestao_aceitas": 0}), (errados, None)]
    with ThreadPoolExecutor(len(construcoes)) as execucao:
        saidas = list(execucao.map(lambda par: par[0].construir(par[1], deve_passar=False), construcoes))
    return {
        "incompleto": (incompleto, saidas[0], reservas.num_rows),
        "atrasado": (atrasado, saidas[1]),
        "errados": (errados, saidas[2], inseridos),
    }


@pytest.fixture(scope="module")
def incompleto(cenarios):
    return cenarios["incompleto"]


@pytest.fixture(scope="module")
def atrasado(cenarios):
    return cenarios["atrasado"]


@pytest.fixture(scope="module")
def dados_errados(cenarios):
    return cenarios["errados"]


def falhas(etapas: Pipeline, regra: str) -> list[tuple]:
    return etapas.armazem_sql(f"SELECT * FROM main_falhas.{regra}")


def tabelas_finais_criadas(etapas: Pipeline) -> set[str]:
    criadas = etapas.armazem_sql("SELECT table_name FROM information_schema.tables WHERE table_schema = 'main'")
    return {nome for (nome,) in criadas} & set(FINAIS)


def assert_falhou_na_regra(saida, regra: str) -> None:
    assert f"in test {regra} " in saida.stdout, saida.stdout[-3000:]
    assert f'select * from "nobre"."main_falhas"."{regra}"' in saida.stdout


# As regras que barram o pipeline: presas a um modelo de staging do qual todas as tabelas finais dependem.
BLOQUEIAM = (
    "reservas_somente_em_dias_de_atendimento",
    "horario_nao_passa_da_capacidade",
    "uma_reserva_ativa_por_cliente_por_dia",
    "quantidades_iguais_a_origem",
    "ingestao_recente",
    "numero_de_pessoas_entre_1_e_20",
    "reserva_de_cliente_existente",
    "reserva_em_horario_de_atendimento",
    "status_da_reserva_valido",
    "evento_de_reserva_existente",
)


def ancestrais(manifesto: dict, no: str) -> set[str]:
    vistos, fila = set(), [no]
    while fila:
        for pai in manifesto["parent_map"][fila.pop()]:
            if pai not in vistos:
                vistos.add(pai)
                fila.append(pai)
    return vistos


class TestEstrutura:
    def test_cada_regra_bloqueia_todas_as_tabelas_finais(self, limpo):
        manifesto = json.loads((limpo.pasta / "target" / "manifest.json").read_text("utf-8"))
        testes = {n["name"]: n for n in manifesto["nodes"].values() if n["resource_type"] == "test"}
        # O dbt build só pula um modelo depois de um teste que falhou se o modelo depender de todos os
        # modelos que o teste lê. Um teste preso a nenhum modelo não pula nada.
        for regra in BLOQUEIAM:
            assert testes[regra].get("attached_node", "").startswith("model.nobre.stg_"), regra
            lidos = set(testes[regra]["depends_on"]["nodes"]) - {"seed.nobre.horarios"}
            for tabela in FINAIS:
                faltam = lidos - ancestrais(manifesto, f"model.nobre.{tabela}")
                assert not faltam, f"{regra} não barra {tabela}: {tabela} não depende de {faltam}"


class TestDadosCorretos:
    def test_todas_as_regras_passam(self, limpo):
        situacao = limpo.situacao()
        for regra in REGRAS:
            assert situacao.get(regra) == "pass", regra
        assert sum(1 for estado in situacao.values() if estado == "pass") >= 45

    def test_constroi_as_tabelas_finais(self, limpo):
        assert tabelas_finais_criadas(limpo) == set(FINAIS)


class TestDadosErrados:
    def test_interrompe_antes_das_tabelas_finais(self, dados_errados):
        etapas, saida, _ = dados_errados
        assert saida.returncode != 0
        situacao = etapas.situacao()
        assert all(situacao[tabela] == "skipped" for tabela in FINAIS), situacao
        assert tabelas_finais_criadas(etapas) == set()

    def test_reserva_no_fim_de_semana(self, dados_errados):
        etapas, saida, inseridas = dados_errados
        assert_falhou_na_regra(saida, "reservas_somente_em_dias_de_atendimento")
        assert [linha[0] for linha in falhas(etapas, "reservas_somente_em_dias_de_atendimento")] == [
            inseridas["sabado"]
        ]

    def test_horario_acima_da_capacidade(self, dados_errados):
        etapas, saida, inseridas = dados_errados
        assert_falhou_na_regra(saida, "horario_nao_passa_da_capacidade")
        ((data, horario, ativas, capacidade, reservas),) = falhas(etapas, "horario_nao_passa_da_capacidade")
        assert (data, horario) == inseridas["lotado"]
        assert (ativas, capacidade, len(reservas)) == (16, 15, 16)

    def test_numero_de_pessoas_fora_do_limite(self, dados_errados):
        etapas, saida, inseridas = dados_errados
        assert_falhou_na_regra(saida, "numero_de_pessoas_entre_1_e_20")
        linhas = falhas(etapas, "numero_de_pessoas_entre_1_e_20")
        assert [(linha[0], linha[2]) for linha in linhas] == [(inseridas["grande"], 25)]

    def test_as_demais_regras_passam(self, dados_errados):
        situacao = dados_errados[0].situacao()
        assert situacao["uma_reserva_ativa_por_cliente_por_dia"] == "pass"
        assert situacao["quantidades_iguais_a_origem"] == "pass"


class TestLagoIncompleto:
    def test_interrompe_antes_das_tabelas_finais(self, incompleto):
        etapas, saida, _ = incompleto
        assert saida.returncode != 0
        assert all(etapas.situacao()[tabela] == "skipped" for tabela in FINAIS)
        assert tabelas_finais_criadas(etapas) == set()

    def test_quantidade_diferente_da_origem(self, incompleto):
        etapas, saida, na_origem = incompleto
        assert_falhou_na_regra(saida, "quantidades_iguais_a_origem")
        assert falhas(etapas, "quantidades_iguais_a_origem") == [("reservas", na_origem, na_origem - 1, -1)]


class TestIngestaoAtrasada:
    def test_so_a_regra_de_atualizacao_falha(self, atrasado):
        etapas, _ = atrasado
        reprovadas = {nome for nome, estado in etapas.situacao().items() if estado in ("fail", "error")}
        assert reprovadas == {"ingestao_recente"}

    def test_interrompe_antes_das_tabelas_finais(self, atrasado):
        etapas, saida = atrasado
        assert saida.returncode != 0
        assert all(etapas.situacao()[tabela] == "skipped" for tabela in FINAIS)
        assert tabelas_finais_criadas(etapas) == set()

    def test_ingestao_desatualizada(self, atrasado):
        etapas, saida = atrasado
        assert_falhou_na_regra(saida, "ingestao_recente")
        ((execucao, _, horas, aceitas),) = falhas(etapas, "ingestao_recente")
        assert execucao == etapas.lago.execucoes()[-1]["execucao"]
        assert horas >= 0
        assert aceitas == 0
