"""Linha de comando: python -m gerador --help"""

from __future__ import annotations

import argparse
import os
import sys
import time
from collections import Counter
from datetime import date, datetime

from . import regras
from .carga import BANCO_PADRAO, BancoRecusado, carregar
from .simulacao import DadosGerados, Parametros, gerar


def resumir(dados: DadosGerados) -> str:
    reservas = dados.reservas
    passadas = [r for r in reservas if r.data_hora < dados.fim_da_referencia]
    status = Counter(r.status for r in reservas)
    visitas = Counter(r.cliente_id for r in passadas if r.status != "cancelada")
    dias_abertos = len({r.data_hora.date() for r in passadas})
    ativas = sum(1 for r in passadas if r.status != "cancelada")
    lotados = Counter(r.data_hora for r in passadas if r.status != "cancelada")
    vagas = dias_abertos * len(regras.HORARIOS) * regras.CAPACIDADE_POR_HORARIO
    ocupacao = f"{ativas / vagas:.0%}" if vagas else "sem dias passados"
    linhas = [
        f"Período: {dados.parametros.meses} meses até {dados.parametros.referencia}, "
        f"mais {dados.parametros.dias_futuros} dias de reservas futuras",
        f"Clientes: {len(dados.clientes)}",
        f"Reservas: {len(reservas)} ({', '.join(f'{n} {s}' for s, n in sorted(status.items()))})",
        f"Eventos de status: {len(dados.eventos)}",
        f"Pedidos recusados por horário lotado: {dados.pedidos_recusados_por_lotacao}",
        f"Horários que lotaram: {sum(1 for n in lotados.values() if n == regras.CAPACIDADE_POR_HORARIO)}",
        f"Ocupação média até a referência: {ocupacao}",
        f"Clientes com mais de uma visita: {sum(1 for n in visitas.values() if n > 1)} de {len(visitas)}",
    ]
    return "\n".join(linhas)


def _data(texto: str) -> date:
    try:
        return date.fromisoformat(texto)
    except ValueError as erro:
        raise argparse.ArgumentTypeError("use o formato 2026-12-31") from erro


def main(argumentos: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m gerador",
        description="Gera reservas fictícias e as carrega no PostgreSQL local da API.",
    )
    parser.add_argument("--semente", type=int, default=42, help="mesma semente e mesma referência, mesmos dados")
    parser.add_argument(
        "--referencia",
        type=_data,
        default=datetime.now(regras.FUSO).date(),
        help="último dia tratado como passado (padrão: hoje)",
    )
    parser.add_argument("--meses", type=int, default=24, help="meses de histórico (padrão: 24)")
    parser.add_argument("--banco", default=os.environ.get("DATABASE_URL", BANCO_PADRAO), help="URL do PostgreSQL")
    parser.add_argument("--limpar", action="store_true", help="apaga todos os dados do banco antes de carregar")
    parser.add_argument("--sem-carga", action="store_true", help="só gera e mostra o resumo, sem gravar")
    opcoes = parser.parse_args(argumentos)

    inicio = time.perf_counter()
    dados = gerar(Parametros(referencia=opcoes.referencia, semente=opcoes.semente, meses=opcoes.meses))
    print(resumir(dados))
    print(f"Gerado em {time.perf_counter() - inicio:.1f} s")
    if opcoes.sem_carga:
        return 0

    inicio = time.perf_counter()
    try:
        contagem = carregar(dados, opcoes.banco, limpar=opcoes.limpar)
    except BancoRecusado as erro:
        print(f"Carga recusada: {erro}", file=sys.stderr)
        return 1
    print(f"Carregado em {time.perf_counter() - inicio:.1f} s: {contagem}")
    print("Todas as contas geradas usam a senha 'senha-ficticia'.")
    print("Rode 'npm run db:seed' em back-end para recriar as contas de teste.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
