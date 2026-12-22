"""Os dados gerados respeitam as regras da API e têm a variedade que as métricas precisam."""

import re
from collections import Counter, defaultdict
from dataclasses import astuple
from datetime import date, timedelta
from pathlib import Path

import pytest

from gerador import regras
from gerador.pessoas import DOMINIO, cpf_valido
from gerador.simulacao import DadosGerados, Parametros, gerar

REFERENCIA = date(2026, 12, 22)
TRANSICOES = {None: {"pendente"}, "pendente": {"confirmada", "cancelada"}, "confirmada": {"cancelada"}}


@pytest.fixture(scope="module")
def dados() -> DadosGerados:
    """O conjunto padrão: 24 meses."""
    return gerar(Parametros(referencia=REFERENCIA))


def retrato(dados: DadosGerados) -> list[tuple]:
    """Todas as linhas que iriam para o banco, para comparar dois conjuntos."""
    return (
        [astuple(u) for u in dados.usuarios]
        + [(c.id, c.criado_em) for c in dados.clientes]
        + [
            (r.id, r.cliente_id, r.numero_pessoas, r.data_hora, r.status, r.observacoes, r.criado_em)
            for r in dados.reservas
        ]
        + [(e.id, e.reserva.id, e.status_anterior, e.status_novo, e.autor, e.ocorrido_em) for e in dados.eventos]
    )


def no_restaurante(momento):
    return momento.astimezone(regras.FUSO)


class TestReprodutibilidade:
    def test_mesma_semente_gera_os_mesmos_dados(self):
        parametros = Parametros(referencia=REFERENCIA, meses=3, semente=7)
        assert retrato(gerar(parametros)) == retrato(gerar(parametros))

    def test_outra_semente_gera_outros_dados(self):
        assert retrato(gerar(Parametros(referencia=REFERENCIA, meses=3, semente=7))) != retrato(
            gerar(Parametros(referencia=REFERENCIA, meses=3, semente=8))
        )


class TestRegrasDaApi:
    def test_somente_dias_e_horarios_de_atendimento(self, dados):
        for reserva in dados.reservas:
            inicio = no_restaurante(reserva.data_hora)
            assert inicio.weekday() in regras.DIAS_DE_ATENDIMENTO
            assert inicio.strftime("%H:%M") in regras.HORARIOS
            assert inicio.second == inicio.microsecond == 0

    def test_numero_de_pessoas_de_1_a_20(self, dados):
        assert {r.numero_pessoas for r in dados.reservas} <= set(range(1, regras.MAXIMO_PESSOAS + 1))

    def test_capacidade_e_uma_reserva_por_dia_valem_em_todos_os_momentos(self, dados):
        """Reproduz criações e cancelamentos em ordem de tempo, como a API os teria recebido."""
        acontecimentos = []
        for reserva in dados.reservas:
            acontecimentos.append((reserva.criado_em, 1, reserva))
            cancelamento = next((e for e in reserva.eventos if e.status_novo == "cancelada"), None)
            if cancelamento:
                acontecimentos.append((cancelamento.ocorrido_em, 0, reserva))  # 0: cancelamentos primeiro

        ativas: Counter = Counter()
        clientes_no_dia: defaultdict = defaultdict(set)
        for _, criacao, reserva in sorted(acontecimentos, key=lambda a: (a[0], a[1])):
            dia = no_restaurante(reserva.data_hora).date()
            if criacao:
                ativas[reserva.data_hora] += 1
                assert ativas[reserva.data_hora] <= regras.CAPACIDADE_POR_HORARIO, reserva
                assert reserva.cliente_id not in clientes_no_dia[dia], reserva
                clientes_no_dia[dia].add(reserva.cliente_id)
            else:
                ativas[reserva.data_hora] -= 1
                clientes_no_dia[dia].discard(reserva.cliente_id)

    def test_pedido_vem_depois_do_cadastro_e_antes_do_horario(self, dados):
        cadastro = {c.id: c.criado_em for c in dados.clientes}
        for reserva in dados.reservas:
            assert cadastro[reserva.cliente_id] < reserva.criado_em < reserva.data_hora

    def test_nada_acontece_depois_da_referencia(self, dados):
        assert max(e.ocorrido_em for e in dados.eventos) < dados.fim_da_referencia
        assert max(c.criado_em for c in dados.clientes) < dados.fim_da_referencia


class TestHistorico:
    def test_toda_reserva_comeca_pendente_pelo_cliente(self, dados):
        for reserva in dados.reservas:
            primeiro = reserva.eventos[0]
            assert (primeiro.status_anterior, primeiro.status_novo, primeiro.autor) == (None, "pendente", "cliente")
            assert primeiro.ocorrido_em == reserva.criado_em

    def test_transicoes_validas_em_ordem_de_tempo(self, dados):
        for reserva in dados.reservas:
            for anterior, evento in zip([None, *reserva.eventos], reserva.eventos, strict=False):
                assert evento.status_novo in TRANSICOES[evento.status_anterior]
                if anterior:
                    assert evento.status_anterior == anterior.status_novo
                    assert evento.ocorrido_em > anterior.ocorrido_em

    def test_confirmacao_pelo_restaurante_e_antes_do_horario(self, dados):
        for evento in dados.eventos:
            if evento.status_novo == "confirmada":
                assert evento.autor == "admin"
                assert evento.ocorrido_em < evento.reserva.data_hora

    def test_ids_seguem_a_ordem_de_criacao(self, dados):
        assert [r.id for r in dados.reservas] == list(range(1, len(dados.reservas) + 1))
        assert [r.criado_em for r in dados.reservas] == sorted(r.criado_em for r in dados.reservas)
        assert [e.ocorrido_em for e in dados.eventos] == sorted(e.ocorrido_em for e in dados.eventos)
        assert [c.criado_em for c in dados.clientes] == sorted(c.criado_em for c in dados.clientes)


