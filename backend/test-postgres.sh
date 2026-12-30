#!/bin/sh
# Use a private, disposable PostgreSQL cluster. Never connect to a configured app database.
set -eu
cd "$(dirname "$0")"
bin=${PG_BIN:-"$PWD/.venv/pg17/bin"}
if [ ! -x "$bin/initdb" ]; then
  echo 'Set PG_BIN to the directory containing initdb and pg_ctl.' >&2
  exit 1
fi
root=$(mktemp -d /tmp/football-yar-pg.XXXXXXXX)
cleanup() {
  if [ -f "$root/data/postmaster.pid" ]; then
    "$bin/pg_ctl" -D "$root/data" -m fast -w stop || return 1
  fi
  rm -rf "$root"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
export DJANGO_SETTINGS_MODULE=config.settings
export POSTGRES_HOST="$root" POSTGRES_PORT=55432 POSTGRES_DB=football_yar POSTGRES_USER="$(id -un)" POSTGRES_PASSWORD=''
"$bin/initdb" -D "$root/data" --locale=C --encoding=UTF8 --auth-local=peer --auth-host=reject --no-sync
"$bin/pg_ctl" -D "$root/data" -l "$root/server.log" -o "-h '' -k $root -p $POSTGRES_PORT" -w start || {
  cat "$root/server.log" >&2
  exit 1
}
.venv/bin/python - <<'PY'
import os
import psycopg
with psycopg.connect(host=os.environ['POSTGRES_HOST'], port=55432, dbname='postgres',
                     user=os.environ['POSTGRES_USER'], autocommit=True) as db:
    print(db.execute("SELECT version()").fetchone()[0])
    db.execute("CREATE DATABASE football_yar")
import django
django.setup()
from django.db import connection
if connection.vendor != "postgresql":
    raise RuntimeError("Django is not using PostgreSQL")
with connection.cursor() as cursor:
    cursor.execute("SELECT current_database(), current_setting('server_version')")
    print("Django connected:", cursor.fetchone())
PY
.venv/bin/python manage.py migrate --noinput
.venv/bin/python manage.py makemigrations --check --dry-run
.venv/bin/python manage.py test --verbosity 2 --noinput
