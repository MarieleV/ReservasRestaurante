"""Aviso de falha do pipeline: no log sempre, e num webhook (Slack, Discord, Teams) se houver um.

O Airflow chama `avisar_falha` quando uma tarefa falha de vez, depois das novas tentativas.
"""

from __future__ import annotations

import json
import logging
import os
import urllib.request

log = logging.getLogger("pipeline.alertas")


def texto_do_aviso(contexto: dict) -> str:
    instancia = contexto.get("task_instance") or contexto.get("ti")
    dag = getattr(instancia, "dag_id", "?")
    tarefa = getattr(instancia, "task_id", "?")
    execucao = getattr(instancia, "run_id", contexto.get("run_id", "?"))
    tentativas = getattr(instancia, "try_number", "?")
    erro = contexto.get("exception") or "erro desconhecido"
    return f"Pipeline de dados falhou: {dag}.{tarefa}, execução {execucao}, tentativa {tentativas}.\n{erro}"


def avisar_falha(contexto: dict) -> None:
    """on_failure_callback do Airflow. Nunca levanta exceção: um aviso que falha não pode esconder a falha."""
    texto = texto_do_aviso(contexto)
    log.error(texto)
    url = os.environ.get("ALERTA_WEBHOOK_URL")
    if not url:
        return
    # "text" para Slack e Teams, "content" (até 2000 caracteres) para Discord.
    corpo = json.dumps({"text": texto, "content": texto[:1900]}).encode()
    pedido = urllib.request.Request(url, data=corpo, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(pedido, timeout=10):
            pass
    except Exception:
        log.exception("Não foi possível enviar o aviso ao webhook.")
