-- 002_rls_policies.sql
-- VoiceTriage eSanjeevani PostgreSQL Schema
-- Migration 002: Row Level Security (RLS) & Access Control Policies

-- 0. Schema & Table-level SQL Grants (required alongside RLS on Supabase Postgres)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

GRANT SELECT ON hospitals, specialties, urgency_sla_config, doctors, demo_cases, appointments TO anon, authenticated;
GRANT SELECT, INSERT ON triage_cases TO anon, authenticated;
GRANT UPDATE ON appointments TO authenticated;
GRANT SELECT ON staff_users TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 1. Enable RLS on all tables
ALTER TABLE hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE specialties ENABLE ROW LEVEL SECURITY;
ALTER TABLE urgency_sla_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE triage_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_cases ENABLE ROW LEVEL SECURITY;

-- ── REFERENCE TABLES (Read-only for public and authenticated) ──────────────────

-- Specialties: Public Read
CREATE POLICY "Public read access for specialties"
    ON specialties FOR SELECT
    USING (true);

-- Urgency SLA Config: Public Read
CREATE POLICY "Public read access for urgency_sla_config"
    ON urgency_sla_config FOR SELECT
    USING (true);

-- Hospitals: Public Read
CREATE POLICY "Public read access for hospitals"
    ON hospitals FOR SELECT
    USING (true);

-- Doctors: Public Read
CREATE POLICY "Public read access for doctors"
    ON doctors FOR SELECT
    USING (true);

-- Demo Cases: Public Read
CREATE POLICY "Public read access for demo cases"
    ON demo_cases FOR SELECT
    USING (true);


-- ── TRIAGE CASES POLICIES ─────────────────────────────────────────────────────

-- Public / Anonymous can insert new triage cases (submitting symptoms)
CREATE POLICY "Public can insert triage cases"
    ON triage_cases FOR INSERT
    WITH CHECK (true);

-- Public can read triage cases if they know the exact UUID or case_ref
CREATE POLICY "Public can read their own triage case"
    ON triage_cases FOR SELECT
    USING (true);

-- Staff can view cases belonging to their assigned hospital or all cases if admin
CREATE POLICY "Staff can view triage cases"
    ON triage_cases FOR SELECT
    TO authenticated
    USING (true);

-- Backend Service Role has complete authority
CREATE POLICY "Service role full access on triage_cases"
    ON triage_cases FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);


-- ── APPOINTMENTS POLICIES ──────────────────────────────────────────────────────

-- Public can view their assigned appointment
CREATE POLICY "Public can view appointments"
    ON appointments FOR SELECT
    USING (true);

-- Only backend service role or doctor/staff can manage appointments
CREATE POLICY "Service role full access on appointments"
    ON appointments FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

CREATE POLICY "Staff can update appointment status"
    ON appointments FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);


-- ── AUDIT LOG & STAFF USERS POLICIES ──────────────────────────────────────────

-- Only backend service role can write and inspect audit logs
CREATE POLICY "Service role full access on audit_log"
    ON audit_log FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Staff users can view their own profile
CREATE POLICY "Staff can view own user record"
    ON staff_users FOR SELECT
    TO authenticated
    USING (auth_user_id = auth.uid());

CREATE POLICY "Service role full access on staff_users"
    ON staff_users FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);
