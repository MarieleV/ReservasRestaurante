"""A ingestão é incremental, não duplica, não perde linhas atrasadas, não leva dados pessoais
e apaga do lago quem excluiu a conta."""

import hashlib
from datetime import date, timedelta
from pathlib import Path

import psycopg
import pyarrow.parquet as pq
import pytest
from banco import apagar, aplicar_migrations, recriar

from gerador.carga import carregar
from gerador.simulacao import Parametros, gerar
from ingestao import lago as modulo_lago
from ingestao.__main__ import main
from ingestao.execucao import ingerir, periodo_local
from ingestao.lago import Lago
from ingestao.tabelas import TABELAS, Pseudonimo

MODELO = "nobre_ingestao_modelo"
BANCO = "nobre_ingestao_teste"
CHAVE = "chave-de-teste-com-mais-de-32-caracteres"


@pytest.fixture(scope="module")
def modelo():
    """Um banco com alguns meses de dados sintéticos, copiado para cada teste."""
    url = recriar(MODELO)
    aplicar_migrations(url)
    # Antes de hoje: as datas de alteração geradas ficam todas no passado, como num banco de verdade.
    carregar(gerar(Parametros(referencia=date.today() - timedelta(days=2), meses=2)), url, limpar=False)
    yield
    apagar(BANCO)
    apagar(MODELO)


@pytest.fixture
def banco(modelo):
    return recriar(BANCO, modelo=MODELO)


@pytest.fixture
def lago(tmp_path) -> Lago:
    return Lago(tmp_path / "lago")


@pytest.fixture
def pseudonimo() -> Pseudonimo:
    return Pseudonimo(CHAVE)


def no_lago(lago: Lago, tabela: str) -> list[dict]:
    dados = lago.ler(tabela)
    return dados.to_pylist() if dados is not None else []


def no_banco(url: str, consulta: str) -> list[tuple]:
    with psycopg.connect(url) as conexao:
        return conexao.execute(consulta).fetchall()


def alterar(url: str, comando: str) -> None:
    with psycopg.connect(url, autocommit=True) as conexao:
        conexao.execute(comando)


def versoes(linhas: list[dict], *chave: str) -> list[tuple]:
    return [tuple(linha[c] for c in chave) for linha in linhas]


