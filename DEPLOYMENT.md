# VoiceTriage — 24/7 Production Deployment & SQL Database Guide

This guide explains how to deploy **VoiceTriage** to run online 24/7 with a public HTTPS URL (accessible from any phone or laptop, with zero dependency on your local computer or VS Code) and connect it to a managed PostgreSQL database.

---

## Architecture Overview

```
                      ┌───────────────────────────────────────────────┐
                      │              Patient / Staff Phone            │
                      │         (Web Speech / Audio / Text)           │
                      └──────────────────────┬────────────────────────┘
                                             │ HTTPS
                                             ▼
                      ┌───────────────────────────────────────────────┐
                      │             Railway Cloud Container           │
                      │     (Python 3.10 + Gunicorn WSGI Server)      │
                      │   - 24/7 Continuous Execution (No sleeping)  │
                      │   - Automatic HTTPS / SSL                     │
                      │   - Rate Limiting & Security Headers          │
                      │   - LLM_MODE=fallback (0 MB RAM, 0ms latency) │
                      └──────────────┬──────────────────┬─────────────┘
                                     │                  │
                PostgreSQL RPC / RLS │                  │ Fallback
                                     ▼                  ▼
              ┌──────────────────────────────┐   ┌────────────────────┐
              │    Supabase PostgreSQL       │   │  Local Container   │
              │  - triage_cases              │   │   JSON Storage     │
              │  - appointments (30/60m SLA) │   │     (output/)      │
              │  - doctors & specialties     │   └────────────────────┘
              │  - Row Level Security (RLS)  │
              │  - DPDP Act 2023 Compliance  │
              └──────────────────────────────┘
```

---

## Part 1: Setting Up the PostgreSQL Database (Supabase)

### Step 1: Create a Free Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and sign in (or create a free account).
2. Click **New Project**.
3. Choose a name (e.g. `voicetriage-prod`) and a strong database password.
4. Select the region closest to your users: **Singapore (`ap-southeast-1`)** or **Mumbai (`ap-south-1`)**.
5. Click **Create new project** (takes ~1 minute to provision).

### Step 2: Run the SQL Migrations
In your Supabase dashboard:
1. In the left sidebar, click **SQL Editor**.
2. Click **New Query**.
3. Copy and paste the contents of `db/migrations/001_initial_schema.sql` into the editor and click **Run**.
4. Create a second query, copy and paste `db/migrations/002_rls_policies.sql`, and click **Run**.
5. Create a third query, copy and paste `db/migrations/003_seed_data.sql`, and click **Run**.

*All 9 tables (`triage_cases`, `appointments`, `doctors`, `hospitals`, `specialties`, `urgency_sla_config`, `staff_users`, `audit_log`, `demo_cases`), indexes, RLS policies, and appointment allocation functions are now active.*

### Step 3: Get Your API Credentials
1. In Supabase, go to **Project Settings** (gear icon) &rarr; **API**.
2. Note your:
   - **Project URL** (e.g., `https://abcdefghijklm.supabase.co`)
   - **Service Role Secret Key** (`service_role` secret key — this is required for the backend container so it can write cases and assign appointments).

---

## Part 2: Deploying 24/7 on Railway (Recommended)

Railway runs Docker containers 24 hours a day, 7 days a week, without sleeping or spinning down.

### Step 1: Push Project to GitHub
1. Create a new repository on [GitHub](https://github.com).
2. Push this project code to your GitHub repository:
   ```bash
   git init
   git add .
   git commit -m "VoiceTriage production release"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/voicetriage.git
   git push -u origin main
   ```

### Step 2: Deploy on Railway
1. Go to [https://railway.app](https://railway.app) and sign in with GitHub.
2. Click **New Project** &rarr; **Deploy from GitHub repo**.
3. Select your `voicetriage` repository.
4. Railway will automatically detect the `Dockerfile` and start the build.

### Step 3: Add Environment Variables in Railway
In your Railway project dashboard, click on your service and go to the **Variables** tab. Add:

| Variable | Value | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Port for Flask web server |
| `FLASK_ENV` | `production` | Production mode |
| `LLM_MODE` | `fallback` | Deterministic clinical rules (0 RAM, 0 GPU cost, fastest response) |
| `SUPABASE_URL` | `https://your-project.supabase.co` | Your Supabase Project URL |
| `SUPABASE_KEY` | `your-supabase-service-role-key` | Your Supabase `service_role` secret |
| `IP_SALT` | `any_random_secret_string` | Salt for hashing client IPs (DPDP Act) |
| `ADMIN_API_KEY` | `your_secret_admin_token` | Token for admin retention cleanup |

### Step 4: Generate Public Domain
1. In your Railway service, go to **Settings** &rarr; **Networking**.
2. Click **Generate Domain**.
3. You will receive an instant public HTTPS link (e.g. `https://voicetriage-production.up.railway.app`).
4. Open the link on any phone or laptop. The app is live 24/7!

---

## Part 3: Alternative Host — Render (Starter Plan)

If you prefer Render:
1. Go to [https://render.com](https://render.com) and click **New +** &rarr; **Web Service**.
2. Connect your GitHub repository.
3. Select **Docker** as the Runtime.
4. Select the **Starter Plan ($7/month)** so it runs 24/7 without idling.
5. Add the same Environment Variables listed above under the **Environment** tab.
6. Click **Deploy Web Service**.

---

## Part 4: Verification & Operational Checks

### 1. Check System Health
Visit your public URL:
`https://your-deployed-app.up.railway.app/api/health`

Expected response:
```json
{
  "status": "ok",
  "pipeline_version": "1.0.0",
  "database": {
    "db_status": "connected",
    "backend": "Supabase PostgreSQL",
    "latency_ms": 32.4
  },
  "llm_mode": "fallback",
  "whisper_model": "base"
}
```

### 2. Trigger Triage via Voice or Text
- Click on **Text** or **Speak** on the website.
- Enter symptoms (e.g. *"I have severe chest pain and left arm numbness"*).
- Notice the **assigned appointment card** appearing with:
  - Doctor name (e.g. Dr. Rajesh Sharma - Cardiology)
  - Assigned hospital (e.g. AIIMS New Delhi)
  - Slot time within urgency window (30 min countdown for RED emergency)
  - Emergency callout prompt (108 / 112)

### 3. Data Retention Cleanup (DPDP Act 2023)
To auto-anonymize records older than 30 days:
```bash
curl -X POST "https://your-deployed-app.up.railway.app/api/admin/retention/cleanup?days=30" \
     -H "X-Admin-Key: your_secret_admin_token"
```

---

## Local Development vs. Production Summary

| Feature | Local Development (`python run.py`) | Production (`gunicorn wsgi:app` on Railway) |
| :--- | :--- | :--- |
| **Command** | `python run.py` | `gunicorn wsgi:app --workers 2` |
| **Storage** | Local JSON (`output/*.json`) | Supabase PostgreSQL + local backup |
| **URL** | `http://127.0.0.1:5000` | `https://your-app.up.railway.app` |
| **Laptop Requirement** | Laptop must stay awake | **Zero** (Runs 24/7 in cloud) |
| **Phone Access** | Same Wi-Fi network | Anywhere in the world via HTTPS |
