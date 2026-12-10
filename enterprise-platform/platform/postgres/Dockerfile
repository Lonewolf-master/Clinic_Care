FROM postgres:16-alpine

RUN apk add --no-cache openssl bash \
  && mkdir -p /etc/postgresql/certs \
  && openssl req -new -x509 -days 3650 -nodes \
    -subj "/CN=postgres" \
    -out /etc/postgresql/certs/server.crt \
    -keyout /etc/postgresql/certs/server.key \
  && chown -R postgres:postgres /etc/postgresql/certs \
  && chmod 600 /etc/postgresql/certs/server.key \
  && chmod 644 /etc/postgresql/certs/server.crt

COPY services/billing-service/migrations/001_billing_core.sql /opt/migrations/billing/001_billing_core.sql
COPY services/reporting-service/migrations/001_reporting_read_model.sql /opt/migrations/reporting/001_reporting_read_model.sql
COPY platform/postgres/init-db.sh /docker-entrypoint-initdb.d/01-init-databases.sh
RUN chmod +x /docker-entrypoint-initdb.d/01-init-databases.sh

USER postgres
CMD ["postgres", "-c", "ssl=on", "-c", "ssl_cert_file=/etc/postgresql/certs/server.crt", "-c", "ssl_key_file=/etc/postgresql/certs/server.key"]
