"""As etapas do pipeline, sem depender do Airflow: a DAG só as chama, e os testes também.

ingerir                   lê o que mudou no banco da API e grava no lago
validar_carga             dbt build do staging e de int_carga, com as regras de qualidade
construir_tabelas_finais  dbt build das dimensões e dos fatos, com as verificações deles

Se uma regra de qualidade falha em validar_carga, a etapa levanta FalhaDeQualidade e as tabelas
finais não são construídas. Tentar de novo não conserta o dado: a DAG não repete essa falha.
O mesmo vale para configuração faltando (ConfiguracaoInvalida). Qualquer outro erro (banco fora do ar,
disco cheio) é técnico e pode ser repetido.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path

import duckdb

from ingestao.execucao import ingerir as ingerir_no_lago
from ingestao.execucao import periodo_local
from ingestao.lago import Lago
from ingestao.tabelas import Pseudonimo

PROJETO_DBT = Path(__file__).resolve().parents[2] / "transformacao"

# As duas etapas juntas são o mesmo que um dbt build completo.
SELECOES = {
    # cautious: só os testes cujos modelos estão todos nesta etapa. Os que leem tabelas finais ficam para a próxima.
    "validar_carga": ["--select", "+int_carga", "horarios", "--indirect-selection", "cautious"],
    "construir_tabelas_finais": ["--select", "path:models/marts"],
}
AMOSTRA = 5


class NaoAdiantaRepetir(Exception):
    """Um erro que se repetiria igual numa nova tentativa. A DAG falha de vez, sem tentar de novo."""


class FalhaDeQualidade(NaoAdiantaRepetir):
    """Os dados violam uma regra. É preciso corrigir a origem e reprocessar."""


class ConfiguracaoInvalida(NaoAdiantaRepetir):
    """Falta uma configuração obrigatória."""


@dataclass(frozen=True)
class Configuracao:
    banco: str
    lago: Path
    armazem: Path
    chave_do_pseudonimo: str
    saida_do_dbt: Path

    @classmethod
    def do_ambiente(cls) -> Configuracao:
        chave = os.environ.get("INGESTAO_CHAVE_PSEUDONIMO", "")
        if not chave:
            raise ConfiguracaoInvalida(
                "Defina INGESTAO_CHAVE_PSEUDONIMO: sem a chave, o pipeline não pode pseudonimizar os clientes."
            )
        dados = PROJETO_DBT.parent
        return cls(
            banco=os.environ.get("INGESTAO_BANCO", "postgresql://nobre:nobre@127.0.0.1:5433/nobre"),
            lago=Path(os.environ.get("NOBRE_LAGO", dados / "lago")),
            armazem=Path(os.environ.get("NOBRE_ARMAZEM", dados / "armazem" / "nobre.duckdb")),
            chave_do_pseudonimo=chave,
            saida_do_dbt=Path(os.environ.get("DBT_SAIDA", PROJETO_DBT / "target")),
        )


def ingerir(config: Configuracao, desde: date | None = None, ate: date | None = None) -> dict:
    """Ingestão diária, ou reprocessamento dos dias de `desde` a `ate` (inclusive) se `desde` vier."""
    periodo = periodo_local(desde, ate or desde) if desde else None
    resultado = ingerir_no_lago(
        config.banco, Lago(config.lago), Pseudonimo(config.chave_do_pseudonimo), periodo=periodo
    )
    return {"execucao": resultado.execucao, "tabelas": resultado.tabelas, "exclusoes": resultado.exclusoes}


def _dbt() -> str:
    """O dbt do ambiente: DBT_EXECUTAVEL (na imagem do Airflow, ele tem um ambiente próprio) ou o do venv."""
    return os.environ.get("DBT_EXECUTAVEL") or shutil.which("dbt", path=str(Path(sys.executable).parent)) or "dbt"


def construir(config: Configuracao, etapa: str, variaveis: dict | None = None) -> dict:
    """Roda o dbt build de uma etapa. Devolve quantos modelos e testes passaram."""
    config.armazem.parent.mkdir(parents=True, exist_ok=True)
    alvo = config.saida_do_dbt / etapa
    comando = [_dbt(), "build", "--project-dir", str(PROJETO_DBT), "--profiles-dir", str(PROJETO_DBT)]
    comando += ["--target-path", str(alvo), "--log-path", str(alvo / "logs"), *SELECOES[etapa]]
    if variaveis:
        comando += ["--vars", json.dumps(variaveis)]
    ambiente = os.environ | {"NOBRE_LAGO": str(config.lago), "NOBRE_ARMAZEM": str(config.armazem), "NO_COLOR": "1"}
    saida = subprocess.run(comando, env=ambiente, capture_output=True, text=True, encoding="utf-8")

    resultados_dbt = alvo / "run_results.json"
    resultados = json.loads(resultados_dbt.read_text("utf-8"))["results"] if resultados_dbt.exists() else []
    reprovados = [r for r in resultados if r["status"] == "fail"]
    if reprovados:
        raise FalhaDeQualidade(_explicar(config, etapa, reprovados))
    if saida.returncode != 0:
        raise RuntimeError(f"dbt build ({etapa}) terminou com código {saida.returncode}:\n{saida.stdout[-4000:]}")
    return {
        "modelos": sum(1 for r in resultados if r["unique_id"].startswith(("model.", "seed."))),
        "testes": sum(1 for r in resultados if r["unique_id"].startswith("test.")),
    }


def _explicar(config: Configuracao, etapa: str, reprovados: list[dict]) -> str:
    """A regra, quantos registros a violaram, onde vê-los e os primeiros deles."""
    consequencia = (
        "As tabelas finais não foram construídas."
        if etapa == "validar_carga"
        else "As tabelas finais foram construídas, mas não passaram nas verificações."
    )
    linhas = [f"{len(reprovados)} regra(s) de qualidade falharam em {etapa}. {consequencia}"]
    with duckdb.connect(str(config.armazem), read_only=True) as conexao:
        for resultado in reprovados:
            nome = resultado["unique_id"].split(".")[2]
            tabela = resultado.get("relation_name") or f'"main_falhas"."{nome}"'
            linhas.append(f"- {nome}: {resultado['failures']} registro(s). Todos em: select * from {tabela}")
            consulta = conexao.sql(f"select * from {tabela} limit {AMOSTRA}")
            for registro in consulta.fetchall():
                linhas.append(
                    "    " + ", ".join(f"{c}={_valor(v)}" for c, v in zip(consulta.columns, registro, strict=True))
                )
    return "\n".join(linhas)


def _valor(valor: object) -> str:
    if isinstance(valor, datetime | date):
        return valor.isoformat()
    texto = str(valor)
    return texto if len(texto) <= 20 else texto[:17] + "..."
