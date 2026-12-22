# Dados sintéticos

> **Todos os dados gerados aqui são fictícios.** Nomes, CPFs, e-mails, telefones e reservas são inventados por um programa. Os e-mails usam o domínio `example.com`, reservado para exemplos, e nenhum deles chega a uma pessoa real.

O seed da API cria quatro contas para testar as telas, mas não tem volume nem variação para análise. Este gerador simula dois anos de funcionamento do restaurante, para alimentar a camada analítica descrita em [docs/dados](../docs/dados/README.md).

## Como rodar

Precisa do Python 3.12 ou mais recente e do banco no ar (`docker compose up -d --wait` na raiz do repositório), com as migrations aplicadas (`npm run db:migrate` em `back-end`).

```powershell
cd dados
python -m venv .venv
.venv\Scripts\activate          # no Linux ou macOS: source .venv/bin/activate
pip install -e ".[dev]"

python -m gerador --limpar      # apaga os dados do banco local e carrega os gerados
```

Depois, rode `npm run db:seed` em `back-end` para recriar as contas de teste, como `admin@nobre.com`. Todas as contas geradas usam a senha `senha-ficticia`.

| Opção          | Padrão                                             | O que faz                                      |
| -------------- | -------------------------------------------------- | ---------------------------------------------- |
| `--semente`    | 42                                                 | Mesma semente e mesma referência, mesmos dados |
| `--referencia` | Hoje                                               | Último dia tratado como passado                |
| `--meses`      | 24                                                 | Meses de histórico                             |
| `--banco`      | `DATABASE_URL`, ou o banco do `docker-compose.yml` | Onde gravar                                    |
| `--limpar`     | Desligado                                          | Apaga todos os dados antes de carregar         |
| `--sem-carga`  | Desligado                                          | Só gera e mostra o resumo                      |

Com os valores padrão, são cerca de 22 mil clientes, 52 mil reservas e 100 mil eventos de status. A geração leva 2 segundos e a carga, 10.

## O que é simulado

| Comportamento | Como                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Procura       | Varia por horário (pico às 20:00), dia da semana (sexta é o dia mais forte), mês (dezembro cheio, janeiro e julho fracos) e cresce 35% ao longo do período                  |
| Lotação       | Horários disputados lotam, e os pedidos excedentes são recusados, como na API                                                                                               |
| Antecedência  | 20% reservam no próprio dia; os demais, em média uma semana antes, até 60 dias                                                                                              |
| Confirmação   | O restaurante confirma 96% dos pedidos, com mediana de 2 horas. Pedidos feitos em cima da hora às vezes ficam sem confirmação                                               |
| Cancelamento  | Cerca de 10%, mais comum em reservas feitas com muita antecedência; a maioria nas últimas 24 horas e alguns depois do horário                                               |
| Clientes      | 40% dos pedidos vêm de clientes novos, que se cadastram na hora. Entre os que voltam, poucos clientes fiéis concentram muitas visitas. Alguns se cadastram e nunca reservam |

Os parâmetros ficam em [regras.py](src/gerador/regras.py).

## Garantias

**As regras da API valem em todos os momentos, não só no fim.** Os pedidos e cancelamentos dos dois anos entram em uma única fila, em ordem de tempo. Um horário nunca passa de 15 reservas ativas, e um cliente nunca tem duas ativas no mesmo dia, nem por um instante. Um cancelamento libera a vaga para quem pedir depois.

**O histórico é coerente.** Cada reserva tem os eventos de status que a API teria gravado, nas transições permitidas e em ordem de tempo. Nada acontece depois da data de referência.

**Os ids seguem a ordem de criação**, como o banco atribuiria se tudo tivesse chegado pela API. Isso importa para a ingestão incremental.

**A carga é tudo ou nada.** Os dados entram com `COPY`, em uma transação: se algo falhar, o banco fica como estava. A carga recusa um banco que não seja local e, sem `--limpar`, um banco que já tenha usuários.

## Testes

```powershell
ruff check .
ruff format --check .
pytest
```

Os testes conferem:

- as regras de reserva em todos os momentos, reproduzindo os acontecimentos em ordem;
- que as regras do gerador são as mesmas do código da API, lidas de `reservaRegras.ts`;
- que a mesma semente gera os mesmos dados;
- que cada métrica da D01 tem casos para medir;
- a carga num banco temporário, com as migrations do back-end.
