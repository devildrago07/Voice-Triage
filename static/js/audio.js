/* ═══════════════════════════════════════════════════════════════
   VoiceTriage  —  Audio Processing & Organic Waveform Ribbon
   ═══════════════════════════════════════════════════════════════ */
"use strict";

const SPEECH_LANG_MAP = {
  hi: "hi-IN",
  en: "en-IN",
  mr: "mr-IN",
  ta: "ta-IN",
  te: "te-IN",
  bn: "bn-IN",
  kn: "kn-IN",
  gu: "gu-IN",
  pa: "pa-IN"
};

class AudioEngine {
  constructor() {
    this.isRecording = false;
    this.audioContext = null;
    this.mediaStream = null;
    this.analyser = null;
    this.scriptProcessor = null;
    this.recordedPcm = [];
    this.wavBlob = null;
    this.speechRecognizer = null;
    this.accumulatedSpeech = "";
    this.interimSpeech = "";
    this.animFrameId = null;
    this.phase = 0;

    // Callbacks
    this.onTranscriptUpdate = null;
    this.onStateChange = null;
  }

  initCanvas(canvasId = "waveformCanvas") {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext("2d");
    this.startIdleAnimation();
  }

  async startRecording(selectedLang = "hi") {
    this.accumulatedSpeech = "";
    this.interimSpeech = "";
    this.recordedPcm = [];
    this.wavBlob = null;

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true
        }
      });

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioContext = new AudioCtx({ sampleRate: 16000 });
      const source = this.audioContext.createMediaStreamSource(this.mediaStream);

      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      source.connect(this.analyser);

      // Script processor for PCM buffer
      this.scriptProcessor = this.audioContext.createScriptProcessor(4096, 1, 1);
      this.scriptProcessor.onaudioprocess = (e) => {
        if (!this.isRecording) return;
        const input = e.inputBuffer.getChannelData(0);
        this.recordedPcm.push(new Float32Array(input));
      };
      source.connect(this.scriptProcessor);
      this.scriptProcessor.connect(this.audioContext.destination);

      this.startSpeechRecognition(selectedLang);

      this.isRecording = true;
      if (this.onStateChange) this.onStateChange(true);
      this.renderLiveRibbon();

      return true;
    } catch (err) {
      console.warn("Microphone access error:", err);
      this.cleanup();
      throw err;
    }
  }

  stopRecording() {
    if (!this.isRecording && !this.mediaStream) return;
    this.isRecording = false;

    if (this.speechRecognizer) {
      try { this.speechRecognizer.stop(); } catch (e) {}
      this.speechRecognizer = null;
    }

    if (this.interimSpeech && this.interimSpeech.trim()) {
      this.accumulatedSpeech += (this.accumulatedSpeech ? " " : "") + this.interimSpeech.trim();
      this.interimSpeech = "";
    }

    if (this.recordedPcm.length > 0) {
      this.wavBlob = this.encodeWav(this.recordedPcm, 16000);
    }

    this.cleanup();

    if (this.onStateChange) this.onStateChange(false);
    if (this.onTranscriptUpdate) this.onTranscriptUpdate(this.accumulatedSpeech, "");
    this.startIdleAnimation();
  }

  startSpeechRecognition(langCode) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    this.speechRecognizer = new SpeechRecognition();
    this.speechRecognizer.continuous = true;
    this.speechRecognizer.interimResults = true;
    this.speechRecognizer.lang = SPEECH_LANG_MAP[langCode] || "hi-IN";

    this.speechRecognizer.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const item = event.results[i];
        const text = item[0].transcript;
        if (item.isFinal) {
          this.accumulatedSpeech += (this.accumulatedSpeech ? " " : "") + text.trim();
          this.interimSpeech = "";
        } else {
          interim += text;
          this.interimSpeech = interim;
        }
      }
      if (this.onTranscriptUpdate) {
        this.onTranscriptUpdate(this.accumulatedSpeech, this.interimSpeech);
      }
    };

    this.speechRecognizer.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") {
        console.warn("Speech recognition notice:", e.error);
      }
    };

    this.speechRecognizer.onend = () => {
      if (this.isRecording && this.speechRecognizer) {
        try { this.speechRecognizer.start(); } catch (e) {}
      }
    };

    try {
      this.speechRecognizer.start();
    } catch (e) {}
  }

  renderLiveRibbon() {
    if (!this.canvas || !this.analyser) return;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      if (!this.isRecording) return;
      this.animFrameId = requestAnimationFrame(draw);

      this.analyser.getByteTimeDomainData(dataArray);

      ctx.clearRect(0, 0, w, h);

      // Organic multi-harmonic ribbon
      ctx.lineWidth = 2.5;
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      ctx.strokeStyle = isDark ? "#2CE29E" : "#1B4D3E";
      ctx.beginPath();

      const sliceWidth = (w * 1.0) / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * h) / 2;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);

        x += sliceWidth;
      }
      ctx.stroke();

      // Soft secondary glowing harmonic wave
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = isDark ? "rgba(44, 226, 158, 0.4)" : "rgba(27, 77, 62, 0.25)";
      ctx.beginPath();
      x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const offset = Math.sin((i / bufferLength) * Math.PI * 4 + this.phase) * 6;
        const y = ((v * h) / 2) + offset;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.stroke();
      this.phase += 0.04;
    };

    draw();
  }

  startIdleAnimation() {
    if (!this.canvas || this.isRecording) return;
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    const drawIdle = () => {
      if (this.isRecording) return;
      this.animFrameId = requestAnimationFrame(drawIdle);

      ctx.clearRect(0, 0, w, h);

      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      ctx.strokeStyle = isDark ? "rgba(44, 226, 158, 0.35)" : "rgba(27, 77, 62, 0.25)";
      ctx.lineWidth = 1.8;

      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const y = (h / 2) + Math.sin((x * 0.02) + this.phase) * 5 * Math.sin(this.phase * 0.5);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      this.phase += 0.025;
    };

    drawIdle();
  }

  cleanup() {
    if (this.scriptProcessor) {
      try { this.scriptProcessor.disconnect(); } catch (e) {}
      this.scriptProcessor = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }
    if (this.audioContext) {
      try { this.audioContext.close(); } catch (e) {}
      this.audioContext = null;
    }
    this.analyser = null;
  }

  encodeWav(chunks, sampleRate) {
    let totalLength = 0;
    for (let c of chunks) totalLength += c.length;

    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (let c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    const buffer = new ArrayBuffer(44 + merged.length * 2);
    const view = new DataView(buffer);

    const writeString = (v, off, str) => {
      for (let i = 0; i < str.length; i++) v.setUint8(off + i, str.charCodeAt(i));
    };

    writeString(view, 0, "RIFF");
    view.setUint32(4, 36 + merged.length * 2, true);
    writeString(view, 8, "WAVE");
    writeString(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, "data");
    view.setUint32(40, merged.length * 2, true);

    let idx = 44;
    for (let i = 0; i < merged.length; i++) {
      let s = Math.max(-1, Math.min(1, merged[i]));
      view.setInt16(idx, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      idx += 2;
    }

    return new Blob([view], { type: "audio/wav" });
  }
}

window.AudioEngine = new AudioEngine();
