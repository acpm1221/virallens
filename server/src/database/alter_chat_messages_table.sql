ALTER TABLE chat_messages
  ALTER COLUMN document_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS conversation_id UUID,
  ADD COLUMN IF NOT EXISTS citations JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Backfill conversation_id for any pre-existing rows before setting NOT NULL
UPDATE chat_messages
SET conversation_id = COALESCE(conversation_id, id)
WHERE conversation_id IS NULL;

ALTER TABLE chat_messages
  ALTER COLUMN conversation_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_chat_user_conversation_created
ON chat_messages(user_id, conversation_id, created_at);
