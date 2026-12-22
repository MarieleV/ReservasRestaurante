"""Cadastros fictícios: nome, CPF, e-mail e telefone."""

import random
import unicodedata

NOMES = (
    "Ana", "Bruno", "Carla", "Daniel", "Eduarda", "Felipe", "Gabriela", "Heitor", "Isabela", "João",
    "Larissa", "Lucas", "Mariana", "Mateus", "Natália", "Otávio", "Paula", "Rafael", "Sofia", "Thiago",
    "Valentina", "Vinícius", "Yasmin", "Arthur", "Beatriz", "Caio", "Débora", "Enzo", "Fernanda", "Gustavo",
)  # fmt: skip
SOBRENOMES = (
    "Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves", "Pereira", "Lima", "Gomes",
    "Costa", "Ribeiro", "Martins", "Carvalho", "Almeida", "Lopes", "Soares", "Fernandes", "Vieira", "Barbosa",
)  # fmt: skip
DDDS = ("11", "21", "31", "41", "51", "61", "71", "81", "85", "19")

# Domínio reservado para exemplos (RFC 2606): nenhum e-mail gerado chega a uma pessoa real.
DOMINIO = "example.com"


def _digito_verificador(digitos: list[int]) -> int:
    peso_inicial = len(digitos) + 1
    resto = sum(d * (peso_inicial - i) for i, d in enumerate(digitos)) * 10 % 11
    return 0 if resto == 10 else resto


def cpf_valido(cpf: str) -> bool:
    """Mesma regra da API: 11 números, nem todos iguais, com os dois dígitos verificadores corretos."""
    if len(cpf) != 11 or not cpf.isdigit() or len(set(cpf)) == 1:
        return False
    digitos = [int(c) for c in cpf]
    return digitos[9] == _digito_verificador(digitos[:9]) and digitos[10] == _digito_verificador(digitos[:10])


def gerar_cpf(rng: random.Random) -> str:
    while True:
        digitos = [rng.randrange(10) for _ in range(9)]
        if len(set(digitos)) > 1:
            break
    digitos.append(_digito_verificador(digitos))
    digitos.append(_digito_verificador(digitos))
    return "".join(map(str, digitos))


def _sem_acento(texto: str) -> str:
    return unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()


def gerar_pessoa(rng: random.Random, numero: int, cpfs_usados: set[str]) -> dict[str, str]:
    """Uma pessoa fictícia. `numero` torna o e-mail único."""
    nome, sobrenome = rng.choice(NOMES), rng.choice(SOBRENOMES)
    cpf = gerar_cpf(rng)
    while cpf in cpfs_usados:
        cpf = gerar_cpf(rng)
    cpfs_usados.add(cpf)
    return {
        "nome": f"{nome} {sobrenome}",
        "cpf": cpf,
        "email": f"{_sem_acento(nome)}.{_sem_acento(sobrenome)}.{numero}@{DOMINIO}".lower(),
        "telefone": f"{rng.choice(DDDS)}9{rng.randrange(10**8):08d}",
    }
