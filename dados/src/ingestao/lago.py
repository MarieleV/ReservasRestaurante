"""Arquivos do lago: Parquet na camada bruta, e o estado de cada tabela.

lago/
  bruto/<tabela>/data_ingestao=AAAA-MM-DD/<execução>.parquet
  bruto/exclusoes/data_ingestao=AAAA-MM-DD/<execução>.parquet   clientes que excluíram a conta
  _controle/estado.json                                        marca d'água de cada tabela
  _controle/execucoes.jsonl                                    uma linha por execução

Tudo é gravado primeiro em um arquivo temporário e depois renomeado. Uma falha no meio nunca deixa
um arquivo pela metade, e o estado só muda depois que os dados estão gravados.
"""

from __future__ import annotations

import json
import os
from collections.abc import Iterable
from datetime import datetime
from pathlib import Path

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

EXCLUSOES = "exclusoes"
ESQUEMA_EXCLUSOES = pa.schema([("cliente_chave", pa.string()), ("detectada_em", pa.timestamp("us", tz="UTC"))])


class Lago:
    def __init__(self, raiz: Path) -> None:
        self.raiz = raiz
        self.bruto = raiz / "bruto"
        self.controle = raiz / "_controle"

    # --- dados ---

    def gravar(self, tabela: str, linhas: list[dict], esquema: pa.Schema, execucao: str, data: str) -> Path:
        destino = self.bruto / tabela / f"data_ingestao={data}" / f"{execucao}.parquet"
        destino.parent.mkdir(parents=True, exist_ok=True)
        _gravar_parquet(pa.Table.from_pylist(linhas, schema=esquema), destino)
        return destino

    def arquivos(self, tabela: str) -> list[Path]:
        return sorted((self.bruto / tabela).glob("data_ingestao=*/*.parquet"))

    def ler(self, tabela: str, colunas: list[str] | None = None) -> pa.Table | None:
        arquivos = self.arquivos(tabela)
        if not arquivos:
            return None
        return pa.concat_tables(pq.read_table(arquivo, columns=colunas) for arquivo in arquivos)

    def apagar_clientes(self, chaves: set[str], tabelas: Iterable[str]) -> int:
        """Reescreve os arquivos sem as linhas destes clientes. Devolve quantas linhas saíram."""
        removidas = 0
        filtro = pa.array(sorted(chaves), pa.string())
        for tabela in tabelas:
            for arquivo in self.arquivos(tabela):
                dados = pq.read_table(arquivo)
                manter = pc.invert(pc.is_in(dados["cliente_chave"], value_set=filtro))
                restantes = dados.filter(manter)
                if restantes.num_rows == dados.num_rows:
                    continue
                removidas += dados.num_rows - restantes.num_rows
                if restantes.num_rows == 0:
                    arquivo.unlink()
                else:
                    _gravar_parquet(restantes, arquivo)
        return removidas

    # --- estado e registro ---

    def _gravar_texto(self, destino: Path, texto: str) -> None:
        destino.parent.mkdir(parents=True, exist_ok=True)
        temporario = destino.with_suffix(destino.suffix + ".tmp")
        temporario.write_text(texto, "utf-8")
        os.replace(temporario, destino)

    def estado(self) -> dict:
        arquivo = self.controle / "estado.json"
        return json.loads(arquivo.read_text("utf-8")) if arquivo.exists() else {}

    def salvar_estado(self, estado: dict) -> None:
        self._gravar_texto(self.controle / "estado.json", json.dumps(estado, indent=2, ensure_ascii=False))

    def registrar_execucao(self, registro: dict) -> None:
        self.controle.mkdir(parents=True, exist_ok=True)
        with (self.controle / "execucoes.jsonl").open("a", encoding="utf-8") as arquivo:
            arquivo.write(json.dumps(registro, ensure_ascii=False, default=_texto) + "\n")

    def execucoes(self) -> list[dict]:
        arquivo = self.controle / "execucoes.jsonl"
        if not arquivo.exists():
            return []
        return [json.loads(linha) for linha in arquivo.read_text("utf-8").splitlines() if linha]


def _gravar_parquet(tabela: pa.Table, destino: Path) -> None:
    temporario = destino.with_suffix(".parquet.tmp")
    try:
        pq.write_table(tabela, temporario)
        os.replace(temporario, destino)
    finally:
        temporario.unlink(missing_ok=True)


def _texto(valor: object) -> str:
    if isinstance(valor, datetime):
        return valor.isoformat()
    raise TypeError(type(valor))
