#!/bin/sh
# Creates the dedicated MySQL database used by the parity test suite
# (`composer test:mysql` / `phpunit.mysql.xml`) and grants the application
# user access to it. Never point the test suite at the development database.
#
# Mounted into /docker-entrypoint-initdb.d, so the MySQL entrypoint runs it
# automatically when the named volume is first initialised. It is idempotent
# and can be re-run at any time for existing volumes:
#
#   docker compose exec -T mysql sh /docker-entrypoint-initdb.d/10-create-test-database.sh
#
mysql --user=root --password="${MYSQL_ROOT_PASSWORD}" <<SQL || exit 1
CREATE DATABASE IF NOT EXISTS veyra_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON veyra_test.* TO '${MYSQL_USER}'@'%';
FLUSH PRIVILEGES;
SQL
