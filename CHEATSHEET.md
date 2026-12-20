# VoiceTriage — Quick Cheat Sheet

A one-page reference guide for commands, key files, and URLs.

---

## 1. Quick Commands

### Run Locally (Development)
```bash
cd D:\voicetriage
python run.py
# Opens http://127.0.0.1:5000 in your browser
```

### Share with Mobile Phone (Over Internet / Wi-Fi)
```bash
python run.py --share
# Generates a free public HTTPS link for testing microphone on mobile
```

### Run Full System Automated Test Suite
```bash
python -B tests/test_production.py
# Verifies SQL migrations, storage, appointments, decision engine, and API routes
```

### Run an Individual Terminal Demo Case
```bash
python -B main.py --case CASE_HI_001
# Runs Hindi acute chest pain emergency test case in your terminal
```

---

## 2. Key File Locations

| What you want to do | File to open |
| :--- | :--- |
| **Flask Routes & Web Server** | `webapp/app.py` |
| **Web Page HTML Structure** | `webapp/templates/index.html` |
| **Colors, Layout & Fonts** | `webapp/static/css/style.css` |
| **Frontend Logic & Animations** | `webapp/static/js/app.js` and `ui.js` |
| **Database & Slot Allocator** | `storage.py` |
| **SQL Migrations (Schema & Seed)** | `db/migrations/001_initial_schema.sql`, `002`, `003` |
| **Medical Red Flag Rules** | `knowledge_base/red_flag_symptoms.json` |
| **Symptom to Specialty Mapping** | `knowledge_base/symptom_specialty_mapping.json` |
| **Docker Container Config** | `Dockerfile` and `requirements-prod.txt` |
| **Environment Settings** | `.env` (copy from `.env.example`) |

---

## 3. Key URLs

* Local Web Dashboard: `http://127.0.0.1:5000`
* System & Database Health Check: `http://127.0.0.1:5000/api/health`
* Demo Cases JSON: `http://127.0.0.1:5000/api/cases`
* Aggregate Hospital Statistics: `http://127.0.0.1:5000/api/stats`
* Recent Triage History: `http://127.0.0.1:5000/api/history`

---

## 4. Urgency Color Codes & SLA Rules

| Color Code | Urgency Level | Appointment SLA Window | Action Required |
| :---: | :--- | :--- | :--- |
| 🔴 **RED** | **EMERGENCY** | **Within 30 Minutes** | Specialist booked immediately + Emergency callout (108 / 112) |
| 🟡 **YELLOW** | **URGENT** | **Within 60 Minutes** | Priority teleconsultation queue |
| 🟢 **GREEN** | **ROUTINE** | **Within 60 Minutes** | Standard routine outpatient queue |
