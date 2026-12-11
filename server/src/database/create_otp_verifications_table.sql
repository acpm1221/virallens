CREATE TABLE IF NOT EXISTS otp_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel VARCHAR(10) NOT NULL CHECK (channel IN ('email', 'mobile')),
  destination VARCHAR(255) NOT NULL,
  purpose VARCHAR(30) NOT NULL CHECK (
    purpose IN ('email_signup', 'mobile_signup', 'email_login', 'mobile_login')
  ),
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TIMESTAMPTZ NULL,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_otp_active_user_purpose
ON otp_verifications(user_id, purpose)
WHERE consumed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_otp_destination_purpose
ON otp_verifications(destination, purpose, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_otp_expires_at
ON otp_verifications(expires_at);

