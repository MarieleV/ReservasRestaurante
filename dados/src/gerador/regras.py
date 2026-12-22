"""Regras do restaurante e parâmetros do comportamento simulado.

As regras repetem as da API, em back-end/src/modules/reservas/reservaRegras.ts.
Os testes conferem os dados gerados contra elas.
"""

from zoneinfo import ZoneInfo

FUSO = ZoneInfo("America/Sao_Paulo")

HORARIOS = (
    "12:00", "12:30", "13:00", "13:30", "14:00", "14:30",
    "19:00", "19:30", "20:00", "20:30", "21:00", "21:30", "22:00",
)  # fmt: skip
CAPACIDADE_POR_HORARIO = 15
MAXIMO_PESSOAS = 20
DIAS_DE_ATENDIMENTO = range(0, 5)  # segunda (0) a sexta (4), como em date.weekday()

# Pedidos de reserva esperados no horário mais procurado, numa quinta-feira comum.
PEDIDOS_NO_PICO = 13.0

# Procura relativa de cada horário: o jantar das 20:00 é o mais disputado.
PROCURA_POR_HORARIO = {
    "12:00": 0.70, "12:30": 1.00, "13:00": 0.90, "13:30": 0.60, "14:00": 0.35, "14:30": 0.20,
    "19:00": 0.50, "19:30": 0.80, "20:00": 1.00, "20:30": 1.00, "21:00": 0.80, "21:30": 0.50, "22:00": 0.25,
}  # fmt: skip

# Segunda é o dia mais fraco e sexta, o mais forte.
PROCURA_POR_DIA_DA_SEMANA = {0: 0.60, 1: 0.75, 2: 0.90, 3: 1.00, 4: 1.35}

# Dezembro (festas) e maio (Dia das Mães) são fortes; janeiro e julho (férias), fracos.
PROCURA_POR_MES = {
    1: 0.80, 2: 0.90, 3: 1.00, 4: 1.00, 5: 1.10, 6: 1.00,
    7: 0.85, 8: 1.00, 9: 1.00, 10: 1.00, 11: 1.05, 12: 1.30,
}  # fmt: skip

# A procura cresce ao longo do período: o restaurante vai ficando conhecido.
CRESCIMENTO_NO_PERIODO = (0.85, 1.15)

# Tamanho dos grupos: casais e mesas de quatro são os mais comuns.
PESOS_NUMERO_PESSOAS = {
    1: 5, 2: 40, 3: 12, 4: 22, 5: 6, 6: 7, 7: 2, 8: 2, 9: 1, 10: 1,
    12: 0.5, 15: 0.3, 20: 0.2,
}  # fmt: skip

CHANCE_DE_OBSERVACAO = 0.10
OBSERVACOES = (
    "Aniversário",
    "Mesa perto da janela",
    "Cadeira para bebê",
    "Mesa no térreo",
    "Prefere a área externa",
    "Comemoração de bodas",
    "Reunião de trabalho",
)

# Antecedência: parte reserva no próprio dia; os demais, em média uma semana antes.
CHANCE_DE_RESERVAR_NO_DIA = 0.20
MEDIA_DIAS_DE_ANTECEDENCIA = 6.0
MAXIMO_DIAS_DE_ANTECEDENCIA = 60

# Confirmação pelo restaurante: mediana de 2 horas depois do pedido.
# Pedidos feitos em cima da hora às vezes ficam sem confirmação.
CHANCE_DE_CONFIRMAR = 0.96
MEDIANA_HORAS_ATE_CONFIRMAR = 2.0

# Cancelamento: mais comum em reservas feitas com muita antecedência.
CHANCE_BASE_DE_CANCELAR = 0.09
CHANCE_EXTRA_POR_DIA_DE_ANTECEDENCIA = 0.003
CHANCE_MAXIMA_DE_CANCELAR = 0.30
CHANCE_DE_CANCELAR_DEPOIS_DO_HORARIO = 0.05
CHANCE_DE_CANCELAR_NAS_ULTIMAS_24_HORAS = 0.35
CHANCE_DO_RESTAURANTE_CANCELAR = 0.15

# Clientes: parte dos pedidos vem de quem nunca reservou e se cadastra na hora.
# Entre os que voltam, poucos clientes fiéis concentram muitas visitas.
CHANCE_DE_CLIENTE_NOVO = 0.40
DISPERSAO_DA_FIDELIDADE = 1.0
# Clientes que se cadastram e nunca reservam, em proporção aos que reservam.
PROPORCAO_SEM_RESERVA = 0.05
