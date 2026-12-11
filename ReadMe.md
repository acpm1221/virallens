# ViralLens – Chat With Your Documents

ViralLens is a full-stack Retrieval-Augmented Generation (RAG) document chatbot built with **Next.js (App Router)**, **Express.js**, **TypeScript**, **Neon PostgreSQL + pgvector**, and **Google Gemini**.

## Tech Stack

- **Frontend (`client/`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, `lucide-react`
- **Backend (`server/`):** Node.js, Express 5, TypeScript, `pg`, Multer, `pdf-parse`, `mammoth`, `xlsx`, `@google/genai`, Zod, JWT (`jsonwebtoken` + `bcryptjs`)
- **Database:** Neon PostgreSQL with `pgvector` (`VECTOR(768)`, HNSW cosine index)
- **AI Models:** `gemini-embedding-001` (`768` dimensions), `gemini-3.5-flash-lite` (vision & RAG chat)
- **Deployment:** Render (backend) + Vercel (frontend)

---

## Project Structure

```text
Virallens/
├── client/                  # Next.js frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/      # /login and /signup
│   │   │   ├── api/         # HttpOnly cookie auth & backend proxy routes
│   │   │   ├── chat/        # Multi-turn RAG chat workspace
│   │   │   ├── dashboard/   # Document upload & management dashboard
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx     # Landing page
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── services/
│   │   ├── types/
│   │   └── utils/
│   └── .env.example
└── server/                  # Express + TypeScript backend
    ├── src/
    │   ├── config/
    │   ├── controllers/
    │   ├── database/        # PostgreSQL & pgvector SQL scripts/migrations
    │   ├── middleware/
    │   ├── routes/
    │   ├── services/
    │   ├── types/
    │   ├── utils/
    │   ├── validators/
    │   └── server.ts
    └── .env.example
```

---

## Local Setup

### 1. Backend (`server/`)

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
SEARCH_DEFAULT_TOP_K=5
SEARCH_MAX_TOP_K=10
SEARCH_MIN_SIMILARITY=0.55
CHAT_HISTORY_LIMIT=6
GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID
GOOGLE_CLIENT_SECRET=YOUR_GOOGLE_OAUTH_CLIENT_SECRET
GOOGLE_ALLOWED_REDIRECT_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
EMAIL_PROVIDER_API_KEY=YOUR_RESEND_API_KEY
EMAIL_FROM=ViralLens <noreply@yourdomain.com>
OTP_EXPIRY_MINUTES=5
OTP_RESEND_COOLDOWN_SECONDS=60
OTP_MAX_ATTEMPTS=5
```

### Google OAuth & Email OTP Provider Setup
1. **Google OAuth (Login & Signup with Google):** In Google Cloud Console -> Credentials -> create an OAuth 2.0 Web Client, add `http://localhost:3000/api/auth/google/callback` (and `https://your-vercel-domain.vercel.app/api/auth/google/callback`) to Authorized Redirect URIs, and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_ALLOWED_REDIRECT_ORIGINS` in `server/.env`.
2. **Email OTP (Resend):** Set `EMAIL_PROVIDER_API_KEY` and `EMAIL_FROM` in `server/.env`.
3. Missing provider credentials fail explicitly with `503 Service Unavailable` rather than faking OTP delivery.

Run the SQL scripts inside `server/src/database/` against your Neon PostgreSQL database in order (`enable_extensions.sql`, `create_users_table.sql`, `alter_users_add_phone.sql`, `alter_users_add_otp_fields.sql`, `create_otp_verifications_table.sql`, `alter_users_add_google_oauth.sql`, `create_documents_table.sql`, `create_document_chunks_table.sql`, `create_chat_messages_table.sql`, `alter_chat_messages_table.sql`, `add_chat_pin_column.sql`, `create_indexes.sql`), then start the server:

```powershell
npm run dev
```

### 2. Frontend (`client/`)

```powershell
cd client
npm install
```

Create `client/.env.local` based on `client/.env.example`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
API_URL=http://localhost:5000
```

Start the Next.js development server:

```powershell
npm run dev
```

Open `http://localhost:3000`.

---

## Production Deployment

### Backend on Render
1. Create a Web Service with Root Directory **`server`**.
2. **Build Command:** `npm install && npm run build`
3. **Start Command:** `npm start`
4. Add all environment variables from `server/.env.example` in Render's **Environment** tab.
5. After deploying the frontend on Vercel, add `FRONTEND_URL=https://your-app.vercel.app` to Render's environment variables so Express CORS allows your production frontend origin (wildcard `*` is disabled).

### Frontend on Vercel
1. Import the repository in Vercel with Root Directory **`client`**.
2. Add environment variables in Vercel Project Settings:
   - `NEXT_PUBLIC_API_URL=https://your-render-backend-url.onrender.com`
   - `API_URL=https://your-render-backend-url.onrender.com`
3. Deploy — authentication tokens are stored server-side in `HttpOnly`, `SameSite=Lax`, `Secure` cookies via Next.js Route Handlers and are never stored in `localStorage`.
