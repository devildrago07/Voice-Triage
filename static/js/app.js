/* ═══════════════════════════════════════════════════════════════
   VoiceTriage  —  Main Application Controller v5.0
   ═══════════════════════════════════════════════════════════════ */
"use strict";

document.addEventListener("DOMContentLoaded", () => {
  // 1. Initialize Canvas Visualizer & Audio Engine
  window.AudioEngine.initCanvas("waveformCanvas");

  // 2. Hook Audio Engine Callbacks
  window.AudioEngine.onTranscriptUpdate = (finalText, interimText) => {
    const el = document.getElementById("liveSpokenTranscript");
    if (!el) return;

    const full = (finalText + (interimText ? " " + interimText : "")).trim();
    if (!full) {
      el.innerHTML = `<span class="transcript-empty">Speak patient symptoms into the microphone. Words will appear live here...</span>`;
      return;
    }

    el.innerHTML = `<strong>${window.UI.esc(finalText)}</strong> <span style="opacity:0.75">${window.UI.esc(interimText || "")}</span>`;
    el.scrollTop = el.scrollHeight;

    const btn = document.getElementById("analyzeVoiceBtn");
    if (btn && full.length > 3) btn.disabled = false;
  };

  window.AudioEngine.onStateChange = (isRecording) => {
    const orb = document.getElementById("heroMicOrb");
    const statusText = document.getElementById("orbStatusText");
    const subText = document.getElementById("orbSubText");
    const btn = document.getElementById("analyzeVoiceBtn");

    if (isRecording) {
      if (orb) orb.classList.add("recording");
      if (statusText) statusText.textContent = "Listening to Patient...";
      if (subText) subText.textContent = "Speak clearly in selected language";
      if (btn) btn.disabled = true;
    } else {
      if (orb) orb.classList.remove("recording");
      if (statusText) statusText.textContent = "Voice Recorded";
      if (subText) subText.textContent = "Click 'Analyze Spoken Symptoms' to evaluate";
      if (btn) btn.disabled = false;
    }
  };

  // 3. Initialize Hospital Dashboard
  window.HospitalDash.init();

  // 4. Check Backend Health
  checkBackendStatus();

  // 5. Initialize Text Area Symptom Highlighter & Character Counter
  setupTextInputs();

  // 6. Check for guided tour auto-start (delay slightly for smooth page load)
  setTimeout(() => {
    if (!localStorage.getItem("voicetriage_tour_completed")) {
      window.GuidedTour.startTour(false);
    }
  }, 1200);
});

/* Toggle Voice Recording */
async function toggleVoiceRecording() {
  if (window.AudioEngine.isRecording) {
    window.AudioEngine.stopRecording();
    window.UI.toast("Voice recording stopped.");
  } else {
    const lang = document.getElementById("voiceLangSelect")?.value || "hi";
    try {
      await window.AudioEngine.startRecording(lang);
      window.UI.toast("Microphone active — speak patient symptoms.");
    } catch (err) {
      console.warn("Mic error:", err);
      window.UI.toast("Microphone access error. Please allow mic permissions or use Text tab.");
    }
  }
}

/* Submit Voice Triage */
async function submitVoiceTriage() {
  if (window.AudioEngine.isRecording) {
    window.AudioEngine.stopRecording();
  }

  const spoken = window.AudioEngine.accumulatedSpeech.trim();
  const wav = window.AudioEngine.wavBlob;
  const lang = document.getElementById("voiceLangSelect")?.value || "hi";

  if (!spoken && !wav) {
    window.UI.toast("No voice captured yet. Click the microphone and speak.");
    return;
  }

  runPipelineAnimation();

  try {
    const result = await window.ApiClient.triageVoice(wav, spoken, lang);
    window.UI.renderTriageResult(result);
    window.UI.toast("Clinical evaluation complete!");
    // Refresh hospital queue
    window.HospitalDash.loadData(true);
  } catch (err) {
    window.UI.toast("Triage error: " + err.message);
  }
}

