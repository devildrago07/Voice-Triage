/* ═══════════════════════════════════════════════════════════════
   VoiceTriage  —  i18n Localization Engine (English & Hindi)
   ═══════════════════════════════════════════════════════════════ */
"use strict";

const I18N_STRINGS = {
  en: {
    brand_sub: "eSanjeevani · AI Pre-Call Triage",
    hero_pill: "National Telemedicine Protocol",
    hero_headline: "Tell us where it hurts, <em>in your own words.</em>",
    hero_subhead: "AI-assisted pre-call voice triage for eSanjeevani. Speak naturally in your mother tongue; we extract your symptoms and match you with the right specialist.",
    btn_speak: "Start Voice Triage",
    btn_type: "Type Symptoms",
    btn_demo: "Try Guided Demo",
    nav_workspace: "Triage Studio",
    nav_dashboard: "Hospital Dashboard",
    nav_how_it_works: "How It Works",
    mic_idle: "Click to start speaking",
    mic_recording: "Listening... Speak symptoms clearly",
    mic_stopped: "Voice captured. Click Analyze below.",
    workspace_title: "Clinical Triage Console",
    workspace_sub: "Choose your preferred input method to evaluate patient complaints against WHO & MoHFW triage standards.",
    tab_voice: "Speak (Live Voice)",
    tab_text: "Type Patient Text",
    tab_demo: "Sample Cases",
    speaking_lang: "Speaking Language",
    patient_text_placeholder: "Describe the patient's symptoms here in English, Hindi, or any regional language...\n\nExamples:\n• Mujhe seene mein tej dard ho raha hai aur paseena aa raha hai\n• Severe crushing chest pain radiating to left arm\n• Enakku marbu vali irukku",
    btn_run_text: "Evaluate Patient Symptoms ▶",
    btn_run_voice: "Analyze Spoken Symptoms ▶",
    results_empty_title: "Ready for Clinical Triage",
    results_empty_sub: "Speak into the microphone or type symptoms to evaluate medical urgency.",
    urgency_red: "🔴 EMERGENCY (P1)",
    urgency_amber: "🟡 URGENT (P2)",
    urgency_green: "🟢 ROUTINE (P3)",
    slot_label: "Doctor Appointment Window",
    emergency_call_text: "Immediate life-threat detected. Connect to emergency services immediately.",
    btn_call_108: "Dial 108 Ambulance",
    disclaimer: "Assistive triage tool designed for eSanjeevani. It does not diagnose or prescribe. In emergencies dial 108/112."
  },
  hi: {
    brand_sub: "ई-संजीवनी · एआई प्री-कॉल ट्राइएज",
    hero_pill: "राष्ट्रीय टेलीमेडिसिन प्रोटोकॉल",
    hero_headline: "अपनी भाषा में बताएं, <em>आपको क्या तकलीफ है।</em>",
    hero_subhead: "ई-संजीवनी के लिए एआई वॉयस ट्राइएज। अपनी मातृभाषा में सहजता से बोलें; हम आपके लक्षणों को समझकर तुरंत सही विशेषज्ञ डॉक्टर तय करेंगे।",
    btn_speak: "आवाज़ से ट्राइएज शुरू करें",
    btn_type: "लक्षण लिखकर बताएं",
    btn_demo: "डेमो देखें",
    nav_workspace: "ट्राइएज कंसोल",
    nav_dashboard: "अस्पताल डैशबोर्ड",
    nav_how_it_works: "यह कैसे काम करता है",
    mic_idle: "बोलने के लिए माइक दबाएं",
    mic_recording: "सुन रहे हैं... लक्षण स्पष्ट बोलें",
    mic_stopped: "आवाज़ रिकॉर्ड हो गई। नीचे विश्लेषण पर क्लिक करें।",
    workspace_title: "क्लिनिकल ट्राइएज कंसोल",
    workspace_sub: "मरीज की समस्या का मूल्यांकन करने के लिए अपना पसंदीदा तरीका चुनें।",
    tab_voice: "बोलकर बताएं (लाइव वॉयस)",
    tab_text: "टाइप करके बताएं",
    tab_demo: "नमूना मामले",
    speaking_lang: "बोलने की भाषा",
    patient_text_placeholder: "मरीज के लक्षण यहाँ लिखें (हिन्दी, अंग्रेजी या अपनी क्षेत्रीय भाषा में)...\n\nउदाहरण:\n• मुझे सीने में बहुत तेज़ दर्द हो रहा है और पसीना आ रहा है\n• तीन दिन से बहुत तेज बुखार और जोड़ों में दर्द है\n• बच्चे को सांस लेने में बहुत दिक्कत हो रही है",
    btn_run_text: "लक्षणों का मूल्यांकन करें ▶",
    btn_run_voice: "बोले गए लक्षणों का विश्लेषण करें ▶",
    results_empty_title: "क्लिनिकल ट्राइएज के लिए तैयार",
    results_empty_sub: "माइक्रोफ़ोन में बोलें या लक्षण टाइप करें।",
    urgency_red: "🔴 आपातकालीन (P1)",
    urgency_amber: "🟡 तत्काल परामर्श (P2)",
    urgency_green: "🟢 सामान्य परामर्श (P3)",
    slot_label: "डॉक्टर अपॉइंटमेंट समय",
    emergency_call_text: "गंभीर स्थिति। कृपया तुरंत आपातकालीन सेवा से संपर्क करें।",
    btn_call_108: "108 एम्बुलेंस डायल करें",
    disclaimer: "यह ई-संजीवनी का सहायक ट्राइएज टूल है। यह रोग निदान या दवा नहीं लिखता। आपातकाल में तुरंत 108/112 डायल करें।"
  }
};

class I18nManager {
  constructor() {
    this.currentLang = localStorage.getItem("voicetriage_ui_lang") || "en";
  }

  setLanguage(lang) {
    if (!I18N_STRINGS[lang]) lang = "en";
    this.currentLang = lang;
    localStorage.setItem("voicetriage_ui_lang", lang);
    this.applyTranslations();
  }

  t(key) {
    const dict = I18N_STRINGS[this.currentLang] || I18N_STRINGS.en;
    return dict[key] || I18N_STRINGS.en[key] || key;
  }

  applyTranslations() {
    document.querySelectorAll("[data-i18n]").forEach(el => {
      const key = el.getAttribute("data-i18n");
      const val = this.t(key);
      if (val) el.innerHTML = val;
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
      const key = el.getAttribute("data-i18n-placeholder");
      const val = this.t(key);
      if (val) el.setAttribute("placeholder", val);
    });

    const langBtn = document.getElementById("uiLangToggle");
    if (langBtn) {
      langBtn.textContent = this.currentLang === "hi" ? "EN" : "हिन्दी";
    }
  }
}

window.I18n = new I18nManager();
