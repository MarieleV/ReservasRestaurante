"""Simula dois anos de reservas, na ordem em que os pedidos acontecem.

Todos os pedidos e cancelamentos do período entram em uma única fila, em ordem de tempo.
Assim a capacidade e a regra de uma reserva ativa por dia valem em todos os momentos, como na API;
um cancelamento libera a vaga para quem pedir depois dele; e ninguém reserva antes de se cadastrar.
"""

from __future__ import annotations

import heapq
import itertools
import math
import random
from bisect import bisect_left
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta

from . import regras
from .pessoas import gerar_pessoa

UM_MINUTO = timedelta(minutes=1)


@dataclass(frozen=True)
class Parametros:
    referencia: date
    """Último dia tratado como passado. Nada acontece depois do fim deste dia."""
    semente: int = 42
    meses: int = 24
    dias_futuros: int = 30
    """Dias depois da referência que já têm reservas feitas, ainda por acontecer."""


@dataclass
class Usuario:
    id: int
    nome: str
    cpf: str
    email: str
    telefone: str
    criado_em: datetime


@dataclass(eq=False)  # comparado pela identidade, para servir de chave em conjuntos
class Cliente:
    criado_em: datetime
    fidelidade: float
    id: int = 0

    @property
    def usuario_id(self) -> int:
        return self.id


@dataclass
class Evento:
    status_anterior: str | None
    status_novo: str
    autor: str
    ocorrido_em: datetime
    reserva: Reserva
    id: int = 0


@dataclass
class Reserva:
    cliente: Cliente
    numero_pessoas: int
    data_hora: datetime
    observacoes: str | None
    criado_em: datetime
    eventos: list[Evento] = field(default_factory=list)
    id: int = 0

    @property
    def cliente_id(self) -> int:
        return self.cliente.id

    @property
    def status(self) -> str:
        return self.eventos[-1].status_novo

    @property
    def atualizado_em(self) -> datetime:
        return self.eventos[-1].ocorrido_em

    def registrar(self, status_novo: str, autor: str, ocorrido_em: datetime) -> None:
        anterior = self.eventos[-1].status_novo if self.eventos else None
        self.eventos.append(Evento(anterior, status_novo, autor, ocorrido_em, self))


@dataclass
class DadosGerados:
    parametros: Parametros
    fim_da_referencia: datetime
    usuarios: list[Usuario]
    clientes: list[Cliente]
    reservas: list[Reserva]
    eventos: list[Evento]
    pedidos_recusados_por_lotacao: int


def fim_do_dia(dia: date) -> datetime:
    """Meia-noite do dia seguinte, no fuso do restaurante."""
    return datetime.combine(dia + timedelta(days=1), time(0), regras.FUSO)


def _sem_microssegundos(momento: datetime) -> datetime:
    return momento.replace(microsecond=0)


