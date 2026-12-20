-- 001_initial_schema.sql
-- VoiceTriage eSanjeevani PostgreSQL Schema
-- Migration 001: Initial Schema, Core Tables, Indexes & Functions

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. HOSPITALS
CREATE TABLE IF NOT EXISTS hospitals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    district TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. SPECIALTIES
CREATE TABLE IF NOT EXISTS specialties (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. URGENCY SLA CONFIGURATION
CREATE TABLE IF NOT EXISTS urgency_sla_config (
    id SERIAL PRIMARY KEY,
    urgency TEXT NOT NULL UNIQUE, -- RED / EMERGENCY, YELLOW / URGENT, GREEN / ROUTINE
    sla_minutes INTEGER NOT NULL,  -- RED: 30, YELLOW: 60, GREEN: 60
    emergency_callout BOOLEAN NOT NULL DEFAULT false,
    description TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. DOCTORS
CREATE TABLE IF NOT EXISTS doctors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    specialty_code TEXT NOT NULL REFERENCES specialties(code) ON DELETE RESTRICT,
    languages TEXT[] NOT NULL DEFAULT '{"Hindi", "English"}',
    is_available BOOLEAN NOT NULL DEFAULT true,
    shift_start TIME NOT NULL DEFAULT '08:00:00',
    shift_end TIME NOT NULL DEFAULT '20:00:00',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. STAFF USERS
CREATE TABLE IF NOT EXISTS staff_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE, -- Foreign reference to auth.users if Supabase Auth is enabled
    hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'doctor', 'operator')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. TRIAGE CASES
CREATE TABLE IF NOT EXISTS triage_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_ref TEXT NOT NULL UNIQUE, -- e.g. VT-2026-000123
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    input_mode TEXT NOT NULL CHECK (input_mode IN ('voice', 'text', 'demo')),
    language TEXT NOT NULL DEFAULT 'hi',
    transcript_text TEXT,
    extracted_symptoms JSONB NOT NULL DEFAULT '[]'::jsonb,
    duration TEXT,
    severity TEXT,
    age INTEGER,
    gender TEXT,
    pre_existing_conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
    urgency TEXT NOT NULL CHECK (urgency IN ('RED', 'YELLOW', 'GREEN', 'EMERGENCY', 'URGENT', 'ROUTINE')),
    specialty TEXT NOT NULL,
    confidence NUMERIC(4, 3) NOT NULL DEFAULT 0.0,
    reasoning TEXT,
    red_flags_triggered JSONB NOT NULL DEFAULT '[]'::jsonb,
    engine_used TEXT NOT NULL DEFAULT 'fallback',
    pipeline_version TEXT NOT NULL DEFAULT '1.0.0',
    consent_given BOOLEAN NOT NULL DEFAULT true,
    anonymized_at TIMESTAMPTZ,
    raw_result JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- 7. APPOINTMENTS
CREATE TABLE IF NOT EXISTS appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL UNIQUE REFERENCES triage_cases(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    slot_time TIMESTAMPTZ NOT NULL,
    sla_minutes INTEGER NOT NULL DEFAULT 60,
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_consult', 'completed', 'missed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. AUDIT LOG (DPDP Act 2023 compliant: strictly hashed IP, actor, action)
CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor TEXT NOT NULL DEFAULT 'anonymous',
    action TEXT NOT NULL,
    case_id UUID,
    ip_hash TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. DEMO CASES (Synthetic regional clinical cases)
CREATE TABLE IF NOT EXISTS demo_cases (
    id TEXT PRIMARY KEY,
    language TEXT NOT NULL,
    language_name TEXT NOT NULL,
    urgency TEXT NOT NULL,
    specialty TEXT NOT NULL,
    symptoms TEXT[] NOT NULL DEFAULT '{}',
    transcript TEXT NOT NULL,
    transcript_english TEXT,
    ground_truth JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── INDEXES ───────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_triage_cases_urgency_created 
    ON triage_cases (urgency, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_triage_cases_case_ref 
    ON triage_cases (case_ref);

CREATE INDEX IF NOT EXISTS idx_triage_cases_language 
    ON triage_cases (language);

CREATE INDEX IF NOT EXISTS idx_appointments_slot_time 
    ON appointments (slot_time);

CREATE INDEX IF NOT EXISTS idx_appointments_doctor_slot 
    ON appointments (doctor_id, slot_time);

CREATE INDEX IF NOT EXISTS idx_doctors_specialty_avail 
    ON doctors (specialty_code, is_available);

CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp 
    ON audit_log (timestamp DESC);


-- ── TRANSACTIONAL APPOINTMENT ASSIGNMENT FUNCTION ────────────────────────────
-- Automatically selects matching specialist or fallback general physician,
-- finds earliest non-colliding slot within urgency SLA, and locks row.
CREATE OR REPLACE FUNCTION assign_triage_appointment(
    p_case_id UUID,
    p_specialty TEXT,
    p_urgency TEXT,
    p_language TEXT DEFAULT 'hi'
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_sla INTEGER := 60;
    v_doctor_id UUID;
    v_doctor_name TEXT;
    v_doctor_specialty TEXT;
    v_hospital_name TEXT;
    v_slot_time TIMESTAMPTZ;
    v_appointment_id UUID;
    v_norm_urgency TEXT;
BEGIN
    -- Normalize urgency
    IF UPPER(p_urgency) IN ('RED', 'EMERGENCY') THEN
        v_norm_urgency := 'RED';
    ELSIF UPPER(p_urgency) IN ('YELLOW', 'URGENT') THEN
        v_norm_urgency := 'YELLOW';
    ELSE
        v_norm_urgency := 'GREEN';
    END IF;

    -- Lookup SLA minutes
    SELECT sla_minutes INTO v_sla
    FROM urgency_sla_config
    WHERE urgency = v_norm_urgency OR urgency = p_urgency
    LIMIT 1;

    IF v_sla IS NULL THEN
        v_sla := CASE WHEN v_norm_urgency = 'RED' THEN 30 ELSE 60 END;
    END IF;

    -- Doctor selection with row lock:
    -- Priority 1: Matching specialty, available, speaks patient language
    SELECT d.id, d.name, d.specialty_code, h.name
    INTO v_doctor_id, v_doctor_name, v_doctor_specialty, v_hospital_name
    FROM doctors d
    LEFT JOIN hospitals h ON d.hospital_id = h.id
    WHERE d.is_available = true
      AND d.specialty_code = p_specialty
      AND p_language = ANY(d.languages)
    ORDER BY d.created_at ASC
    LIMIT 1
    FOR UPDATE OF d SKIP LOCKED;

    -- Priority 2: Matching specialty, available (any language)
    IF v_doctor_id IS NULL THEN
        SELECT d.id, d.name, d.specialty_code, h.name
        INTO v_doctor_id, v_doctor_name, v_doctor_specialty, v_hospital_name
        FROM doctors d
        LEFT JOIN hospitals h ON d.hospital_id = h.id
        WHERE d.is_available = true
          AND d.specialty_code = p_specialty
        ORDER BY d.created_at ASC
        LIMIT 1
        FOR UPDATE OF d SKIP LOCKED;
    END IF;

    -- Priority 3: General Medicine fallback
    IF v_doctor_id IS NULL THEN
        SELECT d.id, d.name, d.specialty_code, h.name
        INTO v_doctor_id, v_doctor_name, v_doctor_specialty, v_hospital_name
        FROM doctors d
        LEFT JOIN hospitals h ON d.hospital_id = h.id
        WHERE d.is_available = true
          AND d.specialty_code = 'GeneralMedicine'
        ORDER BY d.created_at ASC
        LIMIT 1
        FOR UPDATE OF d SKIP LOCKED;
    END IF;

    -- Absolute fallback if no doctors in DB
    IF v_doctor_id IS NULL THEN
        SELECT d.id, d.name, d.specialty_code, h.name
        INTO v_doctor_id, v_doctor_name, v_doctor_specialty, v_hospital_name
        FROM doctors d
        LEFT JOIN hospitals h ON d.hospital_id = h.id
        WHERE d.is_available = true
        ORDER BY d.created_at ASC
        LIMIT 1
        FOR UPDATE OF d SKIP LOCKED;
    END IF;

    -- Calculate earliest available slot within SLA window
    v_slot_time := NOW() + (INTERVAL '1 minute' * LEAST(v_sla, 15));

    -- Check if doctor already has an appointment within 15 minutes of proposed slot
    WHILE EXISTS (
        SELECT 1 FROM appointments
        WHERE doctor_id = v_doctor_id
          AND status IN ('scheduled', 'in_consult')
          AND slot_time >= v_slot_time - INTERVAL '10 minutes'
          AND slot_time <= v_slot_time + INTERVAL '10 minutes'
    ) LOOP
        v_slot_time := v_slot_time + INTERVAL '15 minutes';
    END LOOP;

    -- Insert appointment record
    INSERT INTO appointments (
        case_id,
        doctor_id,
        slot_time,
        sla_minutes,
        status
    ) VALUES (
        p_case_id,
        v_doctor_id,
        v_slot_time,
        v_sla,
        'scheduled'
    )
    RETURNING id INTO v_appointment_id;

    RETURN jsonb_build_object(
        'appointment_id', v_appointment_id,
        'doctor_id', v_doctor_id,
        'doctor_name', COALESCE(v_doctor_name, 'On-Call Medical Officer'),
        'specialty', COALESCE(v_doctor_specialty, p_specialty),
        'hospital_name', COALESCE(v_hospital_name, 'eSanjeevani Teleconsultation Hub'),
        'slot_time', v_slot_time,
        'sla_minutes', v_sla
    );
END;
$$;


-- ── DATA RETENTION & ANONYMIZATION FUNCTION (DPDP Act 2023) ───────────────────
-- Auto-anonymizes cases older than p_retention_days (default 30)
CREATE OR REPLACE FUNCTION anonymize_old_triage_cases(
    p_retention_days INTEGER DEFAULT 30
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    UPDATE triage_cases
    SET transcript_text = '[ANONYMIZED_PER_DPDP_ACT]',
        extracted_symptoms = '[]'::jsonb,
        pre_existing_conditions = '[]'::jsonb,
        raw_result = jsonb_build_object(
            'case_id', case_ref,
            'urgency', urgency,
            'specialty', specialty,
            'anonymized', true
        ),
        anonymized_at = NOW()
    WHERE created_at < NOW() - (p_retention_days || ' days')::INTERVAL
      AND anonymized_at IS NULL;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;
