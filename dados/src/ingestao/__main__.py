"""Linha de comando: `ingerir`, ou `python -m ingestao`."""

from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import timedelta
from pathlib import Path

from .execucao import JANELA_PADRAO, ingerir
from .lago import Lago
from .tabelas import Pseudonimo

BANCO_PADRAO = "postgresql://nobre:nobre@127.0.0.1:5433/nobre"
LAGO_PADRAO = Path(__file__).resolve().parents[2] / "lago"
VARIAVEL_DA_CHAVE = "INGESTAO_CHAVE_PSEUDONIMO"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="ingerir", description="Copia o que mudou no banco da API para Parquet.")
    parser.add_argument("--banco", default=os.environ.get("INGESTAO_BANCO", BANCO_PADRAO))
    parser.add_argument("--lago", type=Path, default=LAGO_PADRAO, help=f"pasta do lago (padrão: {LAGO_PADRAO})")
    parser.add_argument(
        "--janela-minutos",
        type=int,
        default=int(JANELA_PADRAO.total_seconds() // 60),
        help="quanto reler antes da marca d'água, para pegar linhas confirmadas com atraso",
    )
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    chave = os.environ.get(VARIAVEL_DA_CHAVE)
    if not chave:
        print(f"Defina {VARIAVEL_DA_CHAVE} com uma chave secreta de 32 caracteres ou mais.", file=sys.stderr)
        return 2
    try:
        pseudonimo = Pseudonimo(chave)
    except ValueError as erro:
        print(erro, file=sys.stderr)
        return 2

    resultado = ingerir(args.banco, Lago(args.lago), pseudonimo, timedelta(minutes=args.janela_minutos))
    for tabela, numeros in resultado.tabelas.items():
        print(f"{tabela}: {numeros['lidas']} lidas, {numeros['gravadas']} gravadas")
    if resultado.exclusoes:
        print(f"exclusões: {resultado.exclusoes} clientes, {resultado.linhas_apagadas} linhas apagadas do lago")
    return 0


if __name__ == "__main__":
    sys.exit(main())
