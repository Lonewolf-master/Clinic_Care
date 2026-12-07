-- Track delivery activation for password-reset challenges and align avatar storage with the API limit.
ALTER TABLE password_reset_tokens
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

-- Existing unconsumed challenges predate delivery activation; preserve their prior usability.
UPDATE password_reset_tokens
SET delivered_at = created_at
WHERE consumed_at IS NULL AND delivered_at IS NULL;

-- Retain only the most recently created active challenge per user before adding the invariant.
WITH ranked AS (
  SELECT token_id,
         row_number() OVER (PARTITION BY user_id ORDER BY created_at DESC, token_id DESC) AS position
  FROM password_reset_tokens
  WHERE consumed_at IS NULL AND delivered_at IS NOT NULL
)
UPDATE password_reset_tokens AS token
SET consumed_at = NOW()
FROM ranked
WHERE ranked.token_id = token.token_id AND ranked.position > 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_password_reset_one_delivered_challenge_per_user
  ON password_reset_tokens (user_id)
  WHERE consumed_at IS NULL AND delivered_at IS NOT NULL;

ALTER TABLE users
  ALTER COLUMN avatar_url TYPE VARCHAR(2048);