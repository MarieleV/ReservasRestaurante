"""As etapas que a DAG do Airflow executa, testadas sem o Airflow, e o aviso de falha."""

import json
import shutil
import threading
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from types import SimpleNamespace
from typing import ClassVar

import pyarrow.parquet as pq
import pytest
from banco import apagar
from pipeline_temporario import preparar_origem

from pipeline import alertas, etapas

BANCO = "nobre_orquestracao_teste"
CHAVE = "chave-de-teste-com-mais-de-32-caracteres"


def configuracao(url: str, pasta: Path) -> etapas.Configuracao:
    return etapas.Configuracao(
        banco=url,
        lago=pasta / "lago",
        armazem=pasta / "armazem" / "nobre.duckdb",
        chave_do_pseudonimo=CHAVE,
        saida_do_dbt=pasta / "dbt",
    )


@pytest.fixture(scope="module")
def origem():
    url = preparar_origem(BANCO)
    yield url
    apagar(BANCO)


@pytest.fixture(scope="module")
def executado(origem, tmp_path_factory):
    """Uma execução completa, na ordem da DAG."""
    config = configuracao(origem, tmp_path_factory.mktemp("executado"))
    resumo = {"ingerir": etapas.ingerir(config)}
    for etapa in ("validar_carga", "construir_tabelas_finais"):
        resumo[etapa] = etapas.construir(config, etapa)
    return config, resumo


class TestExecucaoCompleta:
    def test_as_tres_etapas_passam(self, executado):
        _, resumo = executado
        assert resumo["ingerir"]["tabelas"]["reservas"]["gravadas"] > 0
        assert resumo["validar_carga"]["testes"] > 0
        assert resumo["construir_tabelas_finais"]["modelos"] == 6

    def test_as_duas_etapas_do_dbt_sao_o_build_completo(self, executado):
        """Nenhum modelo, seed ou teste fica de fora, e nenhum roda duas vezes."""
        config, _ = executado
        executados = []
        for etapa in etapas.SELECOES:
            resultados = json.loads((config.saida_do_dbt / etapa / "run_results.json").read_text("utf-8"))
            executados += [r["unique_id"] for r in resultados["results"]]
        manifesto = json.loads((config.saida_do_dbt / "validar_carga" / "manifest.json").read_text("utf-8"))
        todos = [uid for uid, no in manifesto["nodes"].items() if no["resource_type"] in ("model", "seed", "test")]
        assert sorted(executados) == sorted(todos)

    def test_repetir_nao_duplica(self, executado):
        config, _ = executado
        resumo = etapas.ingerir(config)
        assert all(numeros["gravadas"] == 0 for numeros in resumo["tabelas"].values())


class TestFalhas:
    def test_regra_de_qualidade_explica_e_nao_adianta_repetir(self, origem, executado, tmp_path):
        config_limpa, _ = executado
        config = configuracao(origem, tmp_path)
        shutil.copytree(config_limpa.lago, config.lago)
        (arquivo,) = Path(config.lago).glob("bruto/reservas/*/*.parquet")
        reservas = pq.read_table(arquivo)
        pq.write_table(reservas.slice(1), arquivo)  # uma reserva se perdeu no caminho

        with pytest.raises(etapas.FalhaDeQualidade) as falha:
            etapas.construir(config, "validar_carga")

        mensagem = str(falha.value)
        assert isinstance(falha.value, etapas.NaoAdiantaRepetir)
        assert "As tabelas finais não foram construídas" in mensagem
        assert "quantidades_iguais_a_origem: 1 registro(s)" in mensagem
        assert 'select * from "nobre"."main_falhas"."quantidades_iguais_a_origem"' in mensagem
        assert f"na_origem={reservas.num_rows}, no_destino={reservas.num_rows - 1}" in mensagem

    def test_reprocessar_o_periodo_conserta(self, origem, executado, tmp_path):
        config_limpa, _ = executado
        config = configuracao(origem, tmp_path)
        shutil.copytree(config_limpa.lago, config.lago)
        (arquivo,) = Path(config.lago).glob("bruto/reservas/*/*.parquet")
        pq.write_table(pq.read_table(arquivo).slice(1), arquivo)

        resumo = etapas.ingerir(config, date.today() - timedelta(days=400), date.today())

        assert resumo["tabelas"]["reservas"]["gravadas"] == 1
        etapas.construir(config, "validar_carga")  # a regra de quantidades volta a passar

    def test_erro_tecnico_pode_ser_repetido(self, origem, tmp_path):
        config = configuracao(origem, tmp_path)  # sem ingestão: o lago não existe
        with pytest.raises(RuntimeError, match="validar_carga") as erro:
            etapas.construir(config, "validar_carga")
        assert not isinstance(erro.value, etapas.NaoAdiantaRepetir)

    def test_sem_a_chave_nao_adianta_repetir(self, monkeypatch):
        monkeypatch.delenv("INGESTAO_CHAVE_PSEUDONIMO", raising=False)
        with pytest.raises(etapas.ConfiguracaoInvalida, match="INGESTAO_CHAVE_PSEUDONIMO"):
            etapas.Configuracao.do_ambiente()


class Recebedor(BaseHTTPRequestHandler):
    recebidos: ClassVar[list[dict]] = []

    def do_POST(self):
        tamanho = int(self.headers["Content-Length"])
        Recebedor.recebidos.append(json.loads(self.rfile.read(tamanho)))
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


@pytest.fixture
def webhook():
    Recebedor.recebidos = []
    servidor = HTTPServer(("127.0.0.1", 0), Recebedor)
    linha = threading.Thread(target=servidor.serve_forever, daemon=True)
    linha.start()
    yield f"http://127.0.0.1:{servidor.server_port}/aviso", Recebedor.recebidos
    servidor.shutdown()
    servidor.server_close()


def contexto_de_falha() -> dict:
    instancia = SimpleNamespace(dag_id="pipeline_dados", task_id="validar_carga", run_id="manual__1", try_number=1)
    return {"task_instance": instancia, "exception": etapas.FalhaDeQualidade("horario_nao_passa_da_capacidade")}


class TestAviso:
    def test_envia_ao_webhook(self, webhook, monkeypatch, caplog):
        url, recebidos = webhook
        monkeypatch.setenv("ALERTA_WEBHOOK_URL", url)

        alertas.avisar_falha(contexto_de_falha())

        (aviso,) = recebidos
        assert "pipeline_dados.validar_carga" in aviso["text"]
        assert "horario_nao_passa_da_capacidade" in aviso["text"]
        assert aviso["content"] == aviso["text"]
        assert "pipeline_dados.validar_carga" in caplog.text

    def test_sem_webhook_so_registra_no_log(self, monkeypatch, caplog):
        monkeypatch.delenv("ALERTA_WEBHOOK_URL", raising=False)
        alertas.avisar_falha(contexto_de_falha())
        assert "horario_nao_passa_da_capacidade" in caplog.text

    def test_webhook_fora_do_ar_nao_esconde_a_falha(self, monkeypatch, caplog):
        monkeypatch.setenv("ALERTA_WEBHOOK_URL", "http://127.0.0.1:9/nada")
        alertas.avisar_falha(contexto_de_falha())  # não levanta exceção
        assert "Não foi possível enviar o aviso" in caplog.text
