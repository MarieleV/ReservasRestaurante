# Airflow para rodar o pipeline de dados localmente. O código de dados/ é montado como volume.
FROM apache/airflow:3.4.1-python3.12

# O dbt fica num ambiente próprio: as dependências dele e as do Airflow não precisam combinar.
# As duas cópias do DuckDB têm a mesma versão, para ler o mesmo arquivo.
RUN python -m venv /opt/airflow/dbt-venv \
    && /opt/airflow/dbt-venv/bin/pip install --no-cache-dir "dbt-duckdb==1.12.0" "dbt-core==1.12.8" "duckdb==2.0.1"

# O que a ingestão e as etapas usam, sem mudar a versão do Airflow.
RUN pip install --no-cache-dir "apache-airflow==3.4.1" "psycopg[binary]>=3.2,<4" "pyarrow>=18" "tzdata" "duckdb==2.0.1"

ENV DBT_EXECUTAVEL=/opt/airflow/dbt-venv/bin/dbt \
    PYTHONPATH=/opt/dados/src