/* Submit Text Triage */
async function submitTextTriage() {
  const input = document.getElementById("patientTextInput");
  const text = (input?.value || "").trim();
  const lang = document.getElementById("textLangSelect")?.value || "hi";

  if (!text) {
    window.UI.toast("Please describe the patient symptoms first.");
    return;
  }

  runPipelineAnimation();

  try {
    const result = await window.ApiClient.triageText(text, lang);
    window.UI.renderTriageResult(result);
    window.UI.toast("Clinical evaluation complete!");
    // Refresh hospital queue
    window.HospitalDash.loadData(true);
  } catch (err) {
    window.UI.toast("Triage error: " + err.message);
  }
}

/* Animated 5-Stage Stepper Simulation */
function runPipelineAnimation() {
  window.UI.resetPipeline();
  window.UI.setPipelineProgress(1); // Transcribing
  setTimeout(() => window.UI.setPipelineProgress(2), 250); // Extracting
  setTimeout(() => window.UI.setPipelineProgress(3), 500); // Protocols
  setTimeout(() => window.UI.setPipelineProgress(4), 750); // Urgency
  setTimeout(() => window.UI.setPipelineProgress(5), 950); // Assigned
}

/* Setup Text Area Symptom Highlighter & Counter */
function setupTextInputs() {
  const textarea = document.getElementById("patientTextInput");
  const countEl = document.getElementById("textCharCount");

  if (!textarea) return;

  textarea.addEventListener("input", () => {
    if (countEl) countEl.textContent = `${textarea.value.length} characters`;
  });
}

/* Quick prompt loader */
function loadQuickPrompt(promptText) {
  const textarea = document.getElementById("patientTextInput");
  if (textarea) {
    textarea.value = promptText;
    const countEl = document.getElementById("textCharCount");
    if (countEl) countEl.textContent = `${promptText.length} characters`;
  }

  // Also prefill live voice speech if in voice tab
  window.AudioEngine.accumulatedSpeech = promptText;
  const liveEl = document.getElementById("liveSpokenTranscript");
  if (liveEl) {
    liveEl.innerHTML = `<strong>${window.UI.esc(promptText)}</strong>`;
  }
  const btn = document.getElementById("analyzeVoiceBtn");
  if (btn) btn.disabled = false;

  window.UI.toast("Sample prompt loaded. Click Evaluate / Analyze to run.");
}

/* Mode Switching between Voice and Text */
function switchTriageMode(mode) {
  document.querySelectorAll(".mode-tab-btn").forEach(btn => btn.classList.remove("active"));
  document.querySelectorAll(".tab-pane").forEach(pane => pane.classList.remove("active"));

  if (mode === "voice") {
    document.getElementById("tabBtnVoice")?.classList.add("active");
    document.getElementById("paneVoice")?.classList.add("active");
  } else if (mode === "text") {
    document.getElementById("tabBtnText")?.classList.add("active");
    document.getElementById("paneText")?.classList.add("active");
  } else if (mode === "demo") {
    document.getElementById("tabBtnDemo")?.classList.add("active");
    document.getElementById("paneDemo")?.classList.add("active");
  }
}

/* Check Backend Health */
async function checkBackendStatus() {
  const badge = document.getElementById("backendStatusBadge");
  const dot = document.getElementById("backendStatusDot");
  const text = document.getElementById("backendStatusText");

  try {
    const health = await window.ApiClient.health();
    if (dot) dot.style.background = "var(--urgency-green)";
    if (text) text.textContent = `Online · ${health.whisper_model || "Whisper STT"}`;
  } catch (err) {
    if (dot) dot.style.background = "var(--urgency-amber)";
    if (text) text.textContent = "Client Clinical Mode";
  }
}

/* Global Expose */
window.toggleVoiceRecording = toggleVoiceRecording;
window.submitVoiceTriage = submitVoiceTriage;
window.submitTextTriage = submitTextTriage;
window.loadQuickPrompt = loadQuickPrompt;
window.switchTriageMode = switchTriageMode;
