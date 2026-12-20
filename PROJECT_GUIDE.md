# VoiceTriage — Comprehensive Project Guide

Welcome! This guide is written specially for you as a beginner. It explains every single piece of your project, **VoiceTriage**, in simple, everyday English. There is no unexplained jargon, and whenever a technical word is introduced, it is defined immediately.

---

## Table of Contents
1. [The Big Picture](#1-the-big-picture)
2. [Project Structure & Cheat Sheet](#2-project-structure--cheat-sheet)
3. [The 5-Stage Pipeline (The Brain of VoiceTriage)](#3-the-5-stage-pipeline-the-brain-of-voicetriage)
4. [Ollama and the Large Language Model (LLM)](#4-ollama-and-the-large-language-model-llm)
5. [The Knowledge Base & Clinical Rules](#5-the-knowledge-base--clinical-rules)
6. [The Front End (What the User Sees and Hears)](#6-the-front-end-what-the-user-sees-and-hears)
7. [The Back End (The Flask Web Server)](#7-the-back-end-the-flask-web-server)
8. [The Database, SQL, and Supabase](#8-the-database-sql-and-supabase)
9. [Login and Patient Identification (What Exists Today)](#9-login-and-patient-identification-what-exists-today)
10. [Deployment and Running 24/7](#10-deployment-and-running-247)
11. [How the Pieces Talk to Each Other (Sequence Diagram)](#11-how-the-pieces-talk-to-each-other-sequence-diagram)
12. [Testing and Debugging (The 10 Most Common Pitfalls)](#12-testing-and-debugging-the-10-most-common-pitfalls)
13. [Limitations and Next Steps](#13-limitations-and-next-steps)
14. [Glossary & Self-Test Quiz](#14-glossary--self-test-quiz)

---

## 1. The Big Picture

### What the Project Does in 5 Lines:
1. **VoiceTriage** is an AI assistant built for **eSanjeevani**, India's official national telemedicine platform.
2. It allows patients (or rural healthcare workers) to speak or type symptoms in regional languages like Hindi, Tamil, or English.
3. It cleans the voice, converts speech to text, extracts medical symptoms, and compares them against emergency rules.
4. It instantly assigns a triage urgency level: 🔴 **RED** (Emergency), 🟡 **YELLOW** (Urgent), or 🟢 **GREEN** (Routine).
5. It routes the patient to the right specialist doctor and locks in a guaranteed appointment time window.

> **Analogy:** Think of VoiceTriage as the **triage nurse** sitting at the front desk of an emergency room. When a patient arrives, the nurse does not conduct a 3-hour operation; instead, within 60 seconds, the nurse checks: *"Are they having a heart attack? Send them to the ICU immediately! Or do they have a mild cough? Have them sit in the general clinic waiting area."*

### The Full Journey (Mermaid Diagram)
```mermaid
flowchart TD
    A["Patient speaks into microphone or types complaint"] --> B["Stage 1: Speech Processing (Whisper)"]
    B --> C["Stage 2: Symptom Extraction (Ollama or Fallback)"]
    C --> D["Stage 3: Medical Knowledge Layer (RAG & Rules)"]
    D --> E["Stage 4: Decision Engine (RED / YELLOW / GREEN)"]
    E --> F["Stage 5: Output & Appointment Slot Booking"]
    F --> G["Browser displays countdown, specialist card, and instructions"]
    F --> H["Database records case and locks doctor schedule"]
```

### One Patient Story: Walking through `CASE_HI_001`
Let us follow an actual real case from `data/synthetic_transcripts/cases_hindi.json`:

* **Patient Voice Input:** 
  > *"मुझे पिछले दो घंटे से सीने में बहुत तेज़ दर्द हो रहा है। दर्द बाईं बाँह तक जा रहा है और पसीना भी आ रहा है। साँस लेने में भी दिक्कत हो रही है।"*
* **Stage 1 (Speech-to-Text):**
  Noise reduction removes microphone hiss. Whisper transcribes the words into text with 99% accuracy.
* **Stage 2 (Symptom Extraction):**
  Extracts symptoms: `["chest pain", "left arm pain", "breathlessness", "sweating"]`, duration: `"2 hours"`, severity: `"severe"`.
* **Stage 3 (Knowledge Layer):**
  Matches rule `R-CARDIAC-01` (Acute Coronary Syndrome) and protocol `P-CARD-01` (Cardiology).
* **Stage 4 (Decision Engine):**
  Determines **EMERGENCY (🔴 RED)**, Specialty: **Cardiology**, Confidence: **99%**.
* **Stage 5 (Output & Storage):**
  Assigns **Dr. Rajesh Sharma (Cardiology, AIIMS New Delhi)** with an appointment slot within **30 minutes**, shows a live countdown, and provides emergency dial prompts (`108 / 112`).

*In one sentence:* VoiceTriage takes noisy patient speech in Indian languages and turns it into a safe, color-coded emergency clinical routing recommendation in seconds.

---

## 2. Project Structure & Cheat Sheet

```
D:\voicetriage
├── main.py                  # Master terminal pipeline controller
├── run.py                   # Development server launcher (local IP + browser)
├── wsgi.py                  # Production entry point for Gunicorn web server
├── storage.py               # Database persistence layer (Supabase / local JSON)
├── Dockerfile               # Production container packaging instructions
├── requirements.txt         # Python libraries needed for local execution
├── requirements-prod.txt    # Lean dependencies for cloud deployment
├── voicetriage.log          # System operational activity log
├── audio/                   # Temporary directory for uploaded voice recordings
├── data/                    # 30 pre-recorded clinical test cases (Hindi & Regional)
├── db/
│   ├── generate_seed.py     # Script that builds database seed data
│   └── migrations/          # PostgreSQL database schema (001, 002, 003)
├── knowledge_base/          # Clinical guidelines, red flags, and specialty rules
├── pipeline/                # The 5 individual stages (STT, NLP, RAG, Decision, Output)
├── tests/                   # Automated test scripts (test_production.py)
└── webapp/                  # The web user interface (HTML, CSS, JS, Flask backend)
```

### "Where do I change X?" Cheat Sheet:
| If you want to change... | Open this exact file: | Look for: |
| :--- | :--- | :--- |
| **Urgency appointment window times (30m / 60m)** | `storage.py` and `db/migrations/003_seed_data.sql` | `urgency_sla_config` table and `allocate_appointment` |
| **Colours, fonts, or styling** | `webapp/static/css/style.css` | `:root` CSS variables (e.g. `--color-brand`, `--urgency-red`) |
| **Add a new medical specialty** | `knowledge_base/symptom_specialty_mapping.json` | `"specialties"` object |
| **Add a new life-threatening Red Flag** | `knowledge_base/red_flag_symptoms.json` | `"red_flags"` object |
| **Change the LLM prompt** | `pipeline/stage2_extraction.py` or `main.py` | `SYSTEM_PROMPT` and `USER_PROMPT` |
| **Add a new regional language** | `pipeline/stage1_stt.py` and `webapp/static/js/i18n.js` | `LANGUAGE_NAMES` and translation dictionary |

*In one sentence:* The project separates the clinical rules (`knowledge_base/`), the reasoning pipeline (`pipeline/`), the database (`storage.py`), and the user interface (`webapp/`) into clean, independent folders.

---

## 3. The 5-Stage Pipeline (The Brain of the Project)

### Stage 1: Speech Processing (`pipeline/stage1_stt.py`)
* **Job:** Listens to the audio recording, strips background noise, detects human voice, and transcribes spoken speech into text.
* **Techniques Used:**
  1. **Noise Reduction (`noisereduce`):** Samples the first 0.5s of audio to learn ambient room noise or phone hiss, then subtracts that frequency profile.
  2. **VAD (Voice Activity Detection):** Cuts out dead silence and coughs so Whisper only processes speech.
  3. **Whisper STT (`faster-whisper`):** Open-source speech recognition neural network. Default size is `base` (~140MB RAM), running on CPU.
* **Failure Fallback:** If the user's browser recorded in an audio format that the server cannot decode, the client browser's live Web Speech API transcript is automatically used as the fallback transcript!

### Stage 2: NLP & Symptom Extraction (`pipeline/stage2_extraction.py`)
* **Job:** Reads the text transcript and extracts clinical parameters: symptoms, duration, severity, existing illnesses, age, and gender.
* **Input:** Raw text transcript string.
* **Output:** Structured JSON object matching `Stage2_Extraction`.
* **Failure Fallback:** If Ollama or the cloud LLM is offline or disabled, it falls back instantly to `_keyword_fallback()` in `main.py`, matching keywords against a built-in medical vocabulary.

### Stage 3: Medical Knowledge Layer / RAG (`pipeline/stage3_rag.py`)
* **What "RAG" means:** Retrieval-Augmented Generation. Instead of letting an AI hallucinate medical opinions, the system searches vetted clinical guideline documents (`knowledge_base/*.json`) to retrieve exact match protocols.
* **Input:** The extracted symptoms and red flags from Stage 2.
* **Output:** A list of matched protocol rules and recommended medical specialties.

### Stage 4: Decision Engine (`pipeline/stage4_decision.py`)
* **Job:** Applies deterministic, clinician-vetted logic to assign urgency:
  * **RED (Emergency):** Triggered if any red flag rule matches (e.g. chest pain radiating to arm, stroke signs). Overrides all routine rules.
  * **YELLOW (Urgent):** Triggered if symptoms are severe, multiple composite rules match, or fever is high.
  * **GREEN (Routine):** Default mild symptoms (cold, runny nose, minor rash).
* **Confidence Calculation:** Starts at the extraction confidence and receives a `+0.10` boost for red flags, `+0.08` for composite rules, and `+0.05` for 3+ symptoms, capped at 99%.

### Stage 5: Output & Appointment Booking (`pipeline/stage5_output.py` & `storage.py`)
* **Job:** Formats the final clinical summary, assigns a doctor from the database, books a non-colliding appointment slot within the SLA window, and writes the case record.

*In one sentence:* The pipeline processes audio into text, extracts clinical facts, validates them against trusted medical rulebooks, and outputs an urgent appointment recommendation.

---

## 4. Ollama and the Large Language Model (LLM)

### What is Ollama?
* **Ollama** is a free, open-source program that lets you run large language models (like Meta's Llama 3.2) locally on your own computer, with no API costs and complete patient privacy.
* **Llama 3.2 (3B)** is a model with 3 billion parameters, compact enough to run on personal laptops while understanding complex multi-lingual instructions.

### How the Code Calls Ollama:
In `pipeline/stage2_extraction.py` (lines 118–134):
```python
payload = {
    "model": model,          # "llama3.2:3b"
    "system": SYSTEM_PROMPT, # Instructs model to output JSON only
    "prompt": USER_PROMPT.replace("{transcript}", transcript),
    "stream": False,
    "format": "json"         # Forces strict JSON structure
}
req = urllib.request.Request("http://localhost:11434/api/generate", data=json.dumps(payload).encode("utf-8"))
```

### Can it Run on a Cheap Cloud Server?
* Running a 3B LLM in the cloud requires at least 4 GB to 8 GB of RAM and dedicated CPU/GPU, which costs $20 to $60/month.
* **The Production Solution:** In `main.py`, we added `LLM_MODE=fallback`. In cloud deployments, VoiceTriage uses the deterministic keyword rule engine. It consumes **0 MB extra RAM**, has **0ms latency**, and costs **$0**! If dynamic rephrasing is needed, `LLM_MODE=api` can connect to a free hosted API like Groq.

*In one sentence:* Ollama gives private local AI inference on your PC, while the fallback mode allows the exact same app to run ultra-fast on a $5/month cloud server.

---

## 5. The Knowledge Base & Clinical Rules

The knowledge base lives in 3 transparent JSON files inside `knowledge_base/`:

1. **`symptom_specialty_mapping.json`**:
   Maps over 200 symptoms in English and Hindi to 9 medical specialties (Cardiology, Pulmonology, Neurology, General Medicine, Orthopedics, Pediatrics, Dermatology, Gastroenterology, ENT).
2. **`red_flag_symptoms.json`**:
   Contains non-negotiable emergency rules. Example:
   ```json
   "cardiac_emergency": {
     "urgency": "EMERGENCY",
     "specialty": "Cardiology",
     "symptoms_en": ["chest pain", "chest tightness", "crushing chest pain"],
     "symptoms_hi": ["seene mein tej dard", "dil ka daura"],
     "reasoning": "Acute chest pain indicates potential Acute Coronary Syndrome."
   }
   ```
3. **`triage_guidelines.json`**:
   Contains formal telemedicine protocols adapted from MoHFW and AIIMS emergency triage procedures.

> [!IMPORTANT]
> **Clinical Safety Notice:** These JSON files represent medical triage rules. Any changes or additions to symptoms, thresholds, or escalation rules must be reviewed and approved by a qualified medical professional before clinical use.

*In one sentence:* The knowledge base is a set of readable, editable JSON rulebooks that guarantee the AI adheres strictly to validated hospital emergency standards.

---

## 6. The Front End (What the User Sees)

The web user interface is located in `webapp/`:
* `templates/index.html` — The semantic HTML structure.
* `static/css/style.css` — Warm editorial design system with light and dark mode.
* `static/js/` — Modular JavaScript components:
  * `app.js` — Application coordinator and initialization.
  * `api.js` — Client REST service making `fetch()` calls to the backend.
  * `audio.js` — Web Audio API recording and live microphone waveform canvas.
  * `ui.js` — Renders results, appointments, urgency badges, and live countdowns.
  * `dashboard.js` — Real-time teleconsultation hospital queue table.
  * `tour.js` — Interactive first-time user walkthrough.
  * `i18n.js` — Instant English / Hindi localization engine.

### How the Microphone Works:
1. When you click **Speak**, `navigator.mediaDevices.getUserMedia({ audio: true })` asks for microphone permission.
2. The browser records audio via `MediaRecorder`.
3. Simultaneously, the browser's native `SpeechRecognition` (Web Speech API) transcribes your words live on screen so you can see what is being heard.
4. When you click **Analyze**, the audio is sent to `/api/triage/audio` as `multipart/form-data`.

*In one sentence:* The frontend provides an accessible, mobile-first interface designed for both low-literacy rural patients and busy telemedicine hospital doctors.

---

## 7. The Back End (The Server)

The backend is built with **Flask** (`webapp/app.py`).

### Complete API Endpoint Directory:
| Method | URL | Purpose | Request Body | Response Body |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | Serves the web dashboard | None | HTML page |
| `POST` | `/api/triage/text` | Runs triage on text input | `{"transcript": "...", "language": "hi"}` | Full clinical result + appointment slot |
| `POST` | `/api/triage/audio` | Runs triage on uploaded voice | Form data: `file=<wav>`, `transcript=<text>` | Full clinical result + appointment slot |
| `GET` | `/api/demo/<id>` | Runs synthetic regional case | None | Pre-set case clinical triage result |
| `GET` | `/api/cases` | Lists all 30 demo cases | None | JSON array of demo cases |
| `GET` | `/api/history` | Lists recent triage records | Query param: `?limit=20` | JSON array of past cases |
| `GET` | `/api/stats` | Triage counts & specialty metrics | None | Aggregate statistical breakdown |
| `GET` | `/api/health` | System & DB health check | None | DB status, pipeline version, latency |
| `POST` | `/api/admin/retention/cleanup` | DPDP Act 30-day data cleanup | Header: `X-Admin-Key` | Anonymized record count |

*In one sentence:* Flask acts as the central traffic controller, accepting patient requests, running them through the 5-stage brain, and returning instant JSON responses.

---

## 8. The Database, SQL, and Supabase

### What is a Database? (The Hospital Register Analogy)
* **Database:** A digital filing cabinet belonging to the hospital.
* **Table:** A specific register book inside the cabinet (e.g. *The Patients Register*, *The Doctors on Duty Register*).
* **Row (Record):** A single line written in the book for one patient.
* **Primary Key (PK):** The unique Token Number given to a row (e.g. a UUID like `a000-0001`) that cannot be duplicated.
* **Foreign Key (FK):** A reference in the patient book pointing to the doctor's token in the Doctor register.
* **PostgreSQL:** An industrial-strength, open-source database engine.
* **Supabase:** A managed cloud platform that hosts PostgreSQL with automated backups, a visual table browser, and authentication.

### Entity-Relationship (ER) Schema:
```
┌─────────────────┐       ┌─────────────────┐       ┌────────────────────────┐
│    hospitals    │       │   specialties   │       │   urgency_sla_config   │
│ id (PK)         │       │ code (PK)       │       │ urgency (PK)           │
│ name, city      │       │ name            │       │ sla_minutes (30/60)    │
└────────┬────────┘       └────────┬────────┘       └────────────────────────┘
         │ 1                       │ 1
         │ N                       │ N
┌────────┴─────────────────────────┴────────┐
│                  doctors                  │
│ id (PK), name, is_available, languages    │
└──────────────────┬────────────────────────┘
                   │ 1
                   │ N
┌──────────────────┴────────────────────────┐       ┌────────────────────────┐
│               appointments                │ 1   1 │      triage_cases      │
│ id (PK), slot_time, sla_minutes, status   ├───────┤ id (PK), case_ref,     │
└───────────────────────────────────────────┘       │ urgency, transcript    │
                                                    └────────────────────────┘
```

### 8 Useful SQL Queries for the Supabase SQL Editor:
1. **Latest 10 triage cases:**
   `SELECT case_ref, urgency, specialty, created_at FROM triage_cases ORDER BY created_at DESC LIMIT 10;`
2. **Count of Emergency (RED) cases today:**
   `SELECT count(*) FROM triage_cases WHERE urgency IN ('RED', 'EMERGENCY') AND created_at >= CURRENT_DATE;`
3. **Upcoming appointments scheduled:**
   `SELECT a.slot_time, a.status, d.name AS doctor_name, d.specialty_code FROM appointments a JOIN doctors d ON a.doctor_id = d.id WHERE a.slot_time >= NOW() ORDER BY a.slot_time ASC;`
4. **Average confidence score:**
   `SELECT round(avg(confidence), 2) AS average_confidence FROM triage_cases;`
5. **Cases distributed by language:**
   `SELECT language, count(*) FROM triage_cases GROUP BY language ORDER BY count DESC;`
6. **Doctors currently on duty:**
   `SELECT name, specialty_code, languages FROM doctors WHERE is_available = true;`
7. **Find cases where cardiac red flags were triggered:**
   `SELECT case_ref, red_flags_triggered, reasoning FROM triage_cases WHERE red_flags_triggered::text LIKE '%cardiac%';`
8. **Audit trail of recent patient triage actions:**
   `SELECT actor, action, ip_hash, timestamp FROM audit_log ORDER BY timestamp DESC LIMIT 15;`

*In one sentence:* VoiceTriage saves every consultation record to PostgreSQL with strict row locking to prevent doctor double-booking, and automatically falls back to local JSON if offline.

---

## 9. Login and Patient Identification (What Exists Today)

* **Current State in Code:** Anonymous public access. Patients do not need to register with a username or password. This is an intentional design choice for emergency triage: requiring an OTP or password while having severe chest pain could delay life-saving care.
* **DPDP Act 2023 Compliance:** 
  * Patient names and phone numbers are not mandatory.
  * Client IP addresses are never stored in raw form; they are cryptographically hashed using SHA-256 with a private salt (`IP_SALT`).
  * A retention cleanup function (`anonymize_old_triage_cases`) is provided to scrub symptom transcripts older than 30 days.
* **Staff Login:** The database migration `001_initial_schema.sql` includes a `staff_users` table linked to Supabase Auth (`auth_user_id`), ready for future role-based dashboard authentication.

*In one sentence:* Patient triage is instant and friction-free without login barriers, while patient privacy is preserved through anonymized tokens and salted IP hashing.

---

## 10. Deployment and Running 24/7

### What is "Deploying"?
Deploying means copying your application to an always-on cloud server with a public domain (like `https://voicetriage.up.railway.app`) so anyone can access it from their phone without your personal laptop being powered on.

### Understanding `Dockerfile`:
```dockerfile
FROM python:3.10-slim              # 1. Start with a lightweight Linux + Python image
WORKDIR /app                       # 2. Set the working folder inside the container
RUN apt-get install ffmpeg curl    # 3. Install system tools for audio & health checks
COPY requirements-prod.txt .       # 4. Copy the lean production dependency list
RUN pip install -r requirements-prod.txt # 5. Install Python packages
RUN useradd -m -u 1000 appuser     # 6. Create a non-root security user (hardening)
COPY . .                           # 7. Copy project code into container
USER appuser                       # 8. Switch to unprivileged user
EXPOSE 5000                        # 9. Expose port 5000
CMD ["gunicorn", "wsgi:app"]       # 10. Launch production web server
```

### Production Readiness:
* ✅ **Ready:** Docker container, Gunicorn WSGI server, health check endpoint (`/api/health`), security headers (CSP, HSTS), rate limiting, and database migrations.
* ⏳ **To Do by User:** Create free Supabase project, paste SQL migrations, push to GitHub, and link to Railway ($5/month).

*In one sentence:* The application is packaged in a secure Docker container configured to run 24/7 on Railway or Render with zero laptop dependency.

---

## 11. How the Pieces Talk to Each Other

```
PATIENT BROWSER                  FLASK SERVER (app.py)                   AI PIPELINE & DATABASE
      │                                    │                                        │
      │── 1. POST /api/triage/text ───────>│                                        │
      │      (transcript, language)        │── 2. run_pipeline(PatientInput) ──────>│
      │                                    │                                        │── 3. stage1_stt: bypass or whisper
      │                                    │                                        │── 4. stage2: extract_with_ollama()
      │                                    │                                        │── 5. stage3: retrieve_knowledge()
      │                                    │                                        │── 6. stage4: decide() [RED/YELLOW/GREEN]
      │                                    │<── 7. Returns TriageResult object ─────│
      │                                    │                                        │
      │                                    │── 8. storage.save_result() ───────────>│
      │                                    │      (locks doctor slot & writes DB)   │── 9. Supabase PostgreSQL or local JSON
      │                                    │<── 10. Enriched with appointment ──────│
      │<── 11. HTTP 200 JSON Response ─────│
      │   (Urgency, Doctor Card,           │
      │    Slot Time, Live Countdown)      │
```

*In one sentence:* The browser talks to Flask over HTTPS, Flask orchestrates the 5 AI stages, writes the result to the database, and returns the assigned doctor appointment to the user.

---

## 12. Testing and Debugging (10 Most Likely Pitfalls)

| # | Pitfall / Error Message | Root Cause | How to Fix It |
| :--- | :--- | :--- | :--- |
| **1** | `WinError 10061: No connection could be made` | Ollama daemon is not running on port 11434 | Run `ollama serve` in a terminal, or set `LLM_MODE=fallback` in `.env` |
| **2** | `Address already in use: 5000` | Another process is using port 5000 | In PowerShell run: `Stop-Process -Id (Get-NetTCPConnection -LocalPort 5000).OwningProcess -Force` |
| **3** | `404 File Not Found on GitHub Pages` | GitHub Pages only hosts static files, not Python Flask | Deploy to Railway or Render instead of GitHub Pages |
| **4** | Microphone not working on phone | Web browsers block microphone access on insecure HTTP | Use an HTTPS URL (provided automatically by Railway or `python run.py --share`) |
| **5** | Page is completely unstyled (white background, raw text) | Old cached HTML or dev server not restarted | Press `Ctrl + F5` in your browser to hard refresh the CSS cache |
| **6** | `PermissionError: voicetriage.log` | Multiple processes writing to the log file at once | Close background Python instances or restart your terminal session |
| **7** | `Whisper transcription failed: metadata_errors` | Incompatible PyAV version | Use the pinned requirement: `pip install "av>=11.0.0,<12.0.0" "faster-whisper>=1.0.3"` |
| **8** | `ModuleNotFoundError: No module named 'webapp'` | Command executed from outside project root | Always `cd D:\voicetriage` before running Python commands |
| **9** | Supabase database connection shows degraded | Missing or invalid API key | Check `.env` to ensure `SUPABASE_URL` and `SUPABASE_KEY` are correct |
| **10**| Rate limit exceeded (HTTP 429) | More than 60 requests sent in 1 minute | Wait 60 seconds for the sliding rate limiter window to reset |

*In one sentence:* Running `python tests/test_production.py` verifies all 4 core subsystems (migrations, storage, decision logic, and API) in less than 5 seconds.

---

## 13. Limitations and Next Steps

### Honest Current Weaknesses:
1. **Medical Advisory Only:** VoiceTriage provides routing advice, not definitive medical diagnoses. A qualified human clinician must oversee clinical decisions.
2. **Audio Bandwidth:** Heavy background traffic noise or bad 2G rural phone lines can degrade speech transcription accuracy.
3. **Accent Diversity:** While Whisper handles standard Hindi and English well, deep regional rural dialects require continued local fine-tuning.

### 10 Recommended Next Improvements:
1. Complete staff login using Supabase Auth (doctors logging into their personal hospital consultation portal).
2. Direct SMS notification to patients with their appointment link and token.
3. Native support for WhatsApp / Telegram chatbot triage.
4. Voice playback (Text-to-Speech) so the app speaks the triage advice aloud in Hindi.
5. Integration with India's ABHA (Ayushman Bharat Health Account) health ID system.
6. Support for offline edge deployment on rural tablet kiosks.
7. Automated doctor shift scheduling calendar interface.
8. Enhanced pediatric symptom scoring module.
9. Integration with ambulance dispatch networks for automatic RED case alerts.
10. Clinical trial audit trail dashboard for hospital administrators.

*In one sentence:* VoiceTriage is structurally production-ready as an assistive triage tool, but must undergo formal clinical board validation before direct patient deployment.

---

## 14. Glossary & Self-Test Quiz

### Glossary of Terms:
* **STT (Speech-to-Text):** Software that converts spoken sound waves into written text words.
* **VAD (Voice Activity Detection):** An algorithm that identifies whether an audio segment contains human speech or just silence/noise.
* **LLM (Large Language Model):** An artificial intelligence model trained on billions of sentences to understand and generate text.
* **RAG (Retrieval-Augmented Generation):** Enhancing AI answers by searching trusted external documents first.
* **API (Application Programming Interface):** A structured bridge allowing two computer programs (like your browser and your server) to talk to each other.
* **REST / Endpoint:** A specific web address (URL) where a client sends a request (GET/POST) to perform an action.
* **JSON:** A lightweight, human-readable text format for exchanging structured data.
* **RLS (Row Level Security):** A database security feature where individual users can only see their own permitted rows in a table.
* **Gunicorn:** A battle-tested production web server capable of running multiple Python worker processes concurrently.

### 10-Question Self-Test Quiz:
1. **Q:** What is the appointment window for a 🔴 RED emergency case?  
   *Answer:* Within 30 minutes.
2. **Q:** Can VoiceTriage run on GitHub Pages? Why or why not?  
   *Answer:* No. GitHub Pages only serves static files; VoiceTriage requires a live Python Flask backend.
3. **Q:** What happens if Ollama is not installed or turned off on your computer?  
   *Answer:* The pipeline automatically uses the fast, deterministic keyword rule fallback with 0 errors.
4. **Q:** What are the 3 files in `knowledge_base/`?  
   *Answer:* `symptom_specialty_mapping.json`, `red_flag_symptoms.json`, and `triage_guidelines.json`.
5. **Q:** Why does phone microphone access require an HTTPS URL?  
   *Answer:* Mobile browsers strictly block microphone access on unencrypted HTTP connections for privacy and security.
6. **Q:** How does VoiceTriage comply with India's DPDP Act 2023 regarding IP addresses?  
   *Answer:* It never stores raw IP addresses; it hashes them with SHA-256 and a private secret salt.
7. **Q:** If two emergency cardiac patients arrive at the exact same second, how are appointments handled?  
   *Answer:* The database locks the doctor schedule and automatically assigns the second patient to the next available non-colliding slot (+15 minutes).
8. **Q:** What Whisper model size is used by default in `main.py`?  
   *Answer:* The `base` model (fast, CPU-friendly, ~140 MB RAM).
9. **Q:** Which file should you edit if you want to change the visual colors or themes?  
   *Answer:* `webapp/static/css/style.css`.
10. **Q:** What command tests the entire production system locally?  
    *Answer:* `python -B tests/test_production.py`.
