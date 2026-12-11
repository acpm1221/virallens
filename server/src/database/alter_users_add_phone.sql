ALTER TABLE users
  ALTER COLUMN email DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_number
ON users(phone_number)
WHERE phone_number IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_email_or_phone_required'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_email_or_phone_required
      CHECK (email IS NOT NULL OR phone_number IS NOT NULL);
  END IF;
END $$;
