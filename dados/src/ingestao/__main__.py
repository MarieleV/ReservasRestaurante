"""Linha de comando: `ingerir`, ou `python -m ingestao`."""

from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import date, timedelta
from pathlib import Path

from .execucao import JANELA_PADRAO, ingerir, periodo_local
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
    parser.add_argument(
        "--reprocessar-desde",
        type=date.fromisoformat,
        metavar="AAAA-MM-DD",
        help="reprocessa as linhas alteradas a partir deste dia, gravando só as que faltam no lago",
    )
    parser.add_argument(
        "--reprocessar-ate",
        type=date.fromisoformat,
        metavar="AAAA-MM-DD",
        help="último dia do reprocessamento (padrão: o mesmo dia do início)",
    )
    args = parser.parse_args(argv)
    if args.reprocessar_ate and not args.reprocessar_desde:
        parser.error("--reprocessar-ate exige --reprocessar-desde")
    periodo = None
    if args.reprocessar_desde:
        try:
            periodo = periodo_local(args.reprocessar_desde, args.reprocessar_ate or args.reprocessar_desde)
        except ValueError as erro:
            parser.error(str(erro))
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

    resultado = ingerir(args.banco, Lago(args.lago), pseudonimo, timedelta(minutes=args.janela_minutos), periodo)
    for tabela, numeros in resultado.tabelas.items():
        print(f"{tabela}: {numeros['lidas']} lidas, {numeros['gravadas']} gravadas")
    if resultado.exclusoes:
        print(f"exclusões: {resultado.exclusoes} clientes, {resultado.linhas_apagadas} linhas apagadas do lago")
    return 0


if __name__ == "__main__":
    sys.exit(main())
