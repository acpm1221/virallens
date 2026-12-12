# ViralLens – Chat With Your Documents

Built by **Anmol Kumar** ([anmolcricket805@gmail.com](mailto:anmolcricket805@gmail.com))

ViralLens is a full-stack Retrieval-Augmented Generation (RAG) document chatbot built with **Next.js (App Router)**, **Express.js**, **TypeScript**, **Neon PostgreSQL + pgvector**, and **Google Gemini**.

Users authenticate with Google, upload documents or images directly inside a chat, and ask questions grounded first in their uploaded files—while seamlessly supplementing answers with general AI coding and conceptual knowledge when the file lacks full details.

---

## Tech Stack

- **Frontend (`client/`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, `react-markdown`, `remark-gfm`, `lucide-react`
- **Backend (`server/`):** Node.js, Express 5, TypeScript, `pg`, Multer, `pdf-parse`, `mammoth`, `xlsx`, `@google/genai`, Zod, `helmet`, `cors`, `jsonwebtoken`
- **Database:** Neon PostgreSQL with `pgvector` (`VECTOR(768)`, HNSW cosine index) + PostgreSQL Full-Text Search
- **AI Models:** `gemini-embedding-001` (`768` dimensions), `gemini-3.5-flash-lite` (image analysis, search query rewriting, and chat generation)
- **Deployment:** Render (backend + frontend web services) or Render (backend) + Vercel (frontend)

---

## Project Structure

```text
Virallens/
├── client/                              # Next.js frontend + BFF Route Handlers
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/                  # /login and /signup (Google-only UI)
│   │   │   ├── api/                     # HttpOnly cookie auth & Express proxy routes
│   │   │   ├── chat/                    # Multi-turn RAG chat workspace
│   │   │   ├── dashboard/               # Uploaded documents manager (list, reprocess, delete)
│   │   │   └── page.tsx                 # Landing page
│   │   ├── components/
│   │   │   ├── auth/                    # AuthGuard, GoogleAuthButton, LoginForm, SignupForm
│   │   │   ├── chat/                    # ChatWorkspace, FormattedAnswer, HistorySidebar
│   │   │   ├── dashboard/               # AppShell, navigation, theme toggle
│   │   │   └── documents/               # DocumentList
│   │   ├── context/                     # AuthContext
│   │   ├── lib/                         # api-client, server-api proxy helpers
│   │   ├── services/                    # Typed client API wrappers
│   │   └── utils/                       # File validation & date/time formatters
│   └── .env.example
└── server/                              # Express + TypeScript REST API
    ├── src/
    │   ├── config/                      # Neon PostgreSQL connection pool (db.ts)
    │   ├── controllers/                 # Auth, documents, search, chat handlers
    │   ├── database/                    # Ordered PostgreSQL & pgvector SQL migrations
    │   ├── middleware/                  # JWT auth & Multer file validation
    │   ├── routes/                      # Express API routers
    │   ├── services/                    # Chunking, embeddings, vision, retrieval, RAG chat
    │   ├── utils/                       # Document extractors, PDF parser, Gemini client
    │   ├── validators/                  # Zod request schemas
    │   └── server.ts                    # App entry point & /api/health
    └── .env.example
```

---

## 1. How to Run the Project

### Prerequisites

- **Node.js** (v20+ recommended) and **npm**
- A **Neon PostgreSQL** database with the `pgvector` extension enabled
- A **Google Gemini API key** (`GEMINI_API_KEY`)
- A **Google Cloud OAuth 2.0 Web Client** (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`)

### Step 1: Database Setup (Neon PostgreSQL + pgvector)

Run the SQL files inside `server/src/database/` in order against your Neon PostgreSQL database:

1. `enable_extensions.sql`
2. `create_users_table.sql`
3. `alter_users_add_phone.sql`
4. `alter_users_add_otp_fields.sql`
5. `create_otp_verifications_table.sql`
6. `alter_users_add_google_oauth.sql`
7. `create_documents_table.sql`
8. `create_document_chunks_table.sql`
9. `create_chat_messages_table.sql`
10. `alter_chat_messages_table.sql`
11. `add_chat_pin_column.sql`
12. `alter_chat_messages_add_document_ids.sql`
13. `create_indexes.sql`

### Step 2: Configure & Start the Backend (`server/`)

```powershell
cd server
npm install
```

Create `server/.env` based on `server/.env.example`:

```env
PORT=5000
DATABASE_URL=YOUR_NEON_DATABASE_URL
JWT_SECRET=YOUR_STRONG_RANDOM_SECRET
JWT_EXPIRES_IN=1d
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_EMBEDDING_DIMENSIONS=768
GEMINI_VISION_MODEL=gemini-3.5-flash-lite
GEMINI_CHAT_MODEL=gemini-3.5-flash-lite
CHUNK_SIZE=1000
CHUNK_OVERLAP=200
SEARCH_DEFAULT_TOP_K=8
SEARCH_MAX_TOP_K=10
SEARCH_MIN_SIMILARITY=0.35
CHAT_HISTORY_LIMIT=6
GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID
GOOGLE_CLIENT_SECRET=YOUR_GOOGLE_OAUTH_CLIENT_SECRET
GOOGLE_ALLOWED_REDIRECT_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

> **Google OAuth Setup:** In Google Cloud Console -> Google Auth Platform -> Clients -> create a Web OAuth client, add `http://localhost:3000` (and your production frontend URL) under **Authorized JavaScript origins**, and add `http://localhost:3000/api/auth/google/callback` (and `https://your-frontend-domain/api/auth/google/callback`) under **Authorized redirect URIs**.

Start the backend dev server:

```powershell
npm run dev
```

Verify database connectivity at `http://localhost:5000/api/health` (`"database": "connected"`).

To build and run the backend in production mode:

```powershell
npm run build
npm start
```

### Step 3: Configure & Start the Frontend (`client/`)

```powershell
cd client
npm install
```

Create `client/.env.local` based on `client/.env.example`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
API_URL=http://localhost:5000
```

Start the Next.js dev server:

```powershell
npm run dev
```

Open `http://localhost:3000` in your browser.

To run lint and production build verification on the frontend:

```powershell
npm run lint
npm run build
```

### Production Deployment (Render / Vercel)

1. **Backend Web Service (Render):**
   - Root Directory: `server`
   - Build Command: `npm install && npm run build`
   - Start Command: `npm start`
   - Set all `server/.env.example` variables plus `FRONTEND_URL=https://your-frontend-url` and include your production frontend origin in `GOOGLE_ALLOWED_REDIRECT_ORIGINS`.
2. **Frontend Service (Render Web Service or Vercel):**
   - Root Directory: `client`
   - Build Command: `npm install && npm run build`
   - Start Command (Render Web Service): `npm start`
   - Set `NEXT_PUBLIC_API_URL` and `API_URL` to your deployed backend URL.

---

## 2. How the Application Works

```text
Browser (Next.js App Router)
  │  (HttpOnly JWT cookie via /api/* Next.js proxy)
  ▼
Express REST API (JWT Auth + Zod Validation + Multer)
  ├──► Document Upload ──► Text/Vision Extraction ──► Chunking (1000/200) ──► Gemini Embeddings (768d) ──► Neon pgvector
  └──► Chat Turn       ──► Query Rewrite ──► Hybrid Retrieval (ID + FTS + HNSW + Neighbors) ──► Gemini Answer ──► chat_messages
```

### Authentication Flow
- Login and signup use **Google OAuth 2.0** (`Continue with Google` / `Sign up with Google`) via `/api/auth/google` and `/api/auth/google/callback`.
- Next.js Route Handlers act as a Backend-for-Frontend (BFF) proxy: they exchange the OAuth code with Express, receive the signed JWT, and store it in an `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie (`virallens_token`). The JWT is never stored in `localStorage`.

### Document Upload & Processing Pipeline
- **Chat-first workflow:** Document upload is only available inside `/chat` (via the **Attach** button, the welcome prompt, or drag-and-drop), and a new chat cannot send messages until at least one ready document is uploaded or selected. (`/dashboard` acts strictly as a workspace manager to inspect status, reprocess, or delete documents.)
- **Supported formats:** `.pdf`, `.docx`, `.xlsx`, `.xls`, `.txt`, `.md`, `.csv`, `.json`, `.png`, `.jpg`, `.jpeg`, `.webp` — up to **5 files per upload**, **10 MB max per file**, validated by extension, MIME type, and image magic-byte signatures.
- **Image analysis & automatic naming:** Uploaded images are analyzed by `gemini-3.5-flash-lite` (`analyzeImageContent`), which extracts visible text/diagrams for RAG search **and** generates a descriptive 2–6 word title from the image contents (stored as `documents.original_name`, e.g. `Express CORS Configuration Code.png`).
- **Chunking & vector indexing:** Extracted pages are cleaned and split on paragraph/sentence boundaries (`CHUNK_SIZE=1000`, `CHUNK_OVERLAP=200`), embedded into `768`-dimensional vectors via `gemini-embedding-001`, and stored atomically in `document_chunks` with an HNSW cosine index (`vector_cosine_ops`).

### Hybrid Search, Chat & History Lifecycle
- **Hybrid retrieval (`retrieval.service.ts`):** When a user asks a question, multi-turn follow-ups are rewritten into standalone search queries (preserving exact question numbers and digits). Retrieval combines four signals via **Reciprocal Rank Fusion (RRF)**:
  1. Exact numeric/question-label matching (e.g., `Q78`, `question 78`)
  2. PostgreSQL Full-Text Search (`to_tsvector` / `ts_rank_cd`)
  3. `pgvector` HNSW cosine similarity (`<=>`)
  4. Distributed chunk sampling for broad summary/overview queries, plus next-chunk expansion (`chunk_index + 1`) so split explanations/code stay intact.
- **Document-first + General AI answers:** Gemini prioritizes `<RETRIEVED_CONTEXT>` first and supplements with general AI knowledge and working code examples when the document omits code or external details—without fabricating document facts.
- **Chat UX:** Responses render with GitHub-Flavored Markdown (`react-markdown` + `remark-gfm`) including language-labeled code blocks with per-block copy buttons, top-right answer copy, per-query timestamps, query copy, inline query editing (`editFromMessageId`) that atomically replaces that turn onward in PostgreSQL, and mid-flight request cancellation (`AbortController` propagated from browser -> Next.js -> Express -> Gemini SDK).
- **Conversation naming & cascading deletion:** Conversations in the left slide-out History sidebar are named automatically after their linked uploaded/analyzed documents and support search and pinning. Deleting a chat (or clearing all history) atomically deletes the conversation **and** any linked documents (`documents`, `document_chunks`, and files on disk) that are not referenced by other remaining chats.

---

## 3. Technical Decisions and Trade-Offs

| Decision | Chosen Approach | Trade-Off |
|---|---|---|
| **Auth transport** | Next.js BFF Route Handlers + `HttpOnly` cookie | Eliminates XSS token exposure in `localStorage`, at the cost of proxying API calls through Next.js server routes. |
| **Vector store** | `pgvector` inside Neon PostgreSQL | Enables ACID transactions, SQL-level user isolation (`user_id`), and cascading deletes in one database, trading off dedicated vector DB clustering at massive scale. |
| **Ingestion pipeline** | Synchronous extraction + embedding inside `/api/documents/upload` | Simple to deploy with zero Redis/worker infrastructure; large files or batches make the upload HTTP request wait until indexing finishes. |
| **Retrieval strategy** | Hybrid RRF (exact identifier + FTS + HNSW cosine + neighbor expansion) | Solves poor vector recall on question numbers (`Q78`) and split code blocks without adding a heavy cross-encoder reranker, at the cost of slightly higher query complexity. |
| **Answer policy** | Document-first hybrid prompting (RAG + general AI knowledge) | Avoids frustrating "not found" refusals when users ask for code examples based on theory notes, while requiring careful prompt guardrails so general knowledge is not falsely attributed to the PDF. |
| **Conversation-document link** | `document_ids UUID[]` column on `chat_messages` | Fast array lookup and zero extra join table for naming and cascading deletes; less normalized than a dedicated `conversation_documents` table. |

---

## 4. Features Decided Not to Build (and Why)

1. **Scanned / Image-Only PDF OCR:** Standalone images (`.png`, `.jpg`, `.webp`) are processed via Gemini Vision, while PDFs use `pdf-parse`. Adding multi-page PDF rasterization + OCR would require native binaries (`poppler`/`tesseract`/`canvas`) that bloat container builds and consume excessive Vision API quota on large PDFs.
2. **Redis + Background Job Queues (BullMQ):** Deferred to avoid extra infrastructure, Redis hosting costs, and polling complexity in v1; synchronous uploads give immediate ready/failed feedback for typical 1–5 file batches.
3. **Live Google Search Grounding (`tools: [{ googleSearch: {} }]`):** Tested during development and deliberately omitted because Gemini Free Tier quota returns `429 RESOURCE_EXHAUSTED`. Using Gemini's built-in general knowledge provides reliable code/concept supplementation without quota failures.
4. **SSE Token Streaming:** Chose request/response JSON with end-to-end `AbortController` cancellation instead of partial SSE streaming so structured JSON validation and atomic DB persistence stay deterministic.
5. **Email/Password/OTP Inputs in UI:** Legacy backend endpoints exist in `server/`, but the login/signup UI was intentionally simplified to Google-only to remove password fatigue and transactional email delivery dependencies.
6. **Public Share Links / Multi-User Workspaces:** Excluded so every document, chunk, search query, and chat message remains strictly isolated to its authenticated `user_id` at the SQL level.

---

## 5. Biggest Risks in the Product

1. **Ephemeral Local File Storage on Render (`server/uploads/`):** Uploaded files are saved to local disk before/after extraction. On Render (or other container platforms with ephemeral disks), server restarts or redeploys wipe `uploads/`. Existing chunks/embeddings in Neon continue working for chat, but **reprocessing** an older document fails if its source file is gone. *Mitigation path:* move raw file storage to S3 / Cloudflare R2.
2. **Synchronous Upload Timeouts & Gemini Rate Limits:** Uploading 5 large PDFs or images simultaneously triggers chunk embeddings and Vision API calls inside a single HTTP request, which can hit Render's HTTP request timeout or Gemini `429` rate limits under heavy concurrent load.
3. **PDF Table & Multi-Column Parsing Loss:** `pdf-parse` extracts sequential text reliably for prose and interview notes, but complex tables or multi-column layouts can lose visual structure and reduce RAG accuracy on tabular data.
4. **Prompt Injection Inside Untrusted Documents:** Malicious text inside an uploaded PDF or image could attempt to hijack assistant behavior. Mitigated by wrapping chunks in `<RETRIEVED_CONTEXT>` tags and explicitly treating document text as untrusted data, though LLM prompt-injection defenses are never 100% absolute.
5. **Knowledge Blending / Hallucination Risk:** Because hybrid mode allows general AI knowledge alongside retrieved context, weak retrieval matches can tempt the model to answer broadly. Guarded via strict instructions requiring document context first and transparent separation when a file omits details.
6. **Google OAuth Configuration & Consent Publishing:** Moving between localhost and production requires exact `FRONTEND_URL`, `GOOGLE_ALLOWED_REDIRECT_ORIGINS`, and Google Cloud Authorized Redirect URIs, and Google Auth Platform Audience must be published (beyond Testing mode) for non-test Gmail accounts to sign in.

---

## Author

- **Name:** Anmol Kumar
- **Email:** [anmolcricket805@gmail.com](mailto:anmolcricket805@gmail.com)
