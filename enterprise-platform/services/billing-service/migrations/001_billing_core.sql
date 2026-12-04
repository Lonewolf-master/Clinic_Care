BEGIN;

CREATE TABLE billing_service_tariffs (
  service_code varchar(80) PRIMARY KEY,
  category varchar(20) NOT NULL
    CHECK (category IN ('CONSULTATION', 'LABORATORY', 'PROCEDURE', 'CONSUMABLE')),
  name_en varchar(250) NOT NULL,
  name_fr varchar(250) NOT NULL,
  unit_price_xaf bigint NOT NULL CHECK (unit_price_xaf >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE billing_audit_entries (
  audit_entry_id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  action varchar(40) NOT NULL CHECK (action IN ('TARIFF_CREATED', 'TARIFF_UPDATED')),
  target_id varchar(80) NOT NULL,
  reason varchar(250),
  before_state jsonb,
  after_state jsonb NOT NULL,
  idempotency_key varchar(128) NOT NULL,
  request_hash char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (actor_id, idempotency_key)
);

CREATE INDEX billing_audit_target_created_idx
  ON billing_audit_entries (target_id, created_at DESC);

CREATE FUNCTION billing_reject_financial_history_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Billing financial history is immutable.'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER billing_audit_entries_immutable
  BEFORE UPDATE OR DELETE ON billing_audit_entries
  FOR EACH ROW EXECUTE FUNCTION billing_reject_financial_history_mutation();

CREATE TABLE billing_number_counters (
  number_kind varchar(3) NOT NULL CHECK (number_kind IN ('INV', 'REC')),
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 9999),
  last_number bigint NOT NULL CHECK (last_number > 0),
  PRIMARY KEY (number_kind, year)
);

CREATE TABLE billing_invoices (
  invoice_id uuid PRIMARY KEY,
  invoice_number varchar(20) NOT NULL UNIQUE,
  patient_id uuid NOT NULL,
  encounter_id uuid UNIQUE,
  subtotal_xaf bigint NOT NULL DEFAULT 0 CHECK (subtotal_xaf >= 0),
  discount_xaf bigint NOT NULL DEFAULT 0 CHECK (discount_xaf >= 0),
  net_total_xaf bigint NOT NULL DEFAULT 0 CHECK (net_total_xaf >= 0),
  amount_paid_xaf bigint NOT NULL DEFAULT 0 CHECK (amount_paid_xaf >= 0),
  balance_due_xaf bigint NOT NULL DEFAULT 0 CHECK (balance_due_xaf >= 0),
  status varchar(20) NOT NULL CHECK (status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOIDED')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (discount_xaf <= subtotal_xaf),
  CHECK (net_total_xaf = subtotal_xaf - discount_xaf),
  CHECK (amount_paid_xaf <= net_total_xaf),
  CHECK (balance_due_xaf = net_total_xaf - amount_paid_xaf),
  CHECK (status <> 'PAID' OR balance_due_xaf = 0),
  CHECK (status <> 'UNPAID' OR amount_paid_xaf = 0),
  CHECK (status <> 'PARTIALLY_PAID' OR (amount_paid_xaf > 0 AND balance_due_xaf > 0))
);

CREATE INDEX billing_invoices_patient_created_idx
  ON billing_invoices (patient_id, created_at DESC, invoice_id DESC);
CREATE INDEX billing_invoices_status_created_idx
  ON billing_invoices (status, created_at DESC, invoice_id DESC);

CREATE TABLE billing_invoice_line_items (
  line_item_id uuid PRIMARY KEY,
  invoice_id uuid NOT NULL REFERENCES billing_invoices (invoice_id),
  source_service varchar(80),
  source_entity_id varchar(128),
  source_event_id uuid,
  idempotency_key varchar(128),
  request_hash char(64),
  created_by uuid,
  service_code varchar(80),
  category varchar(20) NOT NULL
    CHECK (category IN ('CONSULTATION', 'LABORATORY', 'PHARMACY', 'PROCEDURE', 'CONSUMABLE')),
  description varchar(250) NOT NULL,
  quantity integer NOT NULL CHECK (quantity >= 1),
  unit_price_xaf bigint NOT NULL CHECK (unit_price_xaf >= 0),
  line_total_xaf bigint NOT NULL CHECK (line_total_xaf >= 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (line_total_xaf = quantity::bigint * unit_price_xaf),
  CHECK ((source_service IS NULL) = (source_entity_id IS NULL)),
  CHECK ((idempotency_key IS NULL) = (created_by IS NULL)),
  CHECK ((idempotency_key IS NULL) = (request_hash IS NULL))
);

CREATE UNIQUE INDEX billing_line_source_entity_uq
  ON billing_invoice_line_items (source_service, source_entity_id)
  WHERE source_service IS NOT NULL;
CREATE UNIQUE INDEX billing_line_request_idempotency_uq
  ON billing_invoice_line_items (created_by, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX billing_line_invoice_created_idx
  ON billing_invoice_line_items (invoice_id, created_at, line_item_id);

CREATE TRIGGER billing_invoice_line_items_immutable
  BEFORE UPDATE OR DELETE ON billing_invoice_line_items
  FOR EACH ROW EXECUTE FUNCTION billing_reject_financial_history_mutation();

CREATE TABLE billing_payments (
  payment_id uuid PRIMARY KEY,
  invoice_id uuid NOT NULL REFERENCES billing_invoices (invoice_id),
  receipt_number varchar(20) NOT NULL UNIQUE,
  amount_xaf bigint NOT NULL CHECK (amount_xaf > 0),
  payment_method varchar(30) NOT NULL
    CHECK (payment_method IN ('CASH_XAF', 'MTN_MOMO', 'ORANGE_MONEY', 'INSURANCE_CORPORATE')),
  external_ref varchar(100),
  collected_by uuid NOT NULL,
  paid_at timestamptz NOT NULL,
  idempotency_key varchar(128) NOT NULL,
  request_hash char(64) NOT NULL,
  CHECK (
    (payment_method IN ('MTN_MOMO', 'ORANGE_MONEY', 'INSURANCE_CORPORATE')
      AND external_ref IS NOT NULL AND length(trim(external_ref)) > 0)
    OR
    (payment_method = 'CASH_XAF' AND external_ref IS NULL)
  )
);

CREATE UNIQUE INDEX billing_payment_request_idempotency_uq
  ON billing_payments (collected_by, idempotency_key);
CREATE INDEX billing_payment_invoice_paid_idx
  ON billing_payments (invoice_id, paid_at, payment_id);
CREATE INDEX billing_payment_collector_paid_idx
  ON billing_payments (collected_by, paid_at);

CREATE TRIGGER billing_payments_immutable
  BEFORE UPDATE OR DELETE ON billing_payments
  FOR EACH ROW EXECUTE FUNCTION billing_reject_financial_history_mutation();

CREATE TABLE billing_event_outbox (
  event_id uuid PRIMARY KEY,
  event_type varchar(100) NOT NULL,
  aggregate_id uuid NOT NULL,
  payload jsonb NOT NULL,
  delivery_status varchar(20) NOT NULL CHECK (delivery_status IN ('PENDING', 'DELIVERED', 'FAILED')),
  created_at timestamptz NOT NULL,
  delivered_at timestamptz
);

CREATE INDEX billing_event_outbox_pending_idx
  ON billing_event_outbox (created_at, event_id)
  WHERE delivery_status = 'PENDING';

COMMIT;
