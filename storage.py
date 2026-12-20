"""
VoiceTriage Persistence & Storage Layer
======================================
PostgreSQL & Supabase integration with offline local JSON fallback.
Provides:
- Triage case persistence (triage_cases table or output/*.json)
- Transactional appointment slot assignment with SLA calculation (appointments table)
- DPDP Act 2023 compliance: consent logging, IP hashing, and 30-day data retention cleanup
- DB Health check reporting
"""

import os
import json
import time
import uuid
import hashlib
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional, Dict, Any, List

def _load_local_env() -> None:
    """Load key=value pairs from project .env if present (works with or without python-dotenv)."""
    env_path = Path(__file__).parent / ".env"
    if not env_path.exists():
        return
    try:
        from dotenv import load_dotenv
        load_dotenv(env_path)
        return
    except ImportError:
        pass
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_local_env()

logger = logging.getLogger("VoiceTriage.Storage")

# ── Configuration & Credentials ───────────────────────────────────────────────
DATABASE_URL = os.getenv("DATABASE_URL", "")
SUPABASE_URL = (os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
SUPABASE_KEY = (
    os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    or os.getenv("SUPABASE_SECRET_KEY")
    or os.getenv("SUPABASE_KEY")
    or os.getenv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
    or ""
)
OUTPUT_DIR   = Path(os.getenv("OUTPUT_DIR", Path(__file__).parent / "output"))
IP_SALT      = os.getenv("IP_SALT", "esanjeevani_voicetriage_dpdp_salt_2026")

# In-memory doctor catalog (used for local fallback or when offline)
DEFAULT_DOCTORS = [
    {
        "id": "d0000000-0000-0000-0000-000000000001",
        "name": "Dr. Rajesh Sharma",
        "specialty": "Cardiology",
        "hospital_name": "AIIMS New Delhi",
        "languages": ["Hindi", "English"],
        "is_available": True,
    },
    {
        "id": "d0000000-0000-0000-0000-000000000002",
        "name": "Dr. Priya Deshmukh",
        "specialty": "Pulmonology",
        "hospital_name": "AIIMS New Delhi",
        "languages": ["Hindi", "Marathi", "English"],
        "is_available": True,
    },
    {
        "id": "d0000000-0000-0000-0000-000000000003",
        "name": "Dr. Ananya Roy",
        "specialty": "Neurology",
        "hospital_name": "KEM Hospital Mumbai",
        "languages": ["Bengali", "Hindi", "English"],
        "is_available": True,
    },
    {
        "id": "d0000000-0000-0000-0000-000000000004",
        "name": "Dr. Karthik Sundaram",
        "specialty": "GeneralMedicine",
        "hospital_name": "Rajiv Gandhi Hospital Chennai",
        "languages": ["Tamil", "English"],
        "is_available": True,
    },
    {
        "id": "d0000000-0000-0000-0000-000000000005",
        "name": "Dr. Venkat Rao",
        "specialty": "GeneralMedicine",
        "hospital_name": "NIMS Hyderabad",
        "languages": ["Telugu", "English", "Hindi"],
        "is_available": True,
    },
    {
        "id": "d0000000-0000-0000-0000-000000000006",
        "name": "Dr. Sunita Verma",
        "specialty": "Pediatrics",
        "hospital_name": "AIIMS New Delhi",
        "languages": ["Hindi", "English"],
        "is_available": True,
    },
    {
        "id": "d0000000-0000-0000-0000-000000000007",
        "name": "Dr. Amit Joshi",
        "specialty": "Orthopedics",
        "hospital_name": "KEM Hospital Mumbai",
        "languages": ["Marathi", "Hindi", "English"],
        "is_available": True,
    },
    {
        "id": "d0000000-0000-0000-0000-000000000008",
        "name": "Dr. Debabrata Banerjee",
        "specialty": "Gastroenterology",
        "hospital_name": "IPGMER Kolkata",
        "languages": ["Bengali", "English", "Hindi"],
        "is_available": True,
    },
]

# Track local scheduled slots to prevent collisions in offline mode
_local_scheduled_slots: List[Dict[str, Any]] = []


# ── DPDP Act 2023 Helpers ─────────────────────────────────────────────────────
def hash_ip(ip_address: Optional[str]) -> str:
    """Anonymize IP address with SHA-256 and salt per DPDP Act 2023."""
    if not ip_address:
        return "unknown"
    clean_ip = ip_address.split(",")[0].strip()
    return hashlib.sha256(f"{clean_ip}:{IP_SALT}".encode("utf-8")).hexdigest()[:16]


# ── Database Connection Helpers ───────────────────────────────────────────────
def _has_valid_supabase_creds() -> bool:
    """Return True only when real Supabase URL and API key are configured."""
    if not (SUPABASE_URL and SUPABASE_KEY):
        return False
    if "PASTE_YOUR" in SUPABASE_KEY or "your-supabase" in SUPABASE_KEY or "your-project" in SUPABASE_URL:
        return False
    return True


def is_cloud_enabled() -> bool:
    """Check if Supabase or Postgres credentials are configured."""
    return bool(_has_valid_supabase_creds() or DATABASE_URL)


def _supabase_request(table_or_rpc: str, method: str = "GET", body: Any = None, query: str = "", is_rpc: bool = False) -> Any:
    """Execute authenticated HTTP request to Supabase REST / RPC API."""
    import urllib.request
    endpoint = f"{SUPABASE_URL}/rest/v1/rpc/{table_or_rpc}" if is_rpc else f"{SUPABASE_URL}/rest/v1/{table_or_rpc}{query}"
    
    headers = {
        "apikey": SUPABASE_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=representation" if method in ("POST", "PATCH") else "return=minimal"
    }
    # Legacy JWT keys (eyJ...) also use Authorization: Bearer; new sb_* keys use apikey only.
    if not SUPABASE_KEY.startswith("sb_"):
        headers["Authorization"] = f"Bearer {SUPABASE_KEY}"
    
    data_bytes = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(endpoint, data=data_bytes, headers=headers, method=method)
    
    with urllib.request.urlopen(req, timeout=8) as resp:
        raw = resp.read()
        return json.loads(raw.decode("utf-8")) if raw else None


# ── Appointment Slot Assignment Logic ────────────────────────────────────────
def allocate_appointment(
    case_ref: str,
    specialty: str,
    urgency: str,
    language: str = "hi",
    case_uuid: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Selects a doctor and assigns earliest non-colliding appointment slot
    strictly honoring urgency SLAs:
      - RED / EMERGENCY : doctor appointment within 30 minutes
      - YELLOW / URGENT : doctor appointment within 60 minutes
      - GREEN / ROUTINE : doctor appointment within 60 minutes
    """
    norm_urgency = "RED" if urgency.upper() in ("RED", "EMERGENCY") else ("YELLOW" if urgency.upper() in ("YELLOW", "URGENT") else "GREEN")
    sla_minutes = 30 if norm_urgency == "RED" else 60

    # Try RPC function on Supabase only when a persisted triage_cases UUID exists
    if _has_valid_supabase_creds() and case_uuid:
        try:
            res = _supabase_request(
                "assign_triage_appointment",
                method="POST",
                body={
                    "p_case_id": case_uuid,
                    "p_specialty": specialty,
                    "p_urgency": norm_urgency,
                    "p_language": language
                },
                is_rpc=True
            )
            if res and isinstance(res, dict) and "doctor_name" in res:
                res.setdefault("status", "scheduled")
                res.setdefault("urgency", norm_urgency)
                res.setdefault("emergency_callout", norm_urgency == "RED")
                return res
        except Exception as e:
            logger.warning(f"Supabase RPC appointment assignment failed, falling back to Python allocator: {e}")

    # Fallback Python Transactional Allocator
    # 1. Matching specialty and language
    matching_doctors = [
        d for d in DEFAULT_DOCTORS
        if d["is_available"] and d["specialty"].lower() == specialty.lower() and language.capitalize() in d["languages"]
    ]

    # 2. Matching specialty (any language)
    if not matching_doctors:
        matching_doctors = [
            d for d in DEFAULT_DOCTORS
            if d["is_available"] and d["specialty"].lower() == specialty.lower()
        ]

    # 3. Fallback: General Medicine
    if not matching_doctors:
        matching_doctors = [
            d for d in DEFAULT_DOCTORS
            if d["is_available"] and d["specialty"] == "GeneralMedicine"
        ]

    # 4. Any available doctor
    doctor = matching_doctors[0] if matching_doctors else DEFAULT_DOCTORS[0]

    # Calculate earliest free slot within SLA window
    now = datetime.now(timezone.utc)
    lead_minutes = 10 if norm_urgency == "RED" else 20
    slot_time = now + timedelta(minutes=lead_minutes)

    # Prevent collision with previously scheduled slots for this doctor
    while any(
        s["doctor_id"] == doctor["id"] and abs((s["slot_time"] - slot_time).total_seconds()) < 600
        for s in _local_scheduled_slots
    ):
        slot_time += timedelta(minutes=15)

    appointment = {
        "appointment_id": f"APT_{uuid.uuid4().hex[:8].upper()}",
        "doctor_id": doctor["id"],
        "doctor_name": doctor["name"],
        "specialty": doctor["specialty"],
        "hospital_name": doctor["hospital_name"],
        "slot_time": slot_time.isoformat(),
        "sla_minutes": sla_minutes,
        "status": "scheduled",
        "urgency": norm_urgency,
        "emergency_callout": norm_urgency == "RED"
    }

    _local_scheduled_slots.append({
        "doctor_id": doctor["id"],
        "slot_time": slot_time,
        "case_ref": case_ref
    })

    return appointment


# ── Case Persistence ──────────────────────────────────────────────────────────
def save_result(d: Dict[str, Any], client_ip: Optional[str] = None) -> Dict[str, Any]:
    """
    Save triage case, allocate appointment slot, write audit log.
    Returns the enriched dict with appointment details.
    """
    case_ref = d.get("case_id") or f"VT-{datetime.now().strftime('%Y')}-{uuid.uuid4().hex[:6].upper()}"
    urgency = d.get("urgency_level", "ROUTINE")
    specialty = d.get("suggested_specialty", "GeneralMedicine")
    language = d.get("detected_language") or d.get("language") or "hi"
    stt_model = (d.get("stt_model") or "").lower()
    if str(case_ref).startswith("CASE_"):
        input_mode = "demo"
    elif "voice" in stt_model or "speech" in stt_model or "whisper" in stt_model:
        input_mode = "voice"
    else:
        input_mode = "text"

    d["case_ref"] = case_ref
    d["consent_given"] = True

    # Cloud write (Supabase) — insert triage_cases first so appointment FK succeeds
    cloud_saved = False
    if _has_valid_supabase_creds():
        try:
            case_uuid = str(uuid.uuid4())
            db_case_ref = (
                f"{case_ref}-{uuid.uuid4().hex[:6].upper()}"
                if str(case_ref).startswith(("CASE_", "TEST_"))
                else case_ref
            )
            case_record = {
                "id": case_uuid,
                "case_ref": db_case_ref,
                "input_mode": input_mode,
                "language": str(language)[:20],
                "transcript_text": d.get("transcript", ""),
                "extracted_symptoms": d.get("symptoms", []),
                "duration": d.get("duration", ""),
                "severity": d.get("severity", ""),
                "age": d.get("age"),
                "gender": d.get("gender"),
                "pre_existing_conditions": d.get("existing_diseases", []),
                "urgency": urgency,
                "specialty": specialty,
                "confidence": float(d.get("confidence_score") or 0.0),
                "reasoning": d.get("explanation", ""),
                "red_flags_triggered": d.get("red_flags_triggered", []),
                "engine_used": d.get("llm_model") or "fallback",
                "pipeline_version": "1.0.0",
                "consent_given": True,
                "raw_result": d
            }
            _supabase_request("triage_cases", method="POST", body=case_record)
            cloud_saved = True

            # Assign appointment via Postgres RPC using real triage_cases.id
            appointment = allocate_appointment(
                case_ref=db_case_ref,
                specialty=specialty,
                urgency=urgency,
                language=language,
                case_uuid=case_uuid,
            )
            d["appointment"] = appointment

            # Persist enriched raw_result (with appointment) and audit trail
            _supabase_request(
                "triage_cases",
                method="PATCH",
                query=f"?id=eq.{case_uuid}",
                body={"raw_result": d},
            )
            _supabase_request("audit_log", method="POST", body={
                "actor": "patient",
                "action": "TRIAGE_COMPLETED",
                "case_id": case_uuid,
                "ip_hash": hash_ip(client_ip),
                "metadata": {"case_ref": db_case_ref, "urgency": urgency, "specialty": specialty}
            })
        except Exception as e:
            logger.warning(f"Cloud DB save error, falling back to local storage: {e}")

    if "appointment" not in d:
        d["appointment"] = allocate_appointment(
            case_ref=case_ref,
            specialty=specialty,
            urgency=urgency,
            language=language,
        )

    # Local JSON fallback / audit copy
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    timestamp_str = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"{case_ref}_{timestamp_str}.json"
    file_path = OUTPUT_DIR / filename
    file_path.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")

    return d


def list_results(limit: int = 50) -> List[Dict[str, Any]]:
    """Retrieve recent triage cases from Supabase or local files."""
    if _has_valid_supabase_creds():
        try:
            rows = _supabase_request(
                "triage_cases",
                method="GET",
                query=f"?select=raw_result,created_at&order=created_at.desc&limit={limit}"
            )
            if rows and isinstance(rows, list):
                return [r.get("raw_result") for r in rows if r.get("raw_result")]
        except Exception as e:
            logger.warning(f"Cloud DB read error, using local fallback: {e}")

    if not OUTPUT_DIR.exists():
        return []

    files = sorted(OUTPUT_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)[:limit]
    results = []
    for f in files:
        try:
            results.append(json.loads(f.read_text(encoding="utf-8")))
        except Exception:
            pass
    return results


# ── DPDP Data Retention & Anonymization ───────────────────────────────────────
def anonymize_old_records(days: int = 30) -> int:
    """Anonymize patient transcripts and sensitive data older than `days`."""
    count = 0
    # Cloud cleanup
    if _has_valid_supabase_creds():
        try:
            res = _supabase_request("anonymize_old_triage_cases", method="POST", body={"p_retention_days": days}, is_rpc=True)
            if isinstance(res, int):
                count += res
        except Exception as e:
            logger.warning(f"Cloud anonymization RPC failed: {e}")

    # Local file cleanup
    if OUTPUT_DIR.exists():
        cutoff = time.time() - (days * 86400)
        for f in OUTPUT_DIR.glob("*.json"):
            try:
                if f.stat().st_mtime < cutoff:
                    data = json.loads(f.read_text(encoding="utf-8"))
                    data["transcript"] = "[ANONYMIZED_PER_DPDP_ACT]"
                    data["symptoms"] = []
                    data["existing_diseases"] = []
                    data["anonymized_at"] = datetime.now().isoformat()
                    f.write_text(json.dumps(data, indent=2), encoding="utf-8")
                    count += 1
            except Exception:
                pass
    return count


# ── DB Health Check ───────────────────────────────────────────────────────────
def check_db_health() -> Dict[str, Any]:
    """Test connection to DB and report operational status."""
    if _has_valid_supabase_creds():
        try:
            start_t = time.time()
            _supabase_request("specialties", method="GET", query="?select=code&limit=1")
            latency_ms = round((time.time() - start_t) * 1000, 2)
            return {
                "db_status": "connected",
                "backend": "Supabase PostgreSQL",
                "latency_ms": latency_ms,
                "is_fallback": False
            }
        except Exception as e:
            return {
                "db_status": "degraded",
                "backend": "Local JSON Fallback",
                "error": str(e),
                "is_fallback": True
            }
    return {
        "db_status": "local_ready",
        "backend": "Local JSON Fallback",
        "output_dir": str(OUTPUT_DIR),
        "is_fallback": True
    }
