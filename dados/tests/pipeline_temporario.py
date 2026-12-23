"""O pipeline inteiro num diretório temporário: banco de origem, lago Parquet e armazém DuckDB."""

import json
import os
import shutil
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

import duckdb
import psycopg
from banco import aplicar_migrations, recriar

from gerador.carga import carregar
from gerador.simulacao import Parametros, gerar
from ingestao.execucao import ingerir
from ingestao.lago import Lago
from ingestao.tabelas import Pseudonimo

PROJETO = Path(__file__).resolve().parents[1] / "transformacao"


def preparar_origem(nome: str, meses: int = 3) -> str:
    """Um banco com alguns meses de dados sintéticos. Antes de hoje: tudo o que foi gerado está no passado,
    e as reservas futuras vão até 30 dias adiante."""
    url = recriar(nome)
    aplicar_migrations(url)
    carregar(gerar(Parametros(referencia=date.today() - timedelta(days=2), meses=meses)), url, limpar=False)
    return url


class Pipeline:
    def __init__(self, url: str, pasta: Path) -> None:
        self.url = url
        self.pasta = pasta
        self.lago = Lago(pasta / "lago")
        self.armazem = pasta / "nobre.duckdb"
        self.pseudonimo = Pseudonimo("chave-de-teste-com-mais-de-32-caracteres")

    def ingerir(self) -> None:
        ingerir(self.url, self.lago, self.pseudonimo)

    def construir(self, variaveis: dict | None = None, deve_passar: bool = True) -> subprocess.CompletedProcess:
        # Em outro processo, como na linha de comando: o dbt solta o arquivo do DuckDB quando termina.
        dbt = shutil.which("dbt", path=str(Path(sys.executable).parent))
        argumentos = [dbt, "build", "--project-dir", str(PROJETO), "--profiles-dir", str(PROJETO)]
        argumentos += ["--target-path", str(self.pasta / "target"), "--log-path", str(self.pasta / "logs")]
        if variaveis:
            argumentos += ["--vars", json.dumps(variaveis)]
        ambiente = os.environ | {"NOBRE_LAGO": str(self.lago.raiz), "NOBRE_ARMAZEM": str(self.armazem)}
        ambiente["NO_COLOR"] = "1"
        resultado = subprocess.run(argumentos, env=ambiente, capture_output=True, text=True, encoding="utf-8")
        if deve_passar:
            assert resultado.returncode == 0, f"dbt build falhou:\n{resultado.stdout[-3000:]}"
        return resultado

    def situacao(self) -> dict[str, str]:
        """O resultado de cada nó do último dbt build, pelo nome: success, pass, fail, skipped..."""
        resultados = json.loads((self.pasta / "target" / "run_results.json").read_text("utf-8"))["results"]
        # unique_id é tipo.projeto.nome, e os testes genéricos ainda terminam com um hash.
        return {r["unique_id"].split(".")[2]: r["status"] for r in resultados}

    def armazem_sql(self, consulta: str) -> list[tuple]:
        with duckdb.connect(str(self.armazem), read_only=True) as conexao:
            return conexao.sql(consulta).fetchall()

    def origem(self, consulta: str) -> list[tuple]:
        with psycopg.connect(self.url) as conexao:
            return conexao.execute(consulta).fetchall()

    def alterar_origem(self, comando: str) -> list[tuple]:
        with psycopg.connect(self.url, autocommit=True) as conexao:
            cursor = conexao.execute(comando)
            return cursor.fetchall() if cursor.description else []
