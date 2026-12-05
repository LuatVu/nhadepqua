#!/bin/bash
# Runs once, on the first start of an empty data directory (postgres image initdb hook).
# Creates the three database users (docs/architecture.md section 3) and limits
# network access to VPS-APP's private IP.
set -euo pipefail

: "${DB_MIGRATOR_USER:?}" "${DB_MIGRATOR_PASSWORD:?}"
: "${DB_APP_USER:?}" "${DB_APP_PASSWORD:?}"
: "${DB_READONLY_USER:?}" "${DB_READONLY_PASSWORD:?}"
: "${APP_PRIVATE_IP:?}"

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v db="$POSTGRES_DB" \
  -v migrator="$DB_MIGRATOR_USER" -v migrator_pw="$DB_MIGRATOR_PASSWORD" \
  -v app="$DB_APP_USER" -v app_pw="$DB_APP_PASSWORD" \
  -v ro="$DB_READONLY_USER" -v ro_pw="$DB_READONLY_PASSWORD" <<'SQL'
-- migrator: owns the database and runs migrations (DDL)
CREATE ROLE :"migrator" LOGIN PASSWORD :'migrator_pw';
ALTER DATABASE :"db" OWNER TO :"migrator";

-- app: used by api/worker, data only (no DDL)
CREATE ROLE :"app" LOGIN PASSWORD :'app_pw';
-- readonly: reports and manual inspection
CREATE ROLE :"ro" LOGIN PASSWORD :'ro_pw';

REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO :"migrator", :"app", :"ro";

-- In PostgreSQL 15+ the public schema belongs to the database owner (migrator).
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO :"app", :"ro";

-- Privileges on objects the migrator creates later
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator" IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"migrator" IN SCHEMA public
  GRANT SELECT ON TABLES TO :"ro";
SQL

# Network access: local socket for the superuser, VPS-APP's private IP for everyone else.
cat > "$PGDATA/pg_hba.conf" <<EOF
# TYPE  DATABASE  USER  ADDRESS              METHOD
local   all       all                        scram-sha-256
host    all       all   127.0.0.1/32         scram-sha-256
host    all       all   ${APP_PRIVATE_IP}/32 scram-sha-256
EOF
echo "pg_hba.conf limited to ${APP_PRIVATE_IP}"
