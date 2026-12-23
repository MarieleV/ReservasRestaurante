"""Pipeline de dados diário: ingestão, validação da carga e tabelas finais.

## Etapas

1. **ingerir**: copia para o lago o que mudou no banco da API desde a última execução.
2. **validar_carga**: dbt build do staging com as regras de qualidade. Se uma regra falha, para aqui.
3. **construir_tabelas_finais**: dbt build das dimensões e dos fatos, com as verificações deles.

## Falhas

Erros técnicos (banco fora do ar, disco cheio) ganham duas novas tentativas. Uma regra de qualidade
que falha não: o aviso diz a regra e os registros, e é preciso corrigir a origem e reprocessar.

## Reprocessar um período

Dispare a DAG com `reprocessar_desde` e `reprocessar_ate` (AAAA-MM-DD). A ingestão relê da origem as
linhas alteradas nesses dias e grava só as que faltam no lago; depois as tabelas são reconstruídas.
Rodar o mesmo período de novo não duplica nada.
"""

from __future__ import annotations

from datetime import date, timedelta

import pendulum
from airflow.sdk import Param, dag, task
from airflow.sdk.exceptions import AirflowFailException

from pipeline import alertas, etapas


def _sem_repetir(funcao, *argumentos, **nomeados):
    """Executa a etapa; um erro que se repetiria igual falha a tarefa de vez, sem novas tentativas."""
    try:
        return funcao(*argumentos, **nomeados)
    except etapas.NaoAdiantaRepetir as erro:
        raise AirflowFailException(str(erro)) from erro


def _data(texto: str | None) -> date | None:
    return date.fromisoformat(texto) if texto else None


@dag(
    dag_id="pipeline_dados",
    description="Ingestão, validação da carga e tabelas finais do Restaurante Nobre",
    doc_md=__doc__,
    schedule="0 4 * * *",  # todo dia às 4:00, no fuso do restaurante: o salão está fechado
    start_date=pendulum.datetime(2026, 12, 1, tz="America/Sao_Paulo"),
    catchup=False,
    max_active_runs=1,  # duas execuções ao mesmo tempo disputariam o lago e o armazém
    dagrun_timeout=timedelta(hours=1),
    default_args={
        "retries": 2,
        "retry_delay": timedelta(minutes=1),
        "retry_exponential_backoff": True,
        "max_retry_delay": timedelta(minutes=10),
        "on_failure_callback": alertas.avisar_falha,
    },
    params={
        "reprocessar_desde": Param(
            None, type=["null", "string"], format="date", description="Primeiro dia a reprocessar (AAAA-MM-DD)"
        ),
        "reprocessar_ate": Param(
            None, type=["null", "string"], format="date", description="Último dia; vazio, o mesmo do início"
        ),
    },
    tags=["dados"],
)
def pipeline_dados():
    @task(execution_timeout=timedelta(minutes=15))
    def ingerir(params: dict | None = None) -> dict:
        params = params or {}
        config = _sem_repetir(etapas.Configuracao.do_ambiente)
        desde, ate = _data(params.get("reprocessar_desde")), _data(params.get("reprocessar_ate"))
        if ate and not desde:
            raise AirflowFailException("reprocessar_ate exige reprocessar_desde.")
        return _sem_repetir(etapas.ingerir, config, desde, ate)

    @task(execution_timeout=timedelta(minutes=20))
    def validar_carga() -> dict:
        config = _sem_repetir(etapas.Configuracao.do_ambiente)
        return _sem_repetir(etapas.construir, config, "validar_carga")

    @task(execution_timeout=timedelta(minutes=20))
    def construir_tabelas_finais() -> dict:
        config = _sem_repetir(etapas.Configuracao.do_ambiente)
        return _sem_repetir(etapas.construir, config, "construir_tabelas_finais")

    ingerir() >> validar_carga() >> construir_tabelas_finais()


DAG_PIPELINE = pipeline_dados()
