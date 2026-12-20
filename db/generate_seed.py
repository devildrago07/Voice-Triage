# db/generate_seed.py
import json
from pathlib import Path

ROOT = Path(__file__).parent.parent
hi_file = ROOT / "data" / "synthetic_transcripts" / "cases_hindi.json"
reg_file = ROOT / "data" / "synthetic_transcripts" / "cases_regional.json"

sql_lines = [
    "-- 003_seed_data.sql",
    "-- VoiceTriage eSanjeevani Seed Data",
    "-- Migration 003: Hospitals, Specialties, Doctors, Urgency SLAs, and Synthetic Regional Cases",
    "",
    "-- 1. HOSPITALS",
    """INSERT INTO hospitals (id, name, city, state, district) VALUES
('a0000000-0000-0000-0000-000000000001', 'All India Institute of Medical Sciences (AIIMS)', 'New Delhi', 'Delhi', 'New Delhi'),
('a0000000-0000-0000-0000-000000000002', 'King Edward Memorial Hospital (KEM)', 'Mumbai', 'Maharashtra', 'Mumbai City'),
('a0000000-0000-0000-0000-000000000003', 'Rajiv Gandhi Government General Hospital', 'Chennai', 'Tamil Nadu', 'Chennai'),
('a0000000-0000-0000-0000-000000000004', 'Nizam Institute of Medical Sciences', 'Hyderabad', 'Telangana', 'Hyderabad'),
('a0000000-0000-0000-0000-000000000005', 'IPGMER and SSKM Hospital', 'Kolkata', 'West Bengal', 'Kolkata')
ON CONFLICT (id) DO NOTHING;
""",
    "-- 2. SPECIALTIES",
    """INSERT INTO specialties (code, name, description) VALUES
('Cardiology', 'Cardiology', 'Heart and cardiovascular conditions'),
('Pulmonology', 'Pulmonology', 'Respiratory system and lungs'),
('Neurology', 'Neurology', 'Brain, spinal cord, and nerves'),
('GeneralMedicine', 'General Medicine', 'Internal medicine and primary triage'),
('Orthopedics', 'Orthopedics', 'Bones, joints, and muscular system'),
('Pediatrics', 'Pediatrics', 'Infant and child healthcare'),
('Dermatology', 'Dermatology', 'Skin, hair, and nail conditions'),
('Gastroenterology', 'Gastroenterology', 'Digestive tract and abdominal organs'),
('ENT', 'ENT', 'Ear, nose, and throat conditions')
ON CONFLICT (code) DO NOTHING;
""",
    "-- 3. URGENCY SLA CONFIGURATION",
    """INSERT INTO urgency_sla_config (urgency, sla_minutes, emergency_callout, description) VALUES
('RED', 30, true, 'Immediate emergency appointment with specialist within 30 min. Call 108/112.'),
('EMERGENCY', 30, true, 'Immediate emergency appointment with specialist within 30 min. Call 108/112.'),
('YELLOW', 60, false, 'Urgent clinical evaluation within 60 minutes.'),
('URGENT', 60, false, 'Urgent clinical evaluation within 60 minutes.'),
('GREEN', 60, false, 'Routine consultation window within 60 minutes.'),
('ROUTINE', 60, false, 'Routine consultation window within 60 minutes.')
ON CONFLICT (urgency) DO UPDATE SET
  sla_minutes = EXCLUDED.sla_minutes,
  emergency_callout = EXCLUDED.emergency_callout,
  description = EXCLUDED.description;
""",
    "-- 4. DOCTORS",
    """INSERT INTO doctors (id, hospital_id, name, specialty_code, languages, is_available, shift_start, shift_end) VALUES
('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Dr. Rajesh Sharma', 'Cardiology', ARRAY['Hindi', 'English'], true, '08:00:00', '20:00:00'),
('d0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Dr. Priya Deshmukh', 'Pulmonology', ARRAY['Hindi', 'Marathi', 'English'], true, '08:00:00', '20:00:00'),
('d0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Dr. Ananya Roy', 'Neurology', ARRAY['Bengali', 'Hindi', 'English'], true, '08:00:00', '20:00:00'),
('d0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000003', 'Dr. Karthik Sundaram', 'GeneralMedicine', ARRAY['Tamil', 'English'], true, '08:00:00', '20:00:00'),
('d0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000004', 'Dr. Venkat Rao', 'GeneralMedicine', ARRAY['Telugu', 'English', 'Hindi'], true, '08:00:00', '20:00:00'),
('d0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'Dr. Sunita Verma', 'Pediatrics', ARRAY['Hindi', 'English'], true, '08:00:00', '20:00:00'),
('d0000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000002', 'Dr. Amit Joshi', 'Orthopedics', ARRAY['Marathi', 'Hindi', 'English'], true, '08:00:00', '20:00:00'),
('d0000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000005', 'Dr. Debabrata Banerjee', 'Gastroenterology', ARRAY['Bengali', 'English', 'Hindi'], true, '08:00:00', '20:00:00')
ON CONFLICT (id) DO NOTHING;
""",
    "-- 5. DEMO CASES",
]

demo_inserts = []
all_cases = []
for p in [hi_file, reg_file]:
    if p.exists():
        d = json.loads(p.read_text(encoding="utf-8"))
        all_cases.extend(d.get("cases", []))

for c in all_cases:
    cid = c["case_id"]
    lang = c.get("language", "hi")
    lang_name = c.get("language_name", "Hindi")
    gt = c.get("ground_truth", {})
    urgency = gt.get("urgency", "ROUTINE")
    specialty = gt.get("specialty", "GeneralMedicine")
    symptoms = gt.get("symptoms", [])
    transcript = c.get("transcript", "").replace("'", "''")
    transcript_en = c.get("transcript_english", "").replace("'", "''")
    gt_json = json.dumps(gt, ensure_ascii=False).replace("'", "''")

    escaped_syms = [f"'{s.replace('\'', '\'\'')}'" for s in symptoms]
    sym_array = f"ARRAY[{', '.join(escaped_syms)}]" if escaped_syms else "ARRAY[]::text[]"

    demo_inserts.append(
        f"('{cid}', '{lang}', '{lang_name}', '{urgency}', '{specialty}', {sym_array}, '{transcript}', '{transcript_en}', '{gt_json}'::jsonb)"
    )

if demo_inserts:
    sql_lines.append(
        "INSERT INTO demo_cases (id, language, language_name, urgency, specialty, symptoms, transcript, transcript_english, ground_truth) VALUES"
    )
    sql_lines.append(",\n".join(demo_inserts))
    sql_lines.append("ON CONFLICT (id) DO UPDATE SET")
    sql_lines.append("  language = EXCLUDED.language,")
    sql_lines.append("  language_name = EXCLUDED.language_name,")
    sql_lines.append("  urgency = EXCLUDED.urgency,")
    sql_lines.append("  specialty = EXCLUDED.specialty,")
    sql_lines.append("  symptoms = EXCLUDED.symptoms,")
    sql_lines.append("  transcript = EXCLUDED.transcript,")
    sql_lines.append("  transcript_english = EXCLUDED.transcript_english,")
    sql_lines.append("  ground_truth = EXCLUDED.ground_truth;")

out_file = ROOT / "db" / "migrations" / "003_seed_data.sql"
out_file.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")
print(f"Generated {out_file} with {len(demo_inserts)} demo cases.")
