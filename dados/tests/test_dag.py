"""A configuração da DAG: tarefas, ordem, novas tentativas, tempos limite e aviso de falha.

Só roda onde o Airflow está instalado, como na imagem de dados/orquestracao. No Windows, é pulado.
"""

import importlib.util
from datetime import timedelta
from pathlib import Path

import pytest

pytest.importorskip("airflow")

from airflow.sdk.exceptions import AirflowFailException

from pipeline import alertas, etapas

ARQUIVO = Path(__file__).resolve().parents[1] / "orquestracao" / "dags" / "pipeline_dados.py"


@pytest.fixture(scope="module")
def modulo():
    especificacao = importlib.util.spec_from_file_location("pipeline_dados", ARQUIVO)
    modulo = importlib.util.module_from_spec(especificacao)
    especificacao.loader.exec_module(modulo)
    return modulo


@pytest.fixture(scope="module")
def dag(modulo):
    return modulo.DAG_PIPELINE


def test_tres_etapas_em_ordem(dag):
    assert [t.task_id for t in dag.topological_sort()] == ["ingerir", "validar_carga", "construir_tabelas_finais"]


def test_todo_dia_sem_execucoes_sobrepostas(dag):
    assert dag.timetable.expression == "0 4 * * *"
    assert str(dag.timetable.timezone) == "America/Sao_Paulo"
    assert str(dag.timezone.name) == "America/Sao_Paulo"
    assert dag.catchup is False
    assert dag.max_active_runs == 1
    assert dag.dagrun_timeout == timedelta(hours=1)


def test_novas_tentativas_tempo_limite_e_aviso(dag):
    for tarefa in dag.tasks:
        assert tarefa.retries == 2, tarefa.task_id
        assert tarefa.retry_exponential_backoff, tarefa.task_id
        assert tarefa.execution_timeout is not None and tarefa.execution_timeout <= timedelta(minutes=20)
        avisos = tarefa.on_failure_callback
        assert alertas.avisar_falha in (avisos if isinstance(avisos, list) else [avisos]), tarefa.task_id


def test_parametros_de_reprocessamento(dag):
    assert set(dag.params) == {"reprocessar_desde", "reprocessar_ate"}
    assert dag.params["reprocessar_desde"] is None


def test_falha_de_dados_nao_ganha_nova_tentativa(modulo):
    def quebra():
        raise etapas.FalhaDeQualidade("regra")

    with pytest.raises(AirflowFailException, match="regra"):
        modulo._sem_repetir(quebra)


def test_erro_tecnico_segue_para_nova_tentativa(modulo):
    def quebra():
        raise ConnectionError("banco fora do ar")

    with pytest.raises(ConnectionError):
        modulo._sem_repetir(quebra)