class _Simulacao:
    def __init__(self, parametros: Parametros) -> None:
        self.p = parametros
        self.rng = random.Random(parametros.semente)
        self.inicio = parametros.referencia - timedelta(days=round(parametros.meses * 365.25 / 12))
        self.fim = parametros.referencia + timedelta(days=parametros.dias_futuros)
        self.agora = fim_do_dia(parametros.referencia)
        self.fila: list[tuple[datetime, int, str, tuple]] = []
        self.ordem = itertools.count()  # desempate estável na fila: a mesma semente dá o mesmo resultado
        self.recusados = 0

        self.clientes: list[Cliente] = []
        self.fidelidade_acumulada: list[float] = []
        self.ativas_por_horario: Counter[datetime] = Counter()
        self.clientes_com_reserva_no_dia: defaultdict[date, set[Cliente]] = defaultdict(set)

    def agendar(self, momento: datetime, tipo: str, dados: tuple) -> None:
        heapq.heappush(self.fila, (momento, next(self.ordem), tipo, dados))

    # --- clientes ---

    def novo_cliente(self, criado_em: datetime) -> Cliente:
        cliente = Cliente(criado_em, self.rng.lognormvariate(0, regras.DISPERSAO_DA_FIDELIDADE))
        cliente.id = len(self.clientes)  # provisório: o id final segue a data do cadastro
        self.clientes.append(cliente)
        anterior = self.fidelidade_acumulada[-1] if self.fidelidade_acumulada else 0.0
        self.fidelidade_acumulada.append(anterior + cliente.fidelidade)
        return cliente

    def cliente_que_volta(self) -> Cliente | None:
        """Um cliente já cadastrado, com chance proporcional à fidelidade."""
        if not self.clientes:
            return None
        alvo = self.rng.random() * self.fidelidade_acumulada[-1]
        posicao = min(bisect_left(self.fidelidade_acumulada, alvo), len(self.clientes) - 1)
        return self.clientes[posicao]

    # --- pedidos ---

    def poisson(self, media: float) -> int:
        limite, k, produto = math.exp(-media), 0, self.rng.random()
        while produto > limite:
            k += 1
            produto *= self.rng.random()
        return k

    def procura(self, dia: date, horario: str) -> float:
        total_dias = max((self.fim - self.inicio).days, 1)
        inicial, final = regras.CRESCIMENTO_NO_PERIODO
        tendencia = inicial + (final - inicial) * (dia - self.inicio).days / total_dias
        return (
            regras.PEDIDOS_NO_PICO
            * regras.PROCURA_POR_HORARIO[horario]
            * regras.PROCURA_POR_DIA_DA_SEMANA[dia.weekday()]
            * regras.PROCURA_POR_MES[dia.month]
            * tendencia
        )

    def momento_do_pedido(self, inicio_reserva: datetime) -> datetime:
        rng = self.rng
        if rng.random() < regras.CHANCE_DE_RESERVAR_NO_DIA:
            # No próprio dia, a partir das 8:00.
            horas_disponiveis = inicio_reserva.hour + inicio_reserva.minute / 60 - 8
            antes = timedelta(hours=rng.uniform(0.5, horas_disponiveis))
            return _sem_microssegundos(inicio_reserva - antes)
        dias = min(regras.MAXIMO_DIAS_DE_ANTECEDENCIA, 1 + int(rng.expovariate(1 / regras.MEDIA_DIAS_DE_ANTECEDENCIA)))
        dia = inicio_reserva.date() - timedelta(days=dias)
        hora = time(rng.randrange(8, 23), rng.randrange(60), rng.randrange(60))
        return datetime.combine(dia, hora, regras.FUSO)

    def agendar_pedidos(self) -> None:
        dia = self.inicio
        while dia <= self.fim:
            if dia.weekday() in regras.DIAS_DE_ATENDIMENTO:
                for horario in regras.HORARIOS:
                    hora, minuto = map(int, horario.split(":"))
                    inicio_reserva = datetime.combine(dia, time(hora, minuto), regras.FUSO)
                    for _ in range(self.poisson(self.procura(dia, horario))):
                        pedido = self.momento_do_pedido(inicio_reserva)
                        if pedido < self.agora:  # pedidos depois da referência ainda não aconteceram
                            self.agendar(pedido, "pedido", (inicio_reserva,))
            dia += timedelta(days=1)

    # --- desfecho de cada reserva ---

    def momento_do_cancelamento(self, pedido: datetime, inicio_reserva: datetime) -> datetime:
        rng = self.rng
        sorteio = rng.random()
        if sorteio < regras.CHANCE_DE_CANCELAR_DEPOIS_DO_HORARIO:
            momento = inicio_reserva + timedelta(minutes=rng.uniform(1, 180))
        elif sorteio < regras.CHANCE_DE_CANCELAR_DEPOIS_DO_HORARIO + regras.CHANCE_DE_CANCELAR_NAS_ULTIMAS_24_HORAS:
            janela = min(timedelta(hours=24), inicio_reserva - pedido)
            momento = inicio_reserva - janela * rng.random()
        else:
            limite = max(pedido, inicio_reserva - timedelta(hours=24))
            momento = pedido + (limite - pedido) * rng.random()
        return _sem_microssegundos(max(momento, pedido + UM_MINUTO))

    def agendar_desfecho(self, reserva: Reserva) -> None:
        """Sorteia se a reserva será confirmada e se será cancelada, e quando."""
        rng = self.rng
        pedido, inicio_reserva = reserva.criado_em, reserva.data_hora

        confirmacao = None
        if rng.random() < regras.CHANCE_DE_CONFIRMAR:
            horas = rng.lognormvariate(math.log(regras.MEDIANA_HORAS_ATE_CONFIRMAR), 1)
            momento = _sem_microssegundos(pedido + timedelta(hours=horas))
            # Depois do horário da reserva, ou depois da referência, a confirmação não chega a acontecer.
            if momento < inicio_reserva and momento < self.agora:
                confirmacao = max(momento, pedido + UM_MINUTO)

        cancelamento = None
        dias_de_antecedencia = (inicio_reserva.date() - pedido.date()).days
        chance = min(
            regras.CHANCE_MAXIMA_DE_CANCELAR,
            regras.CHANCE_BASE_DE_CANCELAR + regras.CHANCE_EXTRA_POR_DIA_DE_ANTECEDENCIA * dias_de_antecedencia,
        )
        if rng.random() < chance:
            momento = self.momento_do_cancelamento(pedido, inicio_reserva)
            if momento < self.agora:
                cancelamento = momento

        # Cancelada antes de ser confirmada: a confirmação não acontece.
        if confirmacao and cancelamento and cancelamento <= confirmacao:
            confirmacao = None
        if confirmacao:
            reserva.registrar("confirmada", "admin", confirmacao)
        if cancelamento:
            autor = "admin" if rng.random() < regras.CHANCE_DO_RESTAURANTE_CANCELAR else "cliente"
            self.agendar(cancelamento, "cancelamento", (reserva, autor))

    # --- execução ---

    def processar(self) -> list[Reserva]:
        reservas: list[Reserva] = []
        while self.fila:
            momento, _, tipo, dados = heapq.heappop(self.fila)

            if tipo == "cancelamento":
                reserva, autor = dados
                reserva.registrar("cancelada", autor, momento)
                self.ativas_por_horario[reserva.data_hora] -= 1
                self.clientes_com_reserva_no_dia[reserva.data_hora.date()].discard(reserva.cliente)
                continue

            (inicio_reserva,) = dados
            if self.ativas_por_horario[inicio_reserva] >= regras.CAPACIDADE_POR_HORARIO:
                self.recusados += 1
                continue
            cliente = self.escolher_cliente_para(inicio_reserva, momento)
            rng = self.rng
            reserva = Reserva(
                cliente=cliente,
                numero_pessoas=rng.choices(
                    list(regras.PESOS_NUMERO_PESSOAS), weights=list(regras.PESOS_NUMERO_PESSOAS.values())
                )[0],
                data_hora=inicio_reserva,
                observacoes=rng.choice(regras.OBSERVACOES) if rng.random() < regras.CHANCE_DE_OBSERVACAO else None,
                criado_em=momento,
            )
            reserva.registrar("pendente", "cliente", momento)
            reservas.append(reserva)
            self.ativas_por_horario[inicio_reserva] += 1
            self.clientes_com_reserva_no_dia[inicio_reserva.date()].add(cliente)
            self.agendar_desfecho(reserva)
        return reservas

    def escolher_cliente_para(self, inicio_reserva: datetime, pedido: datetime) -> Cliente:
        ocupados = self.clientes_com_reserva_no_dia[inicio_reserva.date()]
        if self.rng.random() >= regras.CHANCE_DE_CLIENTE_NOVO:
            for _ in range(3):  # quem já tem reserva ativa no dia não pode fazer outra
                cliente = self.cliente_que_volta()
                if cliente is not None and cliente not in ocupados:
                    return cliente
        cadastro = _sem_microssegundos(pedido - timedelta(minutes=self.rng.uniform(1, 30)))
        return self.novo_cliente(cadastro)

    def clientes_sem_reserva(self) -> None:
        """Quem se cadastrou e nunca reservou, em qualquer momento do período."""
        quantidade = round(len(self.clientes) * regras.PROPORCAO_SEM_RESERVA)
        primeiro = datetime.combine(self.inicio, time(0), regras.FUSO)
        segundos = int((self.agora - primeiro).total_seconds())
        for _ in range(quantidade):
            self.novo_cliente(primeiro + timedelta(seconds=self.rng.randrange(segundos)))