class TestIncremental:
    def test_primeira_execucao_copia_tudo(self, banco, lago, pseudonimo):
        resultado = ingerir(banco, lago, pseudonimo)

        for tabela in ("clientes", "reservas", "reservas_eventos"):
            total = no_banco(banco, f"SELECT count(*) FROM {tabela}")[0][0]
            assert total > 0
            assert len(no_lago(lago, tabela)) == total, tabela
            assert resultado.tabelas[tabela] == {"lidas": total, "gravadas": total}

    def test_repetir_nao_grava_nada(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        arquivos = sorted(lago.bruto.rglob("*.parquet"))

        # Várias vezes: cada execução precisa passar adiante o que já foi gravado dentro da janela.
        for _ in range(3):
            resultado = ingerir(banco, lago, pseudonimo)
            assert all(numeros["gravadas"] == 0 for numeros in resultado.tabelas.values())
        assert sorted(lago.bruto.rglob("*.parquet")) == arquivos

    def test_depois_da_primeira_vez_rele_so_a_janela(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        resultado = ingerir(banco, lago, pseudonimo)

        # A janela conta a partir da marca d'água (a maior data já lida), não da hora atual.
        for tabela in TABELAS:
            (na_janela,) = no_banco(
                banco,
                f"""SELECT count(*) FROM {tabela.nome}
                    WHERE {tabela.marca} > (SELECT max({tabela.marca}) FROM {tabela.nome}) - interval '15 minutes'""",
            )[0]
            total = no_banco(banco, f"SELECT count(*) FROM {tabela.nome}")[0][0]
            assert resultado.tabelas[tabela.nome] == {"lidas": na_janela, "gravadas": 0}
            assert na_janela < total / 100, tabela.nome

    def test_captura_alteracoes(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        (reserva,) = no_banco(banco, "SELECT id FROM reservas WHERE status = 'confirmada' ORDER BY id LIMIT 1")[0]
        alterar(
            banco,
            f"""UPDATE reservas SET status = 'cancelada' WHERE id = {reserva};
                INSERT INTO reservas_eventos (reserva_id, status_anterior, status_novo, autor)
                VALUES ({reserva}, 'confirmada', 'cancelada', 'cliente');""",
        )

        resultado = ingerir(banco, lago, pseudonimo)

        assert resultado.tabelas["reservas"]["gravadas"] == 1
        assert resultado.tabelas["reservas_eventos"]["gravadas"] == 1
        historico = [linha["status"] for linha in no_lago(lago, "reservas") if linha["id"] == reserva]
        assert historico == ["confirmada", "cancelada"]

    def test_a_versao_mais_recente_de_cada_reserva_e_a_do_banco(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        alterar(banco, "UPDATE reservas SET numero_pessoas = numero_pessoas + 1 WHERE id % 7 = 0")
        ingerir(banco, lago, pseudonimo)
        ingerir(banco, lago, pseudonimo)

        linhas = no_lago(lago, "reservas")
        assert len(set(versoes(linhas, "id", "atualizado_em"))) == len(linhas), "versão gravada duas vezes"
        ultima = {}
        for linha in sorted(linhas, key=lambda linha: linha["atualizado_em"]):
            ultima[linha["id"]] = (linha["numero_pessoas"], linha["status"], linha["atualizado_em"])
        banco_atual = {
            i: (n, s, a)
            for i, n, s, a in no_banco(banco, "SELECT id, numero_pessoas, status, atualizado_em FROM reservas")
        }
        assert ultima == banco_atual


class TestLinhaAtrasada:
    """Uma transação começa, grava, e só confirma depois que a ingestão já passou daquela hora."""

    def executar(self, banco, lago, pseudonimo, janela):
        ingerir(banco, lago, pseudonimo, janela)
        reservas = [r for (r,) in no_banco(banco, "SELECT id FROM reservas ORDER BY id LIMIT 2")]
        lenta = psycopg.connect(banco)
        try:
            # now() desta transação é anterior a tudo o que acontece abaixo.
            lenta.execute(f"UPDATE reservas SET numero_pessoas = numero_pessoas + 1 WHERE id = {reservas[0]}")
            alterar(banco, f"UPDATE reservas SET numero_pessoas = numero_pessoas + 1 WHERE id = {reservas[1]}")
            ingerir(banco, lago, pseudonimo, janela)  # a marca passa da hora da transação lenta
            lenta.commit()
        finally:
            lenta.close()
        ingerir(banco, lago, pseudonimo, janela)
        return [linha for linha in no_lago(lago, "reservas") if linha["id"] == reservas[0]]

    def test_a_janela_recupera_a_linha(self, banco, lago, pseudonimo):
        assert len(self.executar(banco, lago, pseudonimo, timedelta(minutes=15))) == 2

    def test_sem_janela_a_linha_se_perderia(self, banco, lago, pseudonimo):
        # Mostra que a janela é necessária: é o mesmo cenário, sem ela.
        assert len(self.executar(banco, lago, pseudonimo, timedelta(0))) == 1


class TestFalhas:
    def test_falha_ao_gravar_nao_deixa_arquivo_nem_avanca_a_marca(self, banco, lago, pseudonimo, monkeypatch):
        original = pq.write_table

        def quebra_nas_reservas(tabela, destino, *args, **kwargs):
            if "numero_pessoas" in tabela.column_names:
                Path(destino).write_bytes(b"arquivo pela metade")
                raise OSError("disco cheio")
            return original(tabela, destino, *args, **kwargs)

        monkeypatch.setattr(modulo_lago.pq, "write_table", quebra_nas_reservas)
        with pytest.raises(OSError, match="disco cheio"):
            ingerir(banco, lago, pseudonimo)

        assert not list(lago.raiz.rglob("*.tmp"))
        assert lago.arquivos("reservas") == []
        estado = lago.estado()
        assert "clientes" in estado
        assert "reservas" not in estado
        assert lago.execucoes()[-1]["status"] == "falha"
        assert "disco cheio" in lago.execucoes()[-1]["erro"]

        monkeypatch.undo()
        resultado = ingerir(banco, lago, pseudonimo)
        assert resultado.tabelas["clientes"]["gravadas"] == 0
        total = no_banco(banco, "SELECT count(*) FROM reservas")[0][0]
        assert len(no_lago(lago, "reservas")) == total

    def test_falha_na_leitura_nao_muda_nada(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        estado, arquivos = lago.estado(), sorted(lago.bruto.rglob("*.parquet"))

        with pytest.raises(psycopg.OperationalError):
            ingerir(banco.replace(BANCO, "banco_que_nao_existe"), lago, pseudonimo)

        assert lago.estado() == estado
        assert sorted(lago.bruto.rglob("*.parquet")) == arquivos


class TestDadosPessoais:
    def test_nenhuma_coluna_pessoal(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)

        for tabela in TABELAS:
            for arquivo in lago.arquivos(tabela.nome):
                colunas = set(pq.read_schema(arquivo).names)
                assert colunas == set(tabela.esquema.names)
                assert not colunas & {"nome", "cpf", "email", "telefone", "observacoes", "cliente_id", "usuario_id"}

    def test_nenhum_valor_pessoal(self, banco, lago, pseudonimo):
        alterar(banco, "UPDATE reservas SET observacoes = 'alergia a camarão' WHERE id % 5 = 0")
        ingerir(banco, lago, pseudonimo)

        pessoais = set()
        for linha in no_banco(banco, "SELECT nome, cpf, email, telefone FROM usuarios"):
            pessoais.update(valor for valor in linha if valor)
        pessoais.add("alergia a camarão")
        valores, controle = set(), ""
        for arquivo in lago.raiz.rglob("*"):
            if arquivo.suffix == ".parquet":
                for coluna in pq.read_table(arquivo).columns:
                    valores.update(str(valor) for valor in coluna.to_pylist())
            elif arquivo.is_file():
                controle += arquivo.read_text("utf-8")
        assert len(valores) > 1000
        # No Parquet cada célula é um valor inteiro; nos arquivos de controle, procura em qualquer parte do texto.
        assert not valores & pessoais
        assert not [valor for valor in pessoais if valor in controle]

    def test_pseudonimo_estavel_e_ligado_entre_tabelas(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        alterar(banco, "UPDATE reservas SET numero_pessoas = numero_pessoas + 1 WHERE id % 3 = 0")
        ingerir(banco, lago, pseudonimo)

        clientes = {linha["cliente_chave"] for linha in no_lago(lago, "clientes")}
        assert len(clientes) == no_banco(banco, "SELECT count(*) FROM clientes")[0][0]
        assert {linha["cliente_chave"] for linha in no_lago(lago, "reservas")} <= clientes
        assert {linha["cliente_chave"] for linha in no_lago(lago, "reservas_eventos")} <= clientes

    def test_pseudonimo_depende_da_chave_secreta(self):
        # Um hash sem chave seria fácil de reverter: os ids são 1, 2, 3...
        assert Pseudonimo(CHAVE)(1) != hashlib.sha256(b"1").hexdigest()
        assert Pseudonimo(CHAVE)(1) != Pseudonimo(CHAVE + "outra")(1)
        assert Pseudonimo(CHAVE)(1) == Pseudonimo(CHAVE)(1)

    def test_recusa_chave_curta(self):
        with pytest.raises(ValueError, match="32"):
            Pseudonimo("curta")


class TestExclusaoDeConta:
    def test_apaga_do_lago_quem_excluiu_a_conta(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        cliente, usuario = no_banco(
            banco,
            """SELECT c.id, c.usuario_id FROM clientes c JOIN reservas r ON r.cliente_id = c.id
               GROUP BY c.id ORDER BY count(*) DESC LIMIT 1""",
        )[0]
        chave = pseudonimo(cliente)
        reservas_dele = sum(1 for linha in no_lago(lago, "reservas") if linha["cliente_chave"] == chave)
        assert reservas_dele > 1

        alterar(banco, f"DELETE FROM usuarios WHERE id = {usuario}")
        resultado = ingerir(banco, lago, pseudonimo)

        assert resultado.exclusoes == 1
        for tabela in ("clientes", "reservas", "reservas_eventos"):
            assert chave not in {linha["cliente_chave"] for linha in no_lago(lago, tabela)}, tabela
        assert [linha["cliente_chave"] for linha in no_lago(lago, "exclusoes")] == [chave]
        assert not list(lago.raiz.rglob("*.tmp"))

        # A exclusão é registrada uma vez só.
        assert ingerir(banco, lago, pseudonimo).exclusoes == 0
        assert len(no_lago(lago, "exclusoes")) == 1

    def test_o_resto_do_lago_fica_intacto(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        antes = len(no_lago(lago, "reservas"))
        (usuario, cliente), *_ = no_banco(banco, "SELECT usuario_id, id FROM clientes ORDER BY id LIMIT 1")
        reservas_dele = no_banco(banco, f"SELECT count(*) FROM reservas WHERE cliente_id = {cliente}")[0][0]

        alterar(banco, f"DELETE FROM usuarios WHERE id = {usuario}")
        resultado = ingerir(banco, lago, pseudonimo)

        assert len(no_lago(lago, "reservas")) == antes - reservas_dele
        assert resultado.linhas_apagadas >= 1 + reservas_dele


class TestRegistro:
    def test_registra_cada_execucao(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        ingerir(banco, lago, pseudonimo)

        primeira, segunda = lago.execucoes()
        assert primeira["status"] == segunda["status"] == "ok"
        assert primeira["execucao"] != segunda["execucao"]
        assert primeira["tabelas"]["reservas"]["gravadas"] > 0
        assert segunda["tabelas"]["reservas"]["gravadas"] == 0
        assert primeira["duracao_s"] > 0

    def test_registra_quantas_linhas_a_origem_tinha(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        alterar(banco, "DELETE FROM usuarios WHERE id = (SELECT usuario_id FROM clientes ORDER BY id LIMIT 1)")
        ingerir(banco, lago, pseudonimo)

        for tabela in ("clientes", "reservas", "reservas_eventos"):
            (total,) = no_banco(banco, f"SELECT count(*) FROM {tabela}")[0]
            assert lago.execucoes()[-1]["na_origem"][tabela] == total, tabela

    def test_arquivos_particionados_pela_data_da_ingestao(self, banco, lago, pseudonimo):
        resultado = ingerir(banco, lago, pseudonimo)

        (arquivo,) = lago.arquivos("reservas")
        assert arquivo.parent.name.startswith("data_ingestao=")
        assert arquivo.name == f"{resultado.execucao}.parquet"


class TestReprocessamento:
    """Relê um período da origem e grava só o que falta no lago."""

    TUDO = (date.today() - timedelta(days=400), date.today())

    def perder_reservas(self, lago: Lago, quantas: int) -> None:
        (arquivo,) = lago.arquivos("reservas")
        pq.write_table(pq.read_table(arquivo).slice(quantas), arquivo)

    def test_recupera_o_que_se_perdeu_sem_duplicar(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        self.perder_reservas(lago, 100)

        resultado = ingerir(banco, lago, pseudonimo, periodo=periodo_local(*self.TUDO))

        assert resultado.tabelas["reservas"]["gravadas"] == 100
        assert resultado.tabelas["reservas_eventos"]["gravadas"] == 0
        linhas = no_lago(lago, "reservas")
        assert len(linhas) == len(set(versoes(linhas, "id", "atualizado_em")))
        assert len(linhas) == no_banco(banco, "SELECT count(*) FROM reservas")[0][0]

    def test_repetir_o_periodo_nao_grava_nada(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        arquivos = sorted(lago.bruto.rglob("*.parquet"))

        for _ in range(2):
            resultado = ingerir(banco, lago, pseudonimo, periodo=periodo_local(*self.TUDO))
            assert all(numeros["gravadas"] == 0 for numeros in resultado.tabelas.values())
        assert sorted(lago.bruto.rglob("*.parquet")) == arquivos

    def test_le_so_o_periodo(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        (dia,) = no_banco(
            banco,
            """SELECT (atualizado_em AT TIME ZONE 'America/Sao_Paulo')::date FROM reservas
               GROUP BY 1 ORDER BY count(*) DESC LIMIT 1""",
        )[0]
        (no_dia,) = no_banco(
            banco,
            f"SELECT count(*) FROM reservas WHERE (atualizado_em AT TIME ZONE 'America/Sao_Paulo')::date = '{dia}'",
        )[0]
        self.perder_reservas(lago, 10**9)  # todas

        resultado = ingerir(banco, lago, pseudonimo, periodo=periodo_local(dia, dia))

        assert resultado.tabelas["reservas"] == {"lidas": no_dia, "gravadas": no_dia}

    def test_nao_mexe_na_marca_dagua(self, banco, lago, pseudonimo):
        ingerir(banco, lago, pseudonimo)
        estado = lago.estado()

        ingerir(banco, lago, pseudonimo, periodo=periodo_local(*self.TUDO))

        assert lago.estado() == estado
        assert lago.execucoes()[-1]["reprocessamento"]["desde"].startswith(self.TUDO[0].isoformat())

    def test_periodo_nos_dias_do_restaurante(self):
        inicio, fim = periodo_local(date(2026, 12, 1), date(2026, 12, 2))
        assert inicio.isoformat() == "2026-12-01T00:00:00-03:00"
        assert fim.isoformat() == "2026-12-03T00:00:00-03:00"
        with pytest.raises(ValueError, match="antes do início"):
            periodo_local(date(2026, 12, 2), date(2026, 12, 1))

    def test_linha_de_comando(self, banco, monkeypatch, tmp_path, capsys):
        monkeypatch.setenv("INGESTAO_CHAVE_PSEUDONIMO", CHAVE)
        assert main(["--banco", banco, "--lago", str(tmp_path)]) == 0
        capsys.readouterr()
        argumentos = ["--banco", banco, "--lago", str(tmp_path), "--reprocessar-desde", self.TUDO[0].isoformat()]
        assert main([*argumentos, "--reprocessar-ate", self.TUDO[1].isoformat()]) == 0
        assert "reservas: " in capsys.readouterr().out
        with pytest.raises(SystemExit):
            main(["--lago", str(tmp_path), "--reprocessar-ate", "2026-12-01"])


class TestLinhaDeComando:
    def test_exige_a_chave_secreta(self, monkeypatch, tmp_path, capsys):
        monkeypatch.delenv("INGESTAO_CHAVE_PSEUDONIMO", raising=False)
        assert main(["--lago", str(tmp_path)]) == 2
        assert "INGESTAO_CHAVE_PSEUDONIMO" in capsys.readouterr().err
        assert not any(tmp_path.iterdir())

    def test_recusa_chave_curta(self, monkeypatch, tmp_path):
        monkeypatch.setenv("INGESTAO_CHAVE_PSEUDONIMO", "curta")
        assert main(["--lago", str(tmp_path)]) == 2

    def test_executa(self, banco, monkeypatch, tmp_path, capsys):
        monkeypatch.setenv("INGESTAO_CHAVE_PSEUDONIMO", CHAVE)
        assert main(["--banco", banco, "--lago", str(tmp_path)]) == 0
        assert "reservas:" in capsys.readouterr().out
