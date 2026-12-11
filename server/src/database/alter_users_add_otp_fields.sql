DO $$
DECLARE
  had_account_status BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'account_status'
  )
  INTO had_account_status;

  ALTER TABLE users
    ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS account_status VARCHAR(20) NOT NULL DEFAULT 'pending';

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_account_status_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_account_status_check
      CHECK (account_status IN ('pending', 'active', 'suspended'));
  END IF;

  IF NOT had_account_status THEN
    UPDATE users
    SET
      email_verified = (email IS NOT NULL),
      phone_verified = (phone_number IS NOT NULL),
      account_status = 'active';
  END IF;
END $$;
