"""Uma execução da ingestão: lê o que mudou desde a última vez e grava no lago.

Marca d'água e janela de releitura
----------------------------------
Cada tabela guarda a maior data já lida (a marca d'água). A próxima execução lê a partir de
`marca - janela`, e não da marca exata, porque o PostgreSQL grava `now()` com a hora do início da
transação: uma transação lenta pode confirmar depois da leitura uma linha com hora anterior à marca.
A janela recupera essas linhas atrasadas.

Para não gravar duas vezes o que a janela relê, o estado guarda as chaves das versões já gravadas
dentro da janela. Rodar duas vezes seguidas não grava nada na segunda.

Exclusões de conta
------------------
Uma conta excluída na API some do banco junto com as reservas e os eventos. A ingestão compara os
clientes do banco com os do lago, grava os que sumiram em `bruto/exclusoes` e reescreve os arquivos
sem as linhas deles.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

import psycopg
from psycopg.rows import dict_row

from .lago import ESQUEMA_EXCLUSOES, EXCLUSOES, Lago
from .tabelas import CLIENTES, TABELAS, Pseudonimo, Tabela, para_o_lago

log = logging.getLogger("ingestao")

JANELA_PADRAO = timedelta(minutes=15)


@dataclass
class Resultado:
    execucao: str
    tabelas: dict[str, dict[str, int]] = field(default_factory=dict)
    na_origem: dict[str, int] = field(default_factory=dict)
    exclusoes: int = 0
    linhas_apagadas: int = 0


def _chave(tabela: Tabela, linha: dict) -> str:
    return "|".join(v.isoformat() if isinstance(v, datetime) else str(v) for v in (linha[c] for c in tabela.chave))


def _novas(tabela: Tabela, linhas: list[dict], anterior: dict, janela: timedelta) -> tuple[list[dict], dict]:
    """Separa as linhas ainda não gravadas e calcula o estado seguinte da tabela."""
    vistos = set(anterior.get("vistos", []))
    novas = [linha for linha in linhas if _chave(tabela, linha) not in vistos]

    marca = datetime.fromisoformat(anterior["marca"]) if anterior.get("marca") else None
    if linhas:
        maior = max(linha[tabela.marca] for linha in linhas)
        marca = maior if marca is None else max(marca, maior)
    if marca is None:
        return novas, {}

    # Tudo o que ainda cabe na próxima janela foi lido agora: `linhas` cobre desde `marca anterior - janela`.
    limite = marca - janela
    vistos_seguintes = sorted(_chave(tabela, linha) for linha in linhas if linha[tabela.marca] > limite)
    return novas, {"marca": marca.isoformat(), "vistos": vistos_seguintes}


def ingerir(url: str, lago: Lago, pseudonimo: Pseudonimo, janela: timedelta = JANELA_PADRAO) -> Resultado:
    inicio = datetime.now(UTC)
    relogio = time.perf_counter()
    resultado = Resultado(execucao=inicio.strftime("%Y%m%dT%H%M%S%fZ"))
    data = inicio.date().isoformat()
    registro: dict = {"execucao": resultado.execucao, "inicio": inicio, "status": "falha"}

    try:
        estado = lago.estado()
        with psycopg.connect(url, row_factory=dict_row) as conexao:
            # Uma só fotografia do banco para todas as tabelas: um evento nunca chega sem a sua reserva.
            conexao.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
            conexao.read_only = True
            with conexao.transaction():
                lidas = {}
                for tabela in TABELAS:
                    anterior = estado.get(tabela.nome, {})
                    desde = datetime.fromisoformat(anterior["marca"]) - janela if anterior.get("marca") else None
                    lidas[tabela.nome] = conexao.execute(tabela.consulta, {"desde": desde}).fetchall()
                ids_no_banco = {linha["id"] for linha in conexao.execute("SELECT id FROM clientes")}
                # Quantas linhas a origem tinha neste instante: os testes de qualidade comparam com o destino.
                na_origem = {
                    tabela.nome: conexao.execute(f"SELECT count(*) AS n FROM {tabela.nome}").fetchone()["n"]
                    for tabela in TABELAS
                }

        for tabela in TABELAS:
            linhas = para_o_lago(lidas[tabela.nome], pseudonimo)
            novas, seguinte = _novas(tabela, linhas, estado.get(tabela.nome, {}), janela)
            if novas:
                lago.gravar(tabela.nome, novas, tabela.esquema, resultado.execucao, data)
            # A marca só avança depois que o arquivo está gravado.
            if seguinte:
                estado[tabela.nome] = seguinte
                lago.salvar_estado(estado)
            resultado.tabelas[tabela.nome] = {"lidas": len(linhas), "gravadas": len(novas)}

        no_lago = lago.ler(CLIENTES.nome, ["cliente_chave"])
        chaves_no_lago = set(no_lago["cliente_chave"].to_pylist()) if no_lago is not None else set()
        excluidas = chaves_no_lago - {pseudonimo(cliente_id) for cliente_id in ids_no_banco}
        if excluidas:
            # Primeiro o registro da exclusão, depois a limpeza: se a limpeza falhar, a próxima
            # execução encontra as mesmas chaves e tenta de novo.
            detectada = [{"cliente_chave": chave, "detectada_em": inicio} for chave in sorted(excluidas)]
            lago.gravar(EXCLUSOES, detectada, ESQUEMA_EXCLUSOES, resultado.execucao, data)
            resultado.linhas_apagadas = lago.apagar_clientes(excluidas, (t.nome for t in TABELAS))
            resultado.exclusoes = len(excluidas)

        resultado.na_origem = na_origem
        registro.update(status="ok", tabelas=resultado.tabelas, na_origem=na_origem)
        registro.update(exclusoes=resultado.exclusoes, linhas_apagadas=resultado.linhas_apagadas)
        return resultado
    except Exception as erro:
        registro.update(tabelas=resultado.tabelas, erro=f"{type(erro).__name__}: {erro}")
        raise
    finally:
        registro["duracao_s"] = round(time.perf_counter() - relogio, 3)
        lago.registrar_execucao(registro)
        log.info("execucao %s", registro)
