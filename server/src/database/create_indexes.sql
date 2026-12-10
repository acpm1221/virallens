
CREATE INDEX IF NOT EXISTS idx_documents_user_id
ON documents(user_id);

CREATE INDEX IF NOT EXISTS idx_chunks_document_id
ON document_chunks(document_id);

CREATE INDEX IF NOT EXISTS idx_chat_user_document
ON chat_messages(user_id, document_id);

CREATE INDEX IF NOT EXISTS idx_chunks_embedding
ON document_chunks
USING hnsw (embedding vector_cosine_ops);
