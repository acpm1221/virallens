ALTER TABLE chat_messages
  ADD COLUMN IF NOT EXISTS document_ids UUID[] NOT NULL DEFAULT '{}'::uuid[];

UPDATE chat_messages
SET document_ids = ARRAY[document_id]
WHERE document_id IS NOT NULL
  AND COALESCE(cardinality(document_ids), 0) = 0;
