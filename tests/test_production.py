# tests/test_production.py
import sys
import json
from pathlib import Path
from datetime import datetime, timezone, timedelta

# Ensure project root is on sys.path
PROJECT_ROOT = Path(__file__).parent.parent.resolve()
sys.path.insert(0, str(PROJECT_ROOT))

def test_production_readiness():
    print("=== 1. VERIFYING SQL MIGRATIONS ===")
    for m in ["001_initial_schema.sql", "002_rls_policies.sql", "003_seed_data.sql"]:
        p = Path(__file__).parent.parent / "db" / "migrations" / m
        assert p.exists(), f"Missing migration {m}"
        content = p.read_text(encoding="utf-8")
        assert len(content) > 100, f"Migration {m} too small"
        print(f"  [PASS] {m} ({len(content)} bytes)")

    print("\n=== 2. VERIFYING STORAGE & SLA ALLOCATION ===")
    import storage

    # Case A: Emergency (Red)
    res_red = storage.save_result({
        "case_id": "TEST_RED_001",
        "urgency_level": "EMERGENCY",
        "suggested_specialty": "Cardiology",
        "confidence_score": 0.95,
        "transcript": "Seene mein tez dard ho raha hai",
        "detected_language": "hi"
    }, client_ip="203.0.113.195")

    apt_red = res_red["appointment"]
    print("  Red Appointment:", apt_red["doctor_name"], "|", apt_red["specialty"], "| SLA:", apt_red["sla_minutes"])
    assert apt_red["sla_minutes"] == 30
    assert apt_red["urgency"] == "RED"
    assert apt_red["emergency_callout"] is True

    # Case B: Moderate (Yellow)
    res_yel = storage.save_result({
        "case_id": "TEST_YEL_001",
        "urgency_level": "URGENT",
        "suggested_specialty": "Pulmonology",
        "confidence_score": 0.85,
        "transcript": "Khaasi aur saans lene mein takleef",
        "detected_language": "hi"
    }, client_ip="203.0.113.196")
    apt_yel = res_yel["appointment"]
    print("  Yellow Appointment:", apt_yel["doctor_name"], "|", apt_yel["specialty"], "| SLA:", apt_yel["sla_minutes"])
    assert apt_yel["sla_minutes"] == 60
    assert apt_yel["urgency"] == "YELLOW"
    assert apt_yel["emergency_callout"] is False

    # Case C: Collision avoidance check (2nd Cardiology Emergency)
    res_red_2 = storage.save_result({
        "case_id": "TEST_RED_002",
        "urgency_level": "EMERGENCY",
        "suggested_specialty": "Cardiology",
        "confidence_score": 0.95,
        "transcript": "Chest pressure and pain again",
        "detected_language": "en"
    }, client_ip="203.0.113.197")
    apt_red_2 = res_red_2["appointment"]
    print("  Collision Check Slot 1:", apt_red["slot_time"])
    print("  Collision Check Slot 2:", apt_red_2["slot_time"])
    assert apt_red["slot_time"] != apt_red_2["slot_time"], "Slots must not collide!"
    print("  [PASS] Appointments allocated with non-colliding slots!")

    print("\n=== 3. VERIFYING DPDP ACT IP HASHING & ANONYMIZATION ===")
    ip1_hash = storage.hash_ip("203.0.113.195")
    ip2_hash = storage.hash_ip("203.0.113.195")
    assert ip1_hash == ip2_hash
    assert "203.0.113" not in ip1_hash
    print("  Hashed IP (Salted SHA-256):", ip1_hash)
    anon_count = storage.anonymize_old_records(days=30)
    print("  Anonymized records:", anon_count)
    print("  [PASS] DPDP Act helpers verified.")

    print("\n=== 4. VERIFYING FLASK API ROUTES & SECURITY ===")
    from webapp.app import app
    client = app.test_client()

    # Health
    h = client.get("/api/health")
    assert h.status_code == 200
    print("  /api/health:", json.loads(h.data))

    # Cases
    c = client.get("/api/cases")
    assert c.status_code == 200
    cases_data = json.loads(c.data)
    print("  /api/cases count:", cases_data.get("count"))
    assert cases_data.get("count", 0) > 0

    # Demo
    d = client.get("/api/demo/CASE_HI_001")
    assert d.status_code == 200
    demo_data = json.loads(d.data)
    print("  /api/demo/CASE_HI_001 urgency:", demo_data.get("urgency_level"), "| Appointment:", demo_data.get("appointment", {}).get("doctor_name"))
    assert demo_data.get("appointment") is not None

    # Security headers check
    sec = client.get("/")
    assert sec.status_code == 200
    assert sec.headers.get("X-Frame-Options") == "SAMEORIGIN"
    assert sec.headers.get("X-Content-Type-Options") == "nosniff"
    assert "Content-Security-Policy" in sec.headers
    print("  [PASS] Security headers present on responses!")

    print("\n>>> ALL 4 VERIFICATION SUITES PASSED COMPLETELY! <<<")

if __name__ == "__main__":
    test_production_readiness()
