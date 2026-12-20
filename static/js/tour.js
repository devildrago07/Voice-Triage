/* ═══════════════════════════════════════════════════════════════
   VoiceTriage  —  Interactive Guided Demo Tour & Sample Runner
   ═══════════════════════════════════════════════════════════════ */
"use strict";

const TOUR_STEPS = [
  {
    targetId: "voiceLangSelect",
    title: "1. Choose Your Language",
    text: "Select your native tongue (Hindi, English, Marathi, Tamil, etc.). VoiceTriage recognizes multilingual regional dialects and transliterations."
  },
  {
    targetId: "heroMicOrb",
    title: "2. Speak or Type Symptoms",
    text: "Click the breathing microphone and speak naturally, or switch to the Text tab to type. Real-time voice visualizers capture your words."
  },
  {
    targetId: "urgencyExplainerGrid",
    title: "3. Clinical Protocol Standards",
    text: "The system matches symptoms against WHO and MoHFW protocols. Red indicates Emergency (within 30m), Yellow is Urgent (60m), and Green is Routine (60m)."
  },
  {
    targetId: "resultContentView",
    title: "4. Doctor Assignment & Slot Countdown",
    text: "You receive an immediate triage grade, specialty recommendation, and a live countdown to your assigned telemedicine doctor."
  }
];

class GuidedTour {
  constructor() {
    this.currentStep = 0;
    this.isActive = false;
  }

  startTour(force = false) {
    if (!force && localStorage.getItem("voicetriage_tour_completed")) {
      return;
    }

    this.currentStep = 0;
    this.isActive = true;

    const overlay = document.getElementById("tourOverlay");
    if (overlay) overlay.classList.add("visible");

    this.showStep(0);
  }

  showStep(index) {
    if (index >= TOUR_STEPS.length) {
      this.endTour();
      return;
    }

    this.currentStep = index;
    const step = TOUR_STEPS[index];

    const tooltip = document.getElementById("tourTooltip");
    const titleEl = document.getElementById("tourTitle");
    const bodyEl = document.getElementById("tourBody");
    const stepEl = document.getElementById("tourStepCounter");

    if (titleEl) titleEl.textContent = step.title;
    if (bodyEl) bodyEl.textContent = step.text;
    if (stepEl) stepEl.textContent = `STEP ${index + 1} OF ${TOUR_STEPS.length}`;

    // Position tooltip near target if available
    const target = document.getElementById(step.targetId);
    if (target && tooltip) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      const rect = target.getBoundingClientRect();
      const topPos = Math.max(80, Math.min(window.innerHeight - 240, rect.bottom + 16));
      const leftPos = Math.max(20, Math.min(window.innerWidth - 340, rect.left));
      tooltip.style.top = `${topPos}px`;
      tooltip.style.left = `${leftPos}px`;
    }
  }

  nextStep() {
    this.showStep(this.currentStep + 1);
  }

  prevStep() {
    if (this.currentStep > 0) {
      this.showStep(this.currentStep - 1);
    }
  }

  endTour() {
    this.isActive = false;
    const overlay = document.getElementById("tourOverlay");
    if (overlay) overlay.classList.remove("visible");
    localStorage.setItem("voicetriage_tour_completed", "true");
    window.UI.toast("Demo tour completed! You are ready to triage.");
  }

  replayTour() {
    this.startTour(true);
  }

  async runSampleCase(caseId) {
    window.UI.setPipelineProgress(1);
    window.UI.toast(`Loading sample case: ${caseId}...`);

    try {
      // Simulate sequential 5-stage progress
      setTimeout(() => window.UI.setPipelineProgress(2), 200);
      setTimeout(() => window.UI.setPipelineProgress(3), 400);
      setTimeout(() => window.UI.setPipelineProgress(4), 600);
      setTimeout(() => window.UI.setPipelineProgress(5), 800);

      const result = await window.ApiClient.getDemoCase(caseId);
      setTimeout(() => {
        window.UI.renderTriageResult(result);
        window.UI.toast(`Sample case evaluated: ${result.urgency_level}`);
      }, 950);
    } catch (err) {
      console.warn("Sample case error:", err);
    }
  }
}

window.GuidedTour = new GuidedTour();