def gerar(parametros: Parametros) -> DadosGerados:
    """Gera os dados. Os mesmos parâmetros produzem sempre os mesmos dados."""
    simulacao = _Simulacao(parametros)
    simulacao.agendar_pedidos()
    reservas = simulacao.processar()
    simulacao.clientes_sem_reserva()

    # Ids em ordem de criação, como o banco atribuiria se tudo chegasse pela API.
    clientes = sorted(simulacao.clientes, key=lambda c: c.criado_em)
    cpfs: set[str] = set()
    usuarios = []
    for numero, cliente in enumerate(clientes, start=1):
        cliente.id = numero
        usuarios.append(Usuario(numero, criado_em=cliente.criado_em, **gerar_pessoa(simulacao.rng, numero, cpfs)))

    reservas.sort(key=lambda r: r.criado_em)
    for numero, reserva in enumerate(reservas, start=1):
        reserva.id = numero
    eventos = sorted((e for r in reservas for e in r.eventos), key=lambda e: (e.ocorrido_em, e.reserva.id))
    for numero, evento in enumerate(eventos, start=1):
        evento.id = numero

    return DadosGerados(
        parametros=parametros,
        fim_da_referencia=simulacao.agora,
        usuarios=usuarios,
        clientes=clientes,
        reservas=reservas,
        eventos=eventos,
        pedidos_recusados_por_lotacao=simulacao.recusados,
    )
