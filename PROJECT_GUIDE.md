# Medical Assistant — Simple Project Guide

This guide explains how the **Medical Assistant (RAG-Based Agentic Medical Chatbot)** works in simple, plain English.

---

## 1. Which Models Are Used?

This project uses specialized AI models from **OpenAI** for each job:

| Task | Model Used | What It Does in Simple Terms |
| --- | --- | --- |
| **Chat & Reasoning** | `gpt-4.1-mini` | Reads your question, the book excerpts, and web results, then writes a careful, easy-to-understand answer (with `temperature=0.1` so it stays factual and consistent). |
| **Text Embeddings** | `text-embedding-3-small` | Converts text (from your question and from the medical PDF) into a list of **1,536 numbers** (a vector) so the computer can compare *meaning*, not just exact words. |
| **Image Analysis (Vision)** | `gpt-4.1-mini` | Looks at uploaded or camera photos and describes only what is visibly there (without guessing a diagnosis). |
| **Voice-to-Text** | `whisper-1` | Converts your recorded voice message into text (`/api/transcribe`). |
| **Text-to-Speech** | `tts-1` (voice: `alloy`) | Reads the assistant's answer out loud as audio (`/api/speak`). |

---

## 2. What Pipeline Is Followed?

Instead of just sending your question straight to ChatGPT, this project follows a smart **4-step Agentic Pipeline** built with **LangGraph** (`app/agent.py`):

```text
User Question (+ optional Photo or Voice)
   │
   ▼
[1. Input Prep] ──► If voice: Whisper converts audio to text.
   │                If photo: Vision describes visible details.
   ▼
[2. Retrieve]   ──► Searches Pinecone for the top 5 matching PDF chunks
   │                (keeps matches with similarity score >= 0.30).
   ▼
[3. Route]      ──► Smart decision step:
   │                  • Does the question ask for "latest", "current",
   │                    "2026", "guideline", "updated", or "new treatment"?
   │                  • OR did the PDF return no results / weak score (< 0.62)?
   ├── Yes ──► [4a. Web Search (Tavily)] ──► Fetches up to 4 live clinical results
   │                                              │
   └── No  ───────────────────────────────────────▼
                                           [4b. Answer (gpt-4.1-mini)]
                                                  │
                                                  ▼
                                    Final Cited Response + Saved in SQLite
```

**Why this pipeline is smart:** It doesn't blindly trust an old 2002 medical book for modern questions, and it doesn't waste time searching the web when the local knowledge base already has a strong match.

---

## 3. How Data Ingestion Works (`ingest.py`)

Before the chatbot can answer questions from the medical book, `ingest.py` prepares and uploads the PDF into Pinecone:

1. **Read the PDF:** Opens `data/medical_book.pdf` page by page using **PyMuPDF (`fitz`)**.
2. **Split into Overlapping Chunks:**
   - Cleans extra spaces and splits each page into pieces of **1,100 characters**.
   - Each piece overlaps the previous one by **180 characters** so sentences aren't cut off mid-idea.
   - Very tiny chunks (80 characters or less) are skipped.
3. **Create Unique IDs:** Generates a **SHA-256 hash ID** from the file name, page number, chunk number, and text. Because the ID is always the same for the same text, re-running `ingest.py` won't create duplicate entries.
4. **Embed in Batches:** Groups **50 chunks** at a time and sends them to OpenAI's `text-embedding-3-small` model to turn them into 1,536-number vectors.
5. **Upload to Pinecone:** Saves each vector along with its metadata (`page`, `text`, `file`) into the Pinecone index (`medical-agent-demo`).

---

## 4. Complete Picture of This Project

Think of the project as **4 connected layers**:

1. **Frontend (What the user sees):**
   - `templates/index.html`, `static/style.css`, `static/app.js`
   - An enterprise-style chat interface with starter cards, image upload, live camera capture, voice recording, read-aloud playback, and clickable source chips.
2. **API Server (The traffic controller):**
   - `app/main.py` (FastAPI)
   - Handles security (`API_TOKEN` Bearer check), validates images (PNG/JPEG/WebP under 5 MB), and connects the UI to the AI agent, Whisper, and TTS.
3. **Agent Brain (The decision maker):**
   - `app/agent.py` (LangGraph)
   - Enforces strict medical safety rules (no diagnosing, emergency 911 alerts, prompt-injection protection), decides when to search the web, and remembers conversations in `medical_memory.db` (SQLite).
4. **Knowledge & Tools (External memory):**
   - **Pinecone** (`app/knowledge.py`) for fast vector search over the medical PDF.
   - **Tavily** for up-to-date clinical web guidance.

---

## 5. What Can We Learn From This Project?

- **Agentic RAG vs. Basic RAG:** Basic RAG always pulls from one database and hopes for the best. Agentic RAG checks *confidence scores* (`< 0.62`) and *user intent* (`latest`, `guideline`) to decide when to fall back to live web search.
- **Safety-First AI Design:** How to write strong system prompts that handle medical emergencies, cite sources honestly (`[PDF p.N]` or URLs), and treat retrieved text as untrusted data.
- **Chunking & Deduplication:** Why overlapping chunks preserve context and how deterministic SHA-256 IDs make data pipelines safe to re-run.
- **Multimodal Full-Stack AI:** Combining text, vision, speech-to-text, and text-to-speech in one clean FastAPI + JavaScript app.
- **Stateful Conversations:** Using LangGraph's `SqliteSaver` and `X-Conversation-ID` headers to persist chat threads.
- **Cloud Deployment Basics:** Separating secrets in `.env`, validating config with Pydantic, and deploying a Python ASGI app (`uvicorn`) to Render.

---

## 6. Why Pinecone Is Better Here

In simple terms, **Pinecone** is a cloud-hosted vector database built specifically for AI search:

- **Understands Meaning, Not Just Keywords:** Traditional databases search for exact words. Pinecone compares vector embeddings, so searching *"high body temperature"* can still find a paragraph about *"fever"*.
- **Zero Server Management:** It runs serverless on AWS (`us-east-1`), so you don't have to install, tune, or maintain a vector database server yourself.
- **Survives Cloud Restarts:** On hosting platforms like Render's free tier, local files get wiped when the server restarts. Because Pinecone lives in the cloud, your medical knowledge base stays intact without re-ingesting the PDF.
- **Stores Metadata Together:** Each vector stores the actual `text` and `page` number right next to it, so you get the exact quote and citation in a single fast query.

---

## 7. What Makes This Project Strong (and Future Improvements)

### What Is Already Great in This Project
- **Honest Source Handling:** Clearly labels the 2002 Gale PDF as historical and prefers current clinical web sources for modern questions.
- **Clean Separation of Code:** Config (`config.py`), vector DB (`knowledge.py`), agent logic (`agent.py`), and web routes (`main.py`) are cleanly separated.
- **Production-Ready UI & Auth:** Looks like a real clinical SaaS product and supports optional Bearer token protection.

### Simple Improvements You Could Add Next
- **Streaming Responses:** Stream the AI's reply word-by-word so users don't wait for the full paragraph to finish generating.
- **PostgreSQL for Chat Memory:** Replace local `medical_memory.db` with a cloud PostgreSQL database if deploying on Render free tier so chat history never resets on server sleep.
- **Automated Tests:** Add `pytest` tests for the routing logic (`route()`) and API endpoints (`/api/health`, `/api/chat`).
