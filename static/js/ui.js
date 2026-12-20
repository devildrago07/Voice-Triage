/* ═══════════════════════════════════════════════════════════════
   VoiceTriage  —  UI Orchestration, Appointments & Renderers
   ═══════════════════════════════════════════════════════════════ */
"use strict";

/* Central Triage Configuration Constants */
const TRIAGE_CONFIG = {
  APPOINTMENT_WINDOWS: {
    EMERGENCY: 30, // Doctor slot within 30 mins
    URGENT: 60,    // Doctor slot within 60 mins
    ROUTINE: 60    // Doctor slot within 60 mins
  },
  PLACEHOLDER_DOCTORS: {
    Cardiology: { name: "Dr. Ananya Sharma", reg: "MCI-48921", exp: "14 yrs", avatar: "AS" },
    Neurology: { name: "Dr. Rajesh Kulkarni", reg: "MCI-31204", exp: "18 yrs", avatar: "RK" },
    Pulmonology: { name: "Dr. Priyadarshini Sen", reg: "MCI-55102", exp: "11 yrs", avatar: "PS" },
    Psychiatry: { name: "Dr. Vikramaditya Rao", reg: "MCI-62910", exp: "16 yrs", avatar: "VR" },
    GeneralMedicine: { name: "Dr. Meenakshi Sundaram", reg: "MCI-40192", exp: "12 yrs", avatar: "MS" },
    Emergency: { name: "Dr. Kabir Varma (ER Lead)", reg: "MCI-28490", exp: "15 yrs", avatar: "KV" }
  }
};

class UIManager {
  constructor() {
    this.countdownTimer = null;
    this.targetSlotTime = null;
    this.initTheme();
    this.initFontScale();
  }

  initTheme() {
    const savedTheme = localStorage.getItem("voicetriage_theme") || "light";
    this.setTheme(savedTheme);
  }

  setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("voicetriage_theme", theme);
    const themeBtn = document.getElementById("themeToggleBtn");
    if (themeBtn) {
      themeBtn.innerHTML = theme === "dark" ? "☀️" : "🌙";
      themeBtn.setAttribute("title", theme === "dark" ? "Switch to Warm Light Mode" : "Switch to Control Room Dark Mode");
    }
    // Redraw waveform ribbon if idle
    if (window.AudioEngine && !window.AudioEngine.isRecording) {
      window.AudioEngine.startIdleAnimation();
    }
  }

  toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    this.setTheme(current === "dark" ? "light" : "dark");
  }

  initFontScale() {
    const savedScale = localStorage.getItem("voicetriage_font_scale") || "normal";
    this.setFontScale(savedScale);
  }

  setFontScale(scale) {
    document.body.classList.remove("font-scale-lg", "font-scale-xl");
    if (scale === "lg") document.body.classList.add("font-scale-lg");
    if (scale === "xl") document.body.classList.add("font-scale-xl");
    localStorage.setItem("voicetriage_font_scale", scale);
  }

  cycleFontScale() {
    const current = localStorage.getItem("voicetriage_font_scale") || "normal";
    const next = current === "normal" ? "lg" : (current === "lg" ? "xl" : "normal");
    this.setFontScale(next);
    this.toast(`Font size: ${next.toUpperCase()}`);
  }

  setPipelineProgress(stepIndex) {
    // stepIndex: 1 to 5
    const steps = document.querySelectorAll(".pipeline-step-item");
    steps.forEach((el, idx) => {
      el.classList.remove("active", "done");
      if (idx + 1 < stepIndex) {
        el.classList.add("done");
      } else if (idx + 1 === stepIndex) {
        el.classList.add("active");
      }
    });
  }

  resetPipeline() {
    document.querySelectorAll(".pipeline-step-item").forEach(el => el.classList.remove("active", "done"));
  }

  toast(message, duration = 3000) {
    const el = document.getElementById("toastNotice");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => el.classList.remove("show"), duration);
  }

  renderTriageResult(data) {
    const emptyState = document.getElementById("resultEmptyState");
    const contentView = document.getElementById("resultContentView");
    if (emptyState) emptyState.style.display = "none";
    if (contentView) {
      contentView.classList.add("active");
      contentView.style.display = "flex";
    }

    const urgency = data.urgency_level || "ROUTINE";
    const specialty = data.suggested_specialty || "GeneralMedicine";

    // Urgency Banner Styling
    const banner = document.getElementById("urgencyBadgeBanner");
    if (banner) {
      banner.className = `urgency-badge-banner ${urgency}`;
    }

    const titleEl = document.getElementById("urgencyTitleText");
    const subDeptEl = document.getElementById("urgencySubDept");
    const iconEmblem = document.getElementById("urgencyIconEmblem");

    const urgencyLabels = {
      EMERGENCY: { title: "EMERGENCY (P1)", icon: "⚠️", dept: `${specialty} · Immediate Care` },
      URGENT: { title: "URGENT (P2)", icon: "⏱️", dept: `${specialty} · Priority Queue` },
      ROUTINE: { title: "ROUTINE (P3)", icon: "🩺", dept: `${specialty} · Scheduled Consult` }
    };
    const info = urgencyLabels[urgency] || urgencyLabels.ROUTINE;

    if (titleEl) titleEl.textContent = info.title;
    if (subDeptEl) subDeptEl.textContent = info.dept;
    if (iconEmblem) iconEmblem.textContent = info.icon;

    // Emergency 108 banner
    const alert108 = document.getElementById("emergencyCallAlert");
    if (alert108) {
      if (urgency === "EMERGENCY") alert108.classList.add("visible");
      else alert108.classList.remove("visible");
    }

    // Appointment Doctor Assignment & Live Countdown
    this.assignDoctorAndSlot(urgency, specialty);

    // Symptoms list
    const symptomsBox = document.getElementById("symptomsBadgesBox");
    if (symptomsBox) {
      symptomsBox.innerHTML = (data.symptoms || [])
        .map(s => `<span class="badge-symptom">🔍 ${this.esc(s)}</span>`)
        .join("") || `<span style="color:var(--text-muted)">None detected</span>`;
    }

    // Reasoning
    const reasoningEl = document.getElementById("clinicalReasoningText");
    if (reasoningEl) {
      reasoningEl.textContent = data.explanation || "Patient symptoms analyzed against teleconsultation protocol.";
    }

    // Metrics
    const confEl = document.getElementById("confidenceScoreText");
    if (confEl) {
      confEl.textContent = `${Math.round((data.confidence_score || 0.85) * 100)}%`;
    }

    const durationEl = document.getElementById("reportedDurationText");
    if (durationEl) durationEl.textContent = data.duration || "Reported recently";

    const severityEl = document.getElementById("reportedSeverityText");
    if (severityEl) severityEl.textContent = (data.severity || "mild").toUpperCase();

    // Scroll smoothly to output
    const outputCard = document.getElementById("outputCard");
    if (outputCard && window.innerWidth < 1024) {
      outputCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  assignDoctorAndSlot(urgency, specialty) {
    const doctorPool = TRIAGE_CONFIG.PLACEHOLDER_DOCTORS;
    const doc = doctorPool[specialty] || doctorPool.GeneralMedicine;

    const docNameEl = document.getElementById("assignedDoctorName");
    const docSpecEl = document.getElementById("assignedDoctorSpecialty");
    const avatarEl = document.getElementById("assignedDoctorAvatar");

    if (docNameEl) docNameEl.textContent = doc.name;
    if (docSpecEl) docSpecEl.textContent = `${specialty} · ${doc.reg} (${doc.exp})`;
    if (avatarEl) avatarEl.textContent = doc.avatar;

    // Calculate appointment countdown window
    const windowMinutes = TRIAGE_CONFIG.APPOINTMENT_WINDOWS[urgency] || 60;
    this.startCountdown(windowMinutes);
  }

  startCountdown(minutes) {
    if (this.countdownTimer) clearInterval(this.countdownTimer);

    let totalSeconds = minutes * 60;
    const clockEl = document.getElementById("slotCountdownClock");

    const updateDisplay = () => {
      const m = Math.floor(totalSeconds / 60);
      const s = totalSeconds % 60;
      if (clockEl) {
        clockEl.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      }
      if (totalSeconds <= 0) {
        clearInterval(this.countdownTimer);
        if (clockEl) clockEl.textContent = "NOW / NEXT UP";
      } else {
        totalSeconds--;
      }
    };

    updateDisplay();
    this.countdownTimer = setInterval(updateDisplay, 1000);
  }

  esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}

window.UI = new UIManager();
