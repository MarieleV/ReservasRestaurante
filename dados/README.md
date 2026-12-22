# Dados

Duas partes, em Python:

- **[Gerador](#dados-sintéticos):** dois anos de reservas fictícias no banco local.
- **[Ingestão](#ingestão-incremental):** copia o que mudou no banco para arquivos Parquet, sem dados pessoais.

## Dados sintéticos

> **Todos os dados gerados aqui são fictícios.** Nomes, CPFs, e-mails, telefones e reservas são inventados por um programa. Os e-mails usam o domínio `example.com`, reservado para exemplos, e nenhum deles chega a uma pessoa real.

O seed da API cria quatro contas para testar as telas, mas não tem volume nem variação para análise. Este gerador simula dois anos de funcionamento do restaurante, para alimentar a camada analítica descrita em [docs/dados](../docs/dados/README.md).

### Como rodar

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

### O que é simulado

| Comportamento | Como                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Procura       | Varia por horário (pico às 20:00), dia da semana (sexta é o dia mais forte), mês (dezembro cheio, janeiro e julho fracos) e cresce 35% ao longo do período                  |
| Lotação       | Horários disputados lotam, e os pedidos excedentes são recusados, como na API                                                                                               |
| Antecedência  | 20% reservam no próprio dia; os demais, em média uma semana antes, até 60 dias                                                                                              |
| Confirmação   | O restaurante confirma 96% dos pedidos, com mediana de 2 horas. Pedidos feitos em cima da hora às vezes ficam sem confirmação                                               |
| Cancelamento  | Cerca de 10%, mais comum em reservas feitas com muita antecedência; a maioria nas últimas 24 horas e alguns depois do horário                                               |
| Clientes      | 40% dos pedidos vêm de clientes novos, que se cadastram na hora. Entre os que voltam, poucos clientes fiéis concentram muitas visitas. Alguns se cadastram e nunca reservam |

Os parâmetros ficam em [regras.py](src/gerador/regras.py).

### Garantias

**As regras da API valem em todos os momentos, não só no fim.** Os pedidos e cancelamentos dos dois anos entram em uma única fila, em ordem de tempo. Um horário nunca passa de 15 reservas ativas, e um cliente nunca tem duas ativas no mesmo dia, nem por um instante. Um cancelamento libera a vaga para quem pedir depois.

**O histórico é coerente.** Cada reserva tem os eventos de status que a API teria gravado, nas transições permitidas e em ordem de tempo. Nada acontece depois da data de referência.

**Os ids seguem a ordem de criação**, como o banco atribuiria se tudo tivesse chegado pela API. Isso importa para a ingestão incremental.

**A carga é tudo ou nada.** Os dados entram com `COPY`, em uma transação: se algo falhar, o banco fica como estava. A carga recusa um banco que não seja local e, sem `--limpar`, um banco que já tenha usuários.

## Ingestão incremental

A ingestão lê o banco da API e grava os dados em Parquet, a camada bruta de onde sai o modelo dimensional. Na primeira vez copia tudo; depois, só o que mudou.

### Como rodar

A ingestão troca o id de cada cliente por um pseudônimo, calculado com uma chave secreta. Gere a chave uma vez, guarde-a fora do repositório e use sempre a mesma: com outra chave, o mesmo cliente ganha outro pseudônimo, e o lago precisa ser refeito do zero.

```powershell
python -c "import secrets; print(secrets.token_hex(32))"   # gera uma chave
$env:INGESTAO_CHAVE_PSEUDONIMO = "<a chave gerada>"
ingerir                                                    # ou: python -m ingestao
```

| Opção              | Padrão                                               | O que faz                              |
| ------------------ | ---------------------------------------------------- | -------------------------------------- |
| `--banco`          | `INGESTAO_BANCO`, ou o banco do `docker-compose.yml` | De onde ler. A leitura não altera nada |
| `--lago`           | `dados/lago`, fora do Git                            | Onde gravar                            |
| `--janela-minutos` | 15                                                   | Quanto reler antes da marca d'água     |

Com os dados sintéticos padrão, a primeira execução copia 177 mil linhas em 3 segundos e ocupa 9 MB. As seguintes, sem mudanças, levam menos de meio segundo.

### O que é copiado

| Tabela             | Colunas                                                                                       | Muda por        |
| ------------------ | --------------------------------------------------------------------------------------------- | --------------- |
| `clientes`         | `cliente_chave`, `criado_em`, `atualizado_em`                                                 | `atualizado_em` |
| `reservas`         | `id`, `cliente_chave`, `numero_pessoas`, `data_hora`, `status`, `criado_em`, `atualizado_em`  | `atualizado_em` |
| `reservas_eventos` | `id`, `reserva_id`, `cliente_chave`, `status_anterior`, `status_novo`, `autor`, `ocorrido_em` | `ocorrido_em`   |

Nome, CPF, e-mail, telefone e observações nunca são lidos. As observações são texto livre e podem conter dados pessoais, como "aniversário da Maria". O pseudônimo é um HMAC-SHA256 do id: um hash comum seria fácil de reverter, porque os ids são 1, 2, 3...

Cada mudança de uma reserva vira uma nova linha, com o novo `atualizado_em`. A versão atual de cada reserva é a de `atualizado_em` mais recente.

```text
lago/
├── bruto/
│   ├── clientes/data_ingestao=2026-12-22/<execução>.parquet
│   ├── reservas/...
│   ├── reservas_eventos/...
│   └── exclusoes/...           # pseudônimos de quem excluiu a conta
└── _controle/
    ├── estado.json             # marca d'água de cada tabela
    └── execucoes.jsonl         # uma linha por execução: linhas lidas e gravadas, duração, erro
```

### Garantias

**Repetir não duplica.** Cada tabela guarda a maior data já lida, a marca d'água. A próxima execução lê a partir dela, e o estado lembra as versões já gravadas perto da marca para não gravá-las de novo.

**Linhas atrasadas não se perdem.** O PostgreSQL registra `now()` com a hora em que a transação começou. Uma transação lenta pode confirmar, depois de uma ingestão, uma linha com hora anterior à marca. Por isso a leitura começa 15 minutos antes da marca.

**Uma falha não deixa nada pela metade.** Cada arquivo é gravado com outro nome e renomeado no fim. A marca de uma tabela só avança depois que o arquivo dela está gravado. Todas as tabelas são lidas na mesma transação, então um evento nunca chega sem a sua reserva.

**Quem exclui a conta sai do lago.** Uma conta excluída some do banco com as reservas e os eventos, e nenhuma busca por data percebe isso. A cada execução, a ingestão compara os clientes do banco com os do lago, registra os ausentes em `exclusoes` e reescreve os arquivos sem as linhas deles, como pede a LGPD.

## Testes

```powershell
ruff check .
ruff format --check .
pytest
```

Os testes do gerador conferem:

- as regras de reserva em todos os momentos, reproduzindo os acontecimentos em ordem;
- que as regras do gerador são as mesmas do código da API, lidas de `reservaRegras.ts`;
- que a mesma semente gera os mesmos dados;
- que cada métrica da D01 tem casos para medir;
- a carga num banco temporário, com as migrations do back-end.

Os da ingestão, em bancos temporários com dados gerados:

- que repetir não grava nada, e que a versão mais recente de cada reserva no lago é a do banco;
- uma transação lenta que confirma depois da ingestão: com a janela a linha chega, sem ela se perderia;
- uma falha no meio da gravação: nenhum arquivo pela metade, e a execução seguinte completa sem duplicar;
- que nenhuma coluna e nenhum valor pessoal chega ao lago;
- que a exclusão de uma conta remove as linhas dela de todas as tabelas.
