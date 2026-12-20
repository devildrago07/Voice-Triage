/* ═══════════════════════════════════════════════════════════════
   VoiceTriage  —  Hospital Staff Telemedicine Dashboard
   ═══════════════════════════════════════════════════════════════ */
"use strict";

class HospitalDashboard {
  constructor() {
    this.cases = [];
    this.filterUrgency = "ALL";
    this.searchQuery = "";
    this.refreshInterval = null;
  }

  init() {
    this.loadData();
    // Auto-refresh every 20 seconds
    if (this.refreshInterval) clearInterval(this.refreshInterval);
    this.refreshInterval = setInterval(() => this.loadData(true), 20000);

    const searchInput = document.getElementById("queueSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        this.searchQuery = e.target.value.toLowerCase();
        this.renderTable();
      });
    }
  }

  async loadData(isBackground = false) {
    if (!isBackground) {
      const tbody = document.getElementById("queueTableBody");
      if (tbody && !this.cases.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--text-muted)">Loading real-time hospital queue...</td></tr>`;
      }
    }

    try {
      const history = await window.ApiClient.getHistory(50);
      const stats = await window.ApiClient.getStats();

      // If history is empty, populate with synthetic fallback cases for realistic staff preview
      this.cases = (history && history.length) ? history : FALLBACK_CASES.map(c => ({
        case_id: c.case_id,
        timestamp: new Date(Date.now() - Math.floor(Math.random() * 3600000)).toISOString(),
        urgency_level: c.urgency,
        suggested_specialty: c.specialty,
        symptoms: c.symptoms,
        transcript: c.transcript || c.transcript_preview,
        confidence_score: 0.92,
        explanation: c.explanation
      }));

      // Sort with RED emergency first
      const urgencyRank = { EMERGENCY: 3, URGENT: 2, ROUTINE: 1 };
      this.cases.sort((a, b) => {
        const diff = (urgencyRank[b.urgency_level] || 0) - (urgencyRank[a.urgency_level] || 0);
        if (diff !== 0) return diff;
        return new Date(b.timestamp) - new Date(a.timestamp);
      });

      this.renderStats(stats);
      this.renderTable();
    } catch (err) {
      console.warn("Dashboard data load error:", err);
    }
  }

  setFilter(urgency, btnElement) {
    this.filterUrgency = urgency;
    document.querySelectorAll(".queue-filter-tabs .filter-pill").forEach(b => b.classList.remove("active"));
    if (btnElement) btnElement.classList.add("active");
    this.renderTable();
  }

  renderStats(stats) {
    let emergencies = 0;
    let urgents = 0;
    let routines = 0;

    this.cases.forEach(c => {
      const u = c.urgency_level || "ROUTINE";
      if (u === "EMERGENCY") emergencies++;
      else if (u === "URGENT") urgents++;
      else routines++;
    });

    const total = this.cases.length;

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };

    setVal("statTotalPatients", total);
    setVal("statEmergencyCount", emergencies);
    setVal("statUrgentCount", urgents);
    setVal("statRoutineCount", routines);
  }

  renderTable() {
    const tbody = document.getElementById("queueTableBody");
    if (!tbody) return;

    let filtered = this.cases.filter(c => {
      const matchUrg = this.filterUrgency === "ALL" || c.urgency_level === this.filterUrgency;
      const text = `${c.case_id} ${c.suggested_specialty} ${(c.symptoms || []).join(" ")} ${c.transcript || ""}`.toLowerCase();
      const matchSearch = !this.searchQuery || text.includes(this.searchQuery);
      return matchUrg && matchSearch;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:2.5rem;color:var(--text-muted)">No active cases match filter criteria.</td></tr>`;
      return;
    }

    const urgencyBadges = {
      EMERGENCY: `<span class="badge-symptom" style="background:var(--urgency-red-bg);color:var(--urgency-red-text);border-color:var(--urgency-red-border);font-weight:700">🔴 EMERGENCY (30m)</span>`,
      URGENT: `<span class="badge-symptom" style="background:var(--urgency-amber-bg);color:var(--urgency-amber-text);border-color:var(--urgency-amber-border);font-weight:700">🟡 URGENT (60m)</span>`,
      ROUTINE: `<span class="badge-symptom" style="background:var(--urgency-green-bg);color:var(--urgency-green-text);border-color:var(--urgency-green-border);font-weight:700">🟢 ROUTINE (60m)</span>`
    };

    tbody.innerHTML = filtered.map((c, idx) => `
      <tr style="cursor:pointer" onclick="window.HospitalDash.previewCase('${c.case_id}')">
        <td style="font-weight:700;font-feature-settings:'tnum'">${c.case_id}</td>
        <td>${urgencyBadges[c.urgency_level] || c.urgency_level}</td>
        <td style="font-weight:600;color:var(--brand-primary)">${c.suggested_specialty || "General Medicine"}</td>
        <td style="max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
          ${(c.symptoms || []).slice(0, 3).map(s => `<span class="badge-symptom" style="margin-right:4px">${s}</span>`).join("") || "General complaint"}
        </td>
        <td style="color:var(--text-muted);font-size:var(--text-xs)">${this.formatTimeAgo(c.timestamp)}</td>
        <td style="text-align:right">
          <button class="nav-btn-outline" style="padding:0.25rem 0.65rem;font-size:0.75rem" onclick="event.stopPropagation();window.HospitalDash.previewCase('${c.case_id}')">Review ▶</button>
        </td>
      </tr>
    `).join("");
  }

  previewCase(caseId) {
    const found = this.cases.find(c => c.case_id === caseId);
    if (!found) return;
    window.UI.renderTriageResult(found);
    window.UI.toast(`Viewing Case: ${caseId}`);
  }

  formatTimeAgo(timestamp) {
    try {
      const diffMin = Math.round((Date.now() - new Date(timestamp)) / 60000);
      if (diffMin <= 1) return "Just now";
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.floor(diffMin / 60);
      return `${diffHr}h ago`;
    } catch (e) {
      return "Recent";
    }
  }
}

window.HospitalDash = new HospitalDashboard();