class TestCadastros:
    def test_cpfs_validos_e_unicos(self, dados):
        cpfs = [u.cpf for u in dados.usuarios]
        assert all(map(cpf_valido, cpfs))
        assert len(set(cpfs)) == len(cpfs)

    def test_emails_unicos_minusculos_em_dominio_de_exemplo(self, dados):
        emails = [u.email for u in dados.usuarios]
        assert len(set(emails)) == len(emails)
        assert all(e == e.lower() and e.endswith(f"@{DOMINIO}") and e.isascii() for e in emails)

    def test_telefones_com_ddd(self, dados):
        assert all(u.telefone.isdigit() and len(u.telefone) in (10, 11) for u in dados.usuarios)

    def test_usuario_e_cliente_tem_o_mesmo_id_e_cadastro(self, dados):
        for usuario, cliente in zip(dados.usuarios, dados.clientes, strict=True):
            assert (usuario.id, usuario.criado_em) == (cliente.usuario_id, cliente.criado_em)


class TestVariedade:
    """Cada métrica da D01 precisa de casos para medir."""

    def test_ha_horarios_lotados_e_horarios_vazios(self, dados):
        ativas = Counter(r.data_hora for r in dados.reservas if r.status != "cancelada")
        assert sum(n == regras.CAPACIDADE_POR_HORARIO for n in ativas.values()) > 50
        dias = {no_restaurante(r.data_hora).date() for r in dados.reservas}
        horarios_possiveis = len(dias) * len(regras.HORARIOS)
        assert len(ativas) < horarios_possiveis

    def test_cancelamento_libera_a_vaga_para_outro_cliente(self, dados):
        """Com 15 ativas no máximo, mais de 15 reservas no mesmo horário só existem se vagas foram liberadas."""
        por_horario = Counter(r.data_hora for r in dados.reservas)
        assert any(n > regras.CAPACIDADE_POR_HORARIO for n in por_horario.values())

    def test_cancelamentos_em_todas_as_faixas_de_antecedencia(self, dados):
        faixas = Counter()
        for reserva in dados.reservas:
            if reserva.status == "cancelada":
                horas = (reserva.data_hora - reserva.eventos[-1].ocorrido_em).total_seconds() / 3600
                faixas[
                    "depois" if horas < 0 else "no dia" if horas < 24 else "1 a 3 dias" if horas < 72 else "mais"
                ] += 1
        assert set(faixas) == {"depois", "no dia", "1 a 3 dias", "mais"}
        assert 0.05 < sum(faixas.values()) / len(dados.reservas) < 0.2

    def test_clientes_que_voltam_que_nao_voltam_e_que_nunca_reservaram(self, dados):
        visitas = Counter(r.cliente_id for r in dados.reservas if r.status != "cancelada")
        voltaram = sum(n > 1 for n in visitas.values()) / len(visitas)
        assert 0.25 < voltaram < 0.75
        assert len(dados.clientes) > len({r.cliente_id for r in dados.reservas})

    def test_reservas_no_mesmo_dia_e_com_semanas_de_antecedencia(self, dados):
        dias = Counter(
            (no_restaurante(r.data_hora).date() - no_restaurante(r.criado_em).date()).days for r in dados.reservas
        )
        assert dias[0] > 0
        assert max(dias) >= 30

    def test_reservas_futuras_ja_feitas(self, dados):
        assert any(r.data_hora >= dados.fim_da_referencia for r in dados.reservas)

    def test_sexta_mais_cheia_que_segunda_e_dezembro_mais_que_janeiro(self, dados):
        ativas = [r for r in dados.reservas if r.status != "cancelada" and r.data_hora < dados.fim_da_referencia]
        por_dia = Counter(no_restaurante(r.data_hora).weekday() for r in ativas)
        por_mes = Counter(no_restaurante(r.data_hora).month for r in ativas)
        assert por_dia[4] > por_dia[0]
        assert por_mes[12] > por_mes[1]

    def test_cobre_o_periodo_pedido(self, dados):
        primeiro = min(no_restaurante(r.data_hora).date() for r in dados.reservas)
        assert primeiro - (REFERENCIA - timedelta(days=731)) < timedelta(days=7)


class TestRegrasIguaisAsDaApi:
    """O gerador repete as regras da API. Se uma mudar sem a outra, estes testes falham."""

    CODIGO_DA_API = (
        Path(__file__).resolve().parents[2] / "back-end" / "src" / "modules" / "reservas" / "reservaRegras.ts"
    ).read_text("utf-8")

    def constante(self, nome: str) -> str:
        encontrada = re.search(rf"export const {nome} = ([^;]+);", self.CODIGO_DA_API, re.S)
        assert encontrada, nome
        return encontrada.group(1)

    def test_horarios(self):
        assert tuple(re.findall(r"'(\d\d:\d\d)'", self.constante("HORARIOS"))) == regras.HORARIOS

    def test_capacidade_e_maximo_de_pessoas(self):
        assert int(self.constante("CAPACIDADE_POR_HORARIO")) == regras.CAPACIDADE_POR_HORARIO
        assert int(self.constante("MAXIMO_PESSOAS")) == regras.MAXIMO_PESSOAS

    def test_fuso_e_dias_de_atendimento(self):
        assert self.constante("FUSO_RESTAURANTE").strip("'") == str(regras.FUSO)
        fim_de_semana = re.search(r"const FIM_DE_SEMANA = \[([^\]]+)\]", self.CODIGO_DA_API).group(1)
        assert fim_de_semana == "'Sat', 'Sun'"
        assert list(regras.DIAS_DE_ATENDIMENTO) == [0, 1, 2, 3, 4]
