# VoiceTriage — Front-End Redesign Changelog (v5.0)

**Platform:** eSanjeevani (National Telemedicine Service of India, MoHFW)  
**Date:** November 2026  
**Status:** Award-level Redesign Complete & Verified

---

## 1. Executive Summary

The user interface of VoiceTriage was completely re-architected from a generic template into an award-level, humane clinical experience inspired by leading health-tech services (*Linear × Headspace × Mayo Clinic / Narayana Health*). It preserves the entire Flask backend, REST API endpoints, 5-stage pipeline, and JSON schema contracts while elevating usability, mobile-first responsiveness, and accessibility for Indian patients and healthcare staff.

---

## 2. Front-End Files Created & Updated

### New Modular JavaScript Architecture (`webapp/static/js/`)
1. **`i18n.js` (Localization Engine):**
   - Supports seamless runtime switching between **English** and **हिन्दी** (Hindi) without page reloads.
   - Structured for easy expansion to Marathi, Tamil, Telugu, and Bengali.
   - Preserves user language preference in `localStorage`.
2. **`api.js` (REST Client & Client-Side Engine Fallback):**
   - Clean async service calling Flask endpoints:
     - `POST /api/triage/text`
     - `POST /api/triage/voice`
     - `GET /api/cases`
     - `GET /api/demo/<case_id>`
     - `GET /api/history`
     - `GET /api/stats`
     - `GET /api/health`
   - Incorporates a client-side clinical rule engine fallback so demo cases and triage evaluate instantly even if offline or hosted statically.
3. **`audio.js` (Audio Processing & Organic Waveform Ribbon):**
   - Hardware-accelerated Web Audio API (`AudioContext`, `createAnalyser`).
   - Living multi-harmonic Canvas ribbon visualizer: gently breathes with slow sinusoidal physics when idle, dynamically reacts to speech frequencies in real-time when recording.
   - Manages microphone permissions, speech recognizer auto-restart, and 16kHz PCM WAV encoding.
4. **`ui.js` (UI Orchestration, Appointments & Renderers):**
   - **Centralized Slot Times (`TRIAGE_CONFIG.APPOINTMENT_WINDOWS`):**
     - 🔴 **RED (Emergency):** 30 minutes
     - 🟡 **YELLOW (Urgent):** 60 minutes
     - 🟢 **GREEN (Routine):** 60 minutes
   - Live appointment countdown timer ring ticking down to the assigned slot window.
   - Doctor card with avatar, specialist credentials, and medical registration number.
   - Accessible Light & Dark Mode theme toggle (Control Room Dark Mode) with `localStorage` persistence.
   - Accessibility font-size scaler (`Normal`, `Large`, `Extra Large`).
   - 5-stage clinical pipeline micro-animation stepper.
5. **`dashboard.js` (Hospital Staff Live Queue):**
   - Teleconsultation queue table sorted strictly with RED emergency cases at top.
   - Auto-refreshes every 20 seconds.
   - Real-time search by patient complaint or Case ID.
   - Urgency filter pills (All / Red / Amber / Green) and patient metrics counter widgets.
6. **`tour.js` (Interactive Guided Demo Spotlight Tour):**
   - 4-step spotlight overlay explaining language selection, voice/text triage, urgency rules, and doctor appointment booking.
   - 3 one-click clinical sample runners (Red: Cardiac emergency, Yellow: TB signs, Green: Common cold).
7. **`app.js` (Main Entrypoint Controller):**
   - Connects all modules, binds event listeners, handles tab switching, and synchronizes real-time transcripts.

### Design System & Layout
8. **`webapp/static/css/style.css`:**
   - Tokenized CSS architecture (`--bg`, `--surface`, `--brand-primary`, etc.).
   - Dual theme support: Warm Sand light mode + Hospital Control Room deep pine dark mode.
   - Typography pairings: **Instrument Serif** + **Plus Jakarta Sans** + Google Noto fonts for Devanagari, Tamil, Telugu, and Bengali scripts.
   - Strictly protected urgency colors (Red `#E5484D`, Amber `#F5A524`, Green `#30A46C`).
   - Full mobile-first responsive layout (320px to 4K displays).
   - Reduced motion overrides (`@media (prefers-reduced-motion)`).
9. **`webapp/templates/index.html`:**
   - Semantic HTML5 structure with ARIA landmarks.
   - Hero with living voice orb and quick voice prompts.
   - Multilingual marquee ticker with native Indian scripts.
   - Dual-column triage workspace and clinical result card.
   - Hospital staff telemedicine live queue table and metrics.
   - Lenis smooth scrolling integration.
10. **`webapp/static/img/`:**
    - Real-feeling editorial healthcare photography:
      - `doctor_specialist.jpg`: Indian female telemedicine clinician at workstation.
      - `asha_worker_clinic.jpg`: Indian ASHA healthcare worker assisting a patient in a rural clinic.

---

## 3. Safe Backend Enhancements

1. **`webapp/app.py`:**
   - **`/api/history` Enhancement:** If the in-memory `_history` list is empty (e.g. after server restart), it automatically loads past persisted records from `storage.list_results()` (`output/*.json`).
   - **`/api/stats` Enhancement:** Calculates live queue statistics over persisted results as well.
   - **`/favicon.ico` Route Added:** Returns an inline SVG stethoscope cross, eliminating the 404 error previously appearing in `voicetriage.log`.
2. **`main.py` Negation Bug Fix:**
   - Added negation pattern detection (`without high fever`, `no chest pain`, `bina bukhar`, etc.) in `_keyword_fallback()`.
   - Prevents mild common cold complaints from falsely triggering emergency pediatric fever rules.

---

## 4. Verification & Testing Completed

- [x] `python -B -c "..."` Flask test suite passed with code 0.
- [x] `GET /` serves responsive dashboard.
- [x] `POST /api/triage/text` Red case correctly triaged to `EMERGENCY` (`Cardiology`).
- [x] `POST /api/triage/text` Green case correctly triaged to `ROUTINE` (`GeneralMedicine`).
- [x] Asset loading: CSS, JS, images, and favicon return HTTP 200.
- [x] Multi-device launcher (`run.py`) and WSGI entrypoint (`wsgi.py`) verified compatible.
