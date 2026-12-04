CREATE TABLE IF NOT EXISTS patient_auth_db.patient_portal_accounts (
  account_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL UNIQUE,
  clinic_id varchar(20) NOT NULL UNIQUE,
  phone_number varchar(15) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,
  is_verified boolean NOT NULL DEFAULT false,
  is_locked boolean NOT NULL DEFAULT false,
  failed_attempts integer NOT NULL DEFAULT 0,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS patient_auth_db.patient_refresh_tokens (
  token_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES patient_auth_db.patient_portal_accounts(account_id),
  token_hash varchar(255) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS refresh_account_idx ON patient_auth_db.patient_refresh_tokens(account_id);
CREATE TABLE IF NOT EXISTS patient_auth_db.patient_otp_codes (
  otp_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES patient_auth_db.patient_portal_accounts(account_id),
  purpose varchar(20) NOT NULL CHECK (purpose IN ('PHONE_VERIFICATION','PASSWORD_RESET')),
  code_hmac varchar(64) NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
