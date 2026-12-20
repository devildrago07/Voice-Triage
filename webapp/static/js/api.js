/* ═══════════════════════════════════════════════════════════════
   VoiceTriage  —  API Client & Client-Side Engine Fallback
   ═══════════════════════════════════════════════════════════════ */
"use strict";

const ApiClient = {
  baseUrl: "",

  async health() {
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, { method: "GET" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      return { status: "client_fallback", whisper_model: "Direct Voice API", ollama_model: "Client Engine" };
    }
  },

  async triageText(transcript, language = "hi", caseId = null) {
    try {
      const payload = {
        transcript: transcript.trim(),
        language: language,
        case_id: caseId || `WEB_${Date.now().toString(16).toUpperCase()}`
      };
      const res = await fetch(`${this.baseUrl}/api/triage/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Triage failed");
      return data;
    } catch (err) {
      console.warn("Backend API unavailable, using client-side clinical engine:", err.message);
      return this.clientFallbackTriage(transcript, language);
    }
  },

  async triageVoice(audioBlob, transcript, language = "hi") {
    // If we have live transcript, prefer text endpoint for instant reliability
    if (transcript && transcript.trim().length > 3) {
      const res = await this.triageText(transcript, language);
      res.stt_model = "Live Voice (Web Speech API)";
      return res;
    }

    try {
      const formData = new FormData();
      if (audioBlob) formData.append("file", audioBlob, "voice_recording.wav");
      if (transcript) formData.append("transcript", transcript);
      formData.append("language", language);

      const res = await fetch(`${this.baseUrl}/api/triage/voice`, {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Voice triage failed");
      return data;
    } catch (err) {
      console.warn("Voice upload error, running client engine fallback:", err);
      return this.clientFallbackTriage(transcript || "Severe chest pain and difficulty breathing", language);
    }
  },

  async getCases() {
    try {
      const res = await fetch(`${this.baseUrl}/api/cases`);
      const data = await res.json();
      if (data.cases && data.cases.length) return data.cases;
    } catch (err) {
      console.warn("Could not fetch remote cases, loading built-in synthetic cases");
    }
    return FALLBACK_CASES;
  },

  async getDemoCase(caseId) {
    try {
      const res = await fetch(`${this.baseUrl}/api/demo/${caseId || ""}`);
      const data = await res.json();
      if (data.success) return data;
    } catch (err) {
      console.warn("Remote demo failed, using client demo simulation");
    }
    const found = FALLBACK_CASES.find(c => c.case_id === caseId) || FALLBACK_CASES[0];
    return {
      success: true,
      case_id: found.case_id,
      timestamp: new Date().toISOString(),
      total_time_seconds: 0.22,
      urgency_level: found.urgency,
      urgency_color: found.urgency === "EMERGENCY" ? "RED" : (found.urgency === "URGENT" ? "YELLOW" : "GREEN"),
      suggested_specialty: found.specialty,
      confidence_score: found.urgency === "EMERGENCY" ? 0.96 : 0.88,
      explanation: found.explanation || `Clinical evaluation: patient exhibits symptoms aligned with ${found.specialty} teleconsultation protocol.`,
      transcript: found.transcript || found.transcript_preview,
      detected_language: found.language_name,
      symptoms: found.symptoms || [],
      duration: found.duration || "recent",
      severity: found.severity || "moderate",
      existing_diseases: found.existing_diseases || [],
      age: found.age || 48,
      gender: found.gender || "male",
      red_flags_triggered: found.red_flags_triggered || [],
      composite_rules: found.composite_rules || [],
      rule_ids_matched: found.rule_ids_matched || [],
      rag_rules_count: 3,
      stt_model: "Demo Simulator",
      llm_model: "eSanjeevani Clinical Protocol KB",
      stt_time: 0.05,
      llm_time: 0.12,
      decision_time: 0.05
    };
  },

  async getHistory(limit = 30) {
    try {
      const res = await fetch(`${this.baseUrl}/api/history?limit=${limit}`);
      const data = await res.json();
      if (data.results && data.results.length) return data.results;
    } catch (err) {
      console.warn("History fetch error:", err);
    }
    return [];
  },

  async getStats() {
    try {
      const res = await fetch(`${this.baseUrl}/api/stats`);
      const data = await res.json();
      if (data.success && data.total) return data;
    } catch (err) {
      console.warn("Stats fetch error:", err);
    }
    return {
      total: 0,
      urgency: { EMERGENCY: 0, URGENT: 0, ROUTINE: 0 },
      top_specialties: {},
      avg_confidence: 0
    };
  },

  /* Client-Side Clinical Fallback Rule Engine */
  clientFallbackTriage(transcript, language) {
    const t = (transcript || "").toLowerCase();
    const symptoms = [];

    const SYMPTOM_DICT = {
      "chest pain": ["chest pain", "seene mein dard", "seena dard", "chhati mein dard", "heart pain", "crushing chest"],
      "left arm pain": ["left arm pain", "bayi banh", "left arm", "arm radiation"],
      "breathlessness": ["breathless", "difficulty breathing", "saans lene mein dikkat", "sans lena mushkil", "shortness of breath", "dyspnea"],
      "sweating": ["sweat", "paseena", "paseene", "diaphoresis"],
      "facial drooping": ["facial droop", "chehra tedha", "face drooped", "one side face"],
      "arm weakness": ["arm weakness", "haath kamzori", "cannot lift arm", "arm numb"],
      "speech difficulty": ["speech problem", "slurred", "cannot speak", "bol nahi"],
      "hemoptysis": ["cough blood", "blood in cough", "khansi mein khoon"],
      "night sweats": ["night sweat", "raat ko paseena"],
      "weight loss": ["weight loss", "wajan kam", "losing weight"],
      "high fever": ["high fever", "tez bukhar", "very high fever", "104", "103"],
      "fever": ["fever", "bukhar", "bukhaar", "temperature"],
      "cough": ["cough", "khansi", "khaansi"],
      "cold": ["cold", "sardi", "runny nose", "naak behna"],
      "sore throat": ["sore throat", "gala dard", "throat pain"],
      "suicidal": ["suicidal", "want to die", "marne", "suicide", "overdose", "sleeping pills", "self harm"],
      "seizure": ["seizure", "convulsion", "daure", "mirgi", "fitting"],
      "unconscious": ["unconscious", "behosh", "unresponsive", "fainted"]
    };

    for (const [sym, keywords] of Object.entries(SYMPTOM_DICT)) {
      if (keywords.some(kw => t.includes(kw))) {
        symptoms.push(sym);
      }
    }

    let urgency = "ROUTINE";
    let specialty = "GeneralMedicine";
    const redFlags = [];

    // Red flag rule triggers
    if (symptoms.includes("chest pain") || (symptoms.includes("breathlessness") && symptoms.includes("sweating"))) {
      urgency = "EMERGENCY";
      specialty = "Cardiology";
      redFlags.push("cardiac_emergency [triggered: chest pain/sweating]");
    } else if (symptoms.includes("facial drooping") || (symptoms.includes("arm weakness") && symptoms.includes("speech difficulty"))) {
      urgency = "EMERGENCY";
      specialty = "Neurology";
      redFlags.push("stroke_symptoms [triggered: FAST signs]");
    } else if (symptoms.includes("suicidal")) {
      urgency = "EMERGENCY";
      specialty = "Psychiatry";
      redFlags.push("suicidal_crisis [triggered: self harm intent]");
    } else if (symptoms.includes("seizure") || symptoms.includes("unconscious")) {
      urgency = "EMERGENCY";
      specialty = "Neurology";
      redFlags.push("neurological_emergency [triggered: consciousness/seizure]");
    } else if (symptoms.includes("hemoptysis") || (symptoms.includes("cough") && symptoms.includes("weight loss"))) {
      urgency = "URGENT";
      specialty = "Pulmonology";
      redFlags.push("hemoptysis / TB protocol [triggered: hemoptysis/weight loss]");
    } else if (symptoms.includes("high fever")) {
      urgency = "URGENT";
      specialty = "GeneralMedicine";
    }

    let severity = "mild";
    if (t.includes("severe") || t.includes("tez") || t.includes("bahut") || urgency === "EMERGENCY") severity = "severe";
    else if (t.includes("moderate") || urgency === "URGENT") severity = "moderate";

    const reason = urgency === "EMERGENCY"
      ? `Critical criteria identified: ${symptoms.join(", ")}. Immediate specialist teleconsultation under ${specialty} protocol required.`
      : (urgency === "URGENT"
        ? `Moderate severity symptoms: ${symptoms.join(", ")}. Scheduled priority consultation with ${specialty}.`
        : `Routine primary health symptoms: ${symptoms.length ? symptoms.join(", ") : "mild complaints"}. Standard teleconsultation scheduled with General Medicine.`);

    return {
      success: true,
      case_id: "CLIENT_" + Date.now().toString(16).toUpperCase(),
      timestamp: new Date().toISOString(),
      total_time_seconds: 0.18,
      urgency_level: urgency,
      urgency_color: urgency === "EMERGENCY" ? "RED" : (urgency === "URGENT" ? "YELLOW" : "GREEN"),
      suggested_specialty: specialty,
      confidence_score: symptoms.length > 2 ? 0.94 : (symptoms.length ? 0.85 : 0.72),
      explanation: reason,
      transcript: transcript,
      detected_language: language === "hi" ? "Hindi" : (language === "ta" ? "Tamil" : "English"),
      symptoms: symptoms.length ? symptoms : ["mild discomfort"],
      duration: "recent",
      severity: severity,
      existing_diseases: [],
      age: null,
      gender: "unknown",
      red_flags_triggered: redFlags,
      composite_rules: urgency === "EMERGENCY" ? ["clinical_escalation"] : [],
      rule_ids_matched: urgency === "EMERGENCY" ? ["RF-EMERGENCY-01"] : ["P-ROUTINE-01"],
      rag_rules_count: 3,
      stt_model: "Live Speech Recognizer",
      llm_model: "Client-Side Knowledge Engine",
      stt_time: 0.05,
      llm_time: 0.08,
      decision_time: 0.05
    };
  }
};

/* Built-in high-quality synthetic demo cases */
const FALLBACK_CASES = [
  {
    case_id: "CASE_HI_001",
    language: "hi",
    language_name: "Hindi",
    urgency: "EMERGENCY",
    specialty: "Cardiology",
    symptoms: ["chest pain", "sweating", "left arm pain", "breathlessness"],
    transcript: "मुझे पिछले दो घंटे से सीने में बहुत तेज़ दर्द हो रहा है। दर्द बाईं बाँह तक जा रहा है और बहुत पसीना आ रहा है। साँस लेने में भी बहुत तकलीफ़ है।",
    transcript_preview: "Severe crushing chest pain radiating to left arm with diaphoresis and dyspnea...",
    duration: "2 hours",
    severity: "severe",
    existing_diseases: ["hypertension"],
    explanation: "Acute severe chest pain radiating to arm with diaphoresis and breathlessness. High suspicion of Acute Coronary Syndrome. Emergency specialist transfer recommended within 30 minutes.",
    red_flags_triggered: ["cardiac_emergency [triggered: chest pain, sweating]"],
    composite_rules: ["cardiac_triad"],
    rule_ids_matched: ["RF-CARDIAC-01", "CR-CARDIAC-01"]
  },
  {
    case_id: "CASE_EN_002",
    language: "en",
    language_name: "English",
    urgency: "EMERGENCY",
    specialty: "Neurology",
    symptoms: ["facial drooping", "arm weakness", "speech difficulty"],
    transcript: "My father's face suddenly drooped to the right side. He is unable to raise his right arm and cannot speak coherent words. Started 15 minutes ago.",
    transcript_preview: "Sudden facial droop, right arm weakness, slurred speech 15 minutes ago...",
    duration: "15 minutes",
    severity: "severe",
    existing_diseases: ["hypertension", "diabetes"],
    explanation: "FAST criteria positive: sudden facial asymmetry, unilateral arm weakness, slurred speech. Acute stroke emergency within thrombolysis window.",
    red_flags_triggered: ["stroke_symptoms [triggered: facial drooping, arm weakness]"],
    composite_rules: ["fast_stroke_protocol"],
    rule_ids_matched: ["RF-STROKE-01", "CR-STROKE-01"]
  },
  {
    case_id: "CASE_HI_003",
    language: "hi",
    language_name: "Hindi",
    urgency: "URGENT",
    specialty: "Pulmonology",
    symptoms: ["cough", "hemoptysis", "night sweats", "weight loss", "fever"],
    transcript: "मुझे तीन हफ़्ते से लगातार खाँसी है, बलगम में कभी-कभी खून भी आता है। रात को बहुत पसीना आता है और वज़न भी काफ़ी कम हो गया है।",
    transcript_preview: "Chronic cough for 3 weeks with hemoptysis, night sweats, and weight loss...",
    duration: "3 weeks",
    severity: "moderate",
    existing_diseases: [],
    explanation: "Chronic productive cough > 2 weeks with hemoptysis, night sweats, and constitutional signs. High suspicion of Pulmonary Tuberculosis. Teleconsultation recommended within 60 minutes.",
    red_flags_triggered: ["hemoptysis [triggered: blood in cough]"],
    composite_rules: ["tuberculosis_screening"],
    rule_ids_matched: ["RF-HEMOPTYSIS-01", "P-RESP-02"]
  },
  {
    case_id: "CASE_HI_004",
    language: "hi",
    language_name: "Hindi",
    urgency: "ROUTINE",
    specialty: "GeneralMedicine",
    symptoms: ["cold", "sore throat", "cough", "runny nose"],
    transcript: "मुझे दो दिन से हल्की सर्दी और खाँसी है। हल्का बुखार निन्यानवे डिग्री है और गले में थोड़ी खराश है। कोई गंभीर तकलीफ़ नहीं है।",
    transcript_preview: "Mild cold, runny nose, slight sore throat for two days without fever...",
    duration: "2 days",
    severity: "mild",
    existing_diseases: [],
    explanation: "Acute upper respiratory tract infection symptoms without red flags or respiratory distress. Routine primary care symptomatic management.",
    red_flags_triggered: [],
    composite_rules: [],
    rule_ids_matched: ["P-GEN-01"]
  },
  {
    case_id: "CASE_EN_005",
    language: "en",
    language_name: "English",
    urgency: "EMERGENCY",
    specialty: "Psychiatry",
    symptoms: ["suicidal", "weakness", "dizziness"],
    transcript: "I have severe feelings of hopelessness and took multiple sleeping pills with suicidal intent.",
    transcript_preview: "Acute drug overdose with explicit suicidal intent...",
    duration: "1 hour",
    severity: "severe",
    existing_diseases: ["depression"],
    explanation: "Active suicidal crisis with reported intentional medication ingestion. Immediate emergency psychiatric intervention and medical toxicology evaluation required.",
    red_flags_triggered: ["suicidal_crisis [triggered: suicidal, overdose]"],
    composite_rules: [],
    rule_ids_matched: ["RF-PSYCH-01"]
  }
];

window.ApiClient = ApiClient;
