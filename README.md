# Medical Assistant — RAG-Based Agentic Medical Chatbot

An agentic, multimodal medical education and triage assistant built with **FastAPI**, **LangGraph**, **OpenAI**, **Pinecone**, and **Tavily**. It combines vector-based retrieval over a medical reference PDF with adaptive real-time clinical web search, image observation, voice transcription, and text-to-speech.

> **Disclaimer:** This application is for educational and triage support only. It is **not** a licensed clinician and does not provide medical diagnoses or prescriptions. For severe or emergency symptoms, contact local emergency services immediately.

---

## Demo

![Medical Assistant Demo](assets/Demo.gif)

---

## Features

- **Agentic RAG Workflow (LangGraph):** Retrieves relevant excerpts from Pinecone and dynamically routes to Tavily web search when KB confidence is low or a query asks for current clinical guidance.
- **Persistent Conversation Memory:** Uses `SqliteSaver` (`medical_memory.db`) keyed by `X-Conversation-ID` to maintain multi-turn context.
- **Multimodal Vision:** Accepts PNG, JPEG, and WebP uploads (or live camera captures) up to 5 MB for objective visual observation.
- **Voice Input & Read-Aloud:** Speech-to-text via OpenAI `whisper-1` (`/api/transcribe`) and text-to-speech via `tts-1` (`/api/speak`).
- **Clinical Workspace UI:** Full-viewport two-column interface with quick-start consultation cards, formatted responses, clickable source chips (`PDF p.N` and web domains), and optional Bearer token authentication.

---

## Project Structure

```text
RAG-Based-Medical-Agentic-Chatbot/
├── app/
│   ├── agent.py          # LangGraph state machine, prompts, routing, and SQLite memory
│   ├── config.py         # Pydantic settings & environment configuration
│   ├── knowledge.py      # OpenAI embeddings & Pinecone index/search helpers
│   └── main.py           # FastAPI routes, auth, vision, and audio endpoints
├── static/
│   ├── app.js            # Frontend chat, camera, voice, and citation logic
│   └── style.css         # Enterprise clinical UI styles
├── templates/
│   └── index.html        # Main web interface
├── ingest.py             # PDF chunking and Pinecone vector ingestion CLI
├── requirements.txt      # Python dependencies
└── README.md
```

---

## Local Setup

### 1. Create and Activate a Virtual Environment

```powershell
python -m venv .venv
```

- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

### 2. Install Dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure Environment Variables

Create a `.env` file in the project root:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | Yes | — | OpenAI API key for chat, embeddings, vision, Whisper, and TTS |
| `PINECONE_API_KEY` | Yes | — | Pinecone API key for vector storage |
| `TAVILY_API_KEY` | Optional | `""` | Tavily API key for real-time clinical web search |
| `PINECONE_INDEX` | Optional | `medical-agent-demo` | Pinecone index name (1536-dim cosine) |
| `OPENAI_CHAT_MODEL` | Optional | `gpt-4.1-mini` | Chat completion model |
| `OPENAI_EMBED_MODEL` | Optional | `text-embedding-3-small` | Embedding model |
| `OPENAI_VISION_MODEL` | Optional | `gpt-4.1-mini` | Vision model for image observations |
| `API_TOKEN` | Optional | `""` | If set, requires `Authorization: Bearer <API_TOKEN>` on API calls |
| `ALLOWED_ORIGINS` | Optional | `http://localhost:8000,http://127.0.0.1:8000` | Comma-separated CORS origins |

### 4. Ingest the Medical Knowledge Base (One-Time)

Place your PDF at `data/medical_book.pdf` (or pass `--pdf <path>`) and run:

```bash
python ingest.py --pdf data/medical_book.pdf
```

### 5. Run the Application

```bash
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000` in your browser. *(If port `8000` is reserved on Windows, use another port such as `--port 8001`.)*

---

## API Endpoints

| Method & Path | Auth | Description |
| --- | --- | --- |
| `GET /` | No | Serves the web interface (`templates/index.html`) |
| `GET /api/health` | No | Returns service status and whether OpenAI, Pinecone, and Tavily keys are configured |
| `POST /api/chat` | Optional Bearer | Runs the LangGraph RAG/web/vision pipeline; accepts `message`, `history`, `image_data`, and optional `X-Conversation-ID` header |
| `POST /api/transcribe` | Optional Bearer | Transcribes uploaded audio (`<= 10 MB`) using `whisper-1` |
| `POST /api/speak` | Optional Bearer | Synthesizes speech (`audio/mpeg`) from `text` using `tts-1` |

---

## Deploying to Render

1. Push your repository to GitHub (ensure `.env`, `.venv/`, and `medical_memory.db*` are excluded via `.gitignore`).
2. In the [Render Dashboard](https://dashboard.render.com), create a **New Web Service** connected to your repo.
3. Configure:
   - **Runtime:** `Python 3`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/api/health`
4. Add your environment variables (`OPENAI_API_KEY`, `PINECONE_API_KEY`, `TAVILY_API_KEY`, `PINECONE_INDEX`, `API_TOKEN`, and `ALLOWED_ORIGINS` set to your Render URL).

> **Note:** Your Pinecone index is external and persistent, so you do not need to re-run `ingest.py` on Render. However, Render's free tier uses an ephemeral filesystem, so `medical_memory.db` resets on restarts unless you attach a Persistent Disk.
