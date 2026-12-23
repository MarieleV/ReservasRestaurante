"""O que é lido de cada tabela da API, e como chega ao lago.

Nome, CPF, e-mail, telefone e observações nunca são lidos. O id do cliente é trocado por um
pseudônimo antes de qualquer gravação.
"""

from __future__ import annotations

import hashlib
import hmac
from dataclasses import dataclass

import pyarrow as pa

UTC = pa.timestamp("us", tz="UTC")


@dataclass(frozen=True)
class Tabela:
    nome: str
    consulta: str
    """SELECT com os filtros `%(desde)s` (exclusivo) e `%(ate)s` (exclusivo) na coluna da marca d'água.
    Nulos, não filtram."""
    marca: str
    """Coluna que diz quando a linha mudou. A marca d'água é o maior valor já lido."""
    chave: tuple[str, ...]
    """Identifica uma versão da linha. A mesma versão nunca é gravada duas vezes."""
    esquema: pa.Schema


CLIENTES = Tabela(
    nome="clientes",
    consulta="""
        SELECT id AS cliente_id, criado_em, atualizado_em
        FROM clientes
        WHERE (%(desde)s::timestamptz IS NULL OR atualizado_em > %(desde)s)
            AND (%(ate)s::timestamptz IS NULL OR atualizado_em < %(ate)s)
        ORDER BY atualizado_em, id""",
    marca="atualizado_em",
    chave=("cliente_chave", "atualizado_em"),
    esquema=pa.schema([("cliente_chave", pa.string()), ("criado_em", UTC), ("atualizado_em", UTC)]),
)

RESERVAS = Tabela(
    nome="reservas",
    consulta="""
        SELECT id, cliente_id, numero_pessoas, data_hora, status, criado_em, atualizado_em
        FROM reservas
        WHERE (%(desde)s::timestamptz IS NULL OR atualizado_em > %(desde)s)
            AND (%(ate)s::timestamptz IS NULL OR atualizado_em < %(ate)s)
        ORDER BY atualizado_em, id""",
    marca="atualizado_em",
    chave=("id", "atualizado_em"),
    esquema=pa.schema(
        [
            ("id", pa.int32()),
            ("cliente_chave", pa.string()),
            ("numero_pessoas", pa.int32()),
            ("data_hora", UTC),
            ("status", pa.string()),
            ("criado_em", UTC),
            ("atualizado_em", UTC),
        ]
    ),
)

# O cliente vem da reserva, para que a exclusão de uma conta alcance também os eventos.
EVENTOS = Tabela(
    nome="reservas_eventos",
    consulta="""
        SELECT e.id, e.reserva_id, r.cliente_id, e.status_anterior, e.status_novo, e.autor, e.ocorrido_em
        FROM reservas_eventos e
        JOIN reservas r ON r.id = e.reserva_id
        WHERE (%(desde)s::timestamptz IS NULL OR e.ocorrido_em > %(desde)s)
            AND (%(ate)s::timestamptz IS NULL OR e.ocorrido_em < %(ate)s)
        ORDER BY e.ocorrido_em, e.id""",
    marca="ocorrido_em",
    chave=("id",),
    esquema=pa.schema(
        [
            ("id", pa.int64()),
            ("reserva_id", pa.int32()),
            ("cliente_chave", pa.string()),
            ("status_anterior", pa.string()),
            ("status_novo", pa.string()),
            ("autor", pa.string()),
            ("ocorrido_em", UTC),
        ]
    ),
)

TABELAS = (CLIENTES, RESERVAS, EVENTOS)


class Pseudonimo:
    """HMAC-SHA256 do id do cliente.

    Um hash simples seria reversível: os ids são sequenciais, e bastaria calcular o hash de 1, 2, 3...
    Sem a chave secreta, não dá. A mesma chave precisa ser usada sempre, ou o mesmo cliente ganha
    pseudônimos diferentes em execuções diferentes.
    """

    TAMANHO_MINIMO = 32

    def __init__(self, chave_secreta: str) -> None:
        if len(chave_secreta) < self.TAMANHO_MINIMO:
            raise ValueError(f"A chave do pseudônimo precisa de pelo menos {self.TAMANHO_MINIMO} caracteres.")
        self._chave = chave_secreta.encode()

    def __call__(self, cliente_id: int) -> str:
        return hmac.new(self._chave, str(cliente_id).encode(), hashlib.sha256).hexdigest()


def para_o_lago(linhas: list[dict], pseudonimo: Pseudonimo) -> list[dict]:
    """Troca `cliente_id` pelo pseudônimo. Nenhuma linha sai daqui com o id original."""
    for linha in linhas:
        linha["cliente_chave"] = pseudonimo(linha.pop("cliente_id"))
    return linhas
