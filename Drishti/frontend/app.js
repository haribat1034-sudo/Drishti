const API_BASE = "http://127.0.0.1:8000";

const GRADE_LABELS = {
  0: "No DR",
  1: "Mild NPDR",
  2: "Moderate NPDR",
  3: "Severe NPDR",
  4: "Proliferative DR"
};

const state = {
  imageElement: null,
  imageName: "fundus_scan.png",
  viewMode: "original",
  lastResult: null,
  localQueue: []
};

const els = {
  backendStatus: document.getElementById("backend-status"),
  patientId: document.getElementById("patient-id"),
  eyeSide: document.getElementById("eye-side"),
  dropzone: document.getElementById("dropzone"),
  fileInput: document.getElementById("file-input"),
  analyzeBtn: document.getElementById("analyze-btn"),
  sampleBtn: document.getElementById("sample-btn"),
  clearBtn: document.getElementById("clear-btn"),
  resultsSection: document.getElementById("results-section"),
  canvas: document.getElementById("fundus-canvas"),
  viewOriginal: document.getElementById("view-original"),
  viewGradcam: document.getElementById("view-gradcam"),
  kpiGrade: document.getElementById("kpi-grade"),
  kpiGradeLabel: document.getElementById("kpi-grade-label"),
  kpiDme: document.getElementById("kpi-dme"),
  kpiDmeSub: document.getElementById("kpi-dme-sub"),
  kpiIqa: document.getElementById("kpi-iqa"),
  kpiIqaSub: document.getElementById("kpi-iqa-sub"),
  recText: document.getElementById("recommendation-text"),
  probsList: document.getElementById("probs-list"),
  shapList: document.getElementById("shap-list"),
  queueTbody: document.getElementById("queue-tbody"),
  refreshQueueBtn: document.getElementById("refresh-queue-btn")
};

async function checkBackend() {
  try {
    const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(1500) });
    if (res.ok) {
      els.backendStatus.textContent = "FastAPI Connected";
      els.backendStatus.className = "badge badge-ok";
      await loadQueue();
      return true;
    }
  } catch (_) {
    // Fallback mode
  }
  els.backendStatus.textContent = "Local Fallback Mode";
  els.backendStatus.className = "badge badge-neutral";
  renderQueue(state.localQueue);
  return false;
}

function drawCanvas() {
  const ctx = els.canvas.getContext("2d");
  const w = els.canvas.width;
  const h = els.canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!state.imageElement) return;
  ctx.drawImage(state.imageElement, 0, 0, w, h);

  if (state.viewMode === "gradcam" && state.lastResult) {
    const hotspots = state.lastResult.gradcam_hotspots || [
      { x: 0.62, y: 0.44, r: 0.14, intensity: 0.9 },
      { x: 0.36, y: 0.58, r: 0.11, intensity: 0.65 }
    ];
    hotspots.forEach((spot) => {
      const cx = spot.x * w;
      const cy = spot.y * h;
      const rad = spot.r * Math.max(w, h);
      const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
      grad.addColorStop(0, `rgba(239, 68, 68, ${0.65 * spot.intensity})`);
      grad.addColorStop(0.55, `rgba(245, 158, 11, ${0.42 * spot.intensity})`);
      grad.addColorStop(1, "rgba(16, 185, 129, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

function generateSampleFundusDataUrl() {
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 360;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#1E0B09";
  ctx.fillRect(0, 0, 480, 360);

  const retina = ctx.createRadialGradient(240, 180, 20, 240, 180, 175);
  retina.addColorStop(0, "#B44326");
  retina.addColorStop(0.75, "#7C2614");
  retina.addColorStop(1, "#2A0C07");
  ctx.fillStyle = retina;
  ctx.beginPath();
  ctx.arc(240, 180, 165, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#FDE68A";
  ctx.beginPath();
  ctx.ellipse(165, 175, 18, 24, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#4A1109";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(165, 175);
  ctx.bezierCurveTo(230, 120, 310, 110, 370, 145);
  ctx.moveTo(165, 175);
  ctx.bezierCurveTo(235, 230, 315, 245, 375, 215);
  ctx.stroke();

  ctx.fillStyle = "#FACC15";
  [[305, 165, 4], [320, 178, 3], [292, 188, 3.5]].forEach(([x, y, r]) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  return c.toDataURL("image/png");
}

function handleImageSource(src, filename = "fundus_scan.png") {
  const img = new Image();
  img.onload = () => {
    state.imageElement = img;
    state.imageName = filename;
    state.viewMode = "original";
    els.viewOriginal.classList.add("active");
    els.viewGradcam.classList.remove("active");
    els.analyzeBtn.disabled = false;
    els.resultsSection.classList.remove("hidden");
    drawCanvas();
  };
  img.src = src;
}

function runLocalFallbackAnalysis() {
  const seed = state.imageName.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const grade = seed % 5;
  const base = [0.12, 0.16, 0.22, 0.2, 0.3];
  const rotated = base.map((_, idx) => base[(idx - grade + 5) % 5]);
  const sum = rotated.reduce((a, b) => a + b, 0);
  const normalized = rotated.map((v) => Number((v / sum).toFixed(3)));

  const dmeRisk = grade >= 2 ? "Elevated" : "Low";
  const iqaScore = 84 + (seed % 14);
  const guidance =
    grade >= 3
      ? "Urgent vitreoretinal specialist referral recommended within 2 weeks."
      : grade === 2
      ? "Ophthalmology referral advised within 1–3 months with OCT macular check."
      : "Routine annual diabetic retinopathy screening; maintain glycemic control.";

  return {
    case_id: `CASE-${Math.floor(1000 + (seed % 8999))}`,
    patient_id: els.patientId.value.trim() || "PT-1042",
    eye_side: els.eyeSide.value,
    icdr_grade: grade,
    icdr_label: GRADE_LABELS[grade],
    probabilities: normalized,
    dme_risk: dmeRisk,
    iqa_score: iqaScore,
    recommendation: guidance,
    shap_features: [
      { name: "Hard Exudate Density", value: grade >= 2 ? 0.34 : -0.12 },
      { name: "Microaneurysm Count", value: grade >= 1 ? 0.27 : -0.18 },
      { name: "Foveal Vessel Tortuosity", value: grade >= 2 ? 0.19 : -0.09 },
      { name: "Media Illumination Quality", value: 0.11 }
    ],
    gradcam_hotspots: [
      { x: 0.64, y: 0.47, r: 0.15, intensity: 0.9 },
      { x: 0.56, y: 0.54, r: 0.11, intensity: 0.65 }
    ],
    source: "Local Fallback"
  };
}

function renderResults(data) {
  state.lastResult = data;
  els.kpiGrade.textContent = `Grade ${data.icdr_grade}`;
  els.kpiGradeLabel.textContent = data.icdr_label;
  els.kpiDme.textContent = data.dme_risk;
  els.kpiDmeSub.textContent = data.dme_risk === "Elevated" ? "Macular edema alert" : "Low macular risk";
  els.kpiIqa.textContent = `${data.iqa_score}%`;
  els.kpiIqaSub.textContent = data.iqa_score >= 75 ? "Gradable quality" : "Retake advised";
  els.recText.textContent = data.recommendation;

  els.probsList.innerHTML = data.probabilities
    .map((p, idx) => {
      const pct = Math.round(p * 100);
      return `
        <div class="bar-row">
          <span>G${idx} · ${GRADE_LABELS[idx].split(" ")[0]}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span>${pct}%</span>
        </div>`;
    })
    .join("");

  els.shapList.innerHTML = (data.shap_features || [])
    .map((f) => {
      const pct = Math.min(100, Math.round(Math.abs(f.value) * 100));
      const cls = f.value >= 0 ? "pos" : "neg";
      const sign = f.value >= 0 ? "+" : "";
      return `
        <div class="bar-row">
          <span>${f.name}</span>
          <div class="bar-track"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div>
          <span>${sign}${f.value.toFixed(2)}</span>
        </div>`;
    })
    .join("");

  drawCanvas();
}

function renderQueue(items) {
  if (!items || items.length === 0) {
    els.queueTbody.innerHTML = `<tr><td colspan="7" class="muted center">No cases screened yet.</td></tr>`;
    return;
  }
  els.queueTbody.innerHTML = items
    .map(
      (item) => `
      <tr>
        <td>${item.case_id}</td>
        <td>${item.patient_id}</td>
        <td>${item.eye_side}</td>
        <td>Grade ${item.icdr_grade} (${item.icdr_label})</td>
        <td>${item.dme_risk}</td>
        <td>${item.iqa_score}%</td>
        <td>${item.source || "FastAPI"}</td>
      </tr>`
    )
    .join("");
}

async function loadQueue() {
  try {
    const res = await fetch(`${API_BASE}/queue`);
    if (res.ok) {
      const data = await res.json();
      renderQueue(data.items || []);
    }
  } catch (_) {
    renderQueue(state.localQueue);
  }
}

async function runScreening() {
  if (!state.imageElement) return;
  els.analyzeBtn.disabled = true;
  els.analyzeBtn.textContent = "Analyzing...";

  let result;
  try {
    const payload = {
      patient_id: els.patientId.value.trim() || "PT-1042",
      eye_side: els.eyeSide.value,
      filename: state.imageName
    };
    const res = await fetch(`${API_BASE}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500)
    });
    if (!res.ok) throw new Error("Backend error");
    result = await res.json();
    result.source = "FastAPI";
    await loadQueue();
  } catch (_) {
    result = runLocalFallbackAnalysis();
    state.localQueue.unshift(result);
    renderQueue(state.localQueue);
  }

  renderResults(result);
  els.analyzeBtn.disabled = false;
  els.analyzeBtn.textContent = "Run Screening & XAI";
}

els.dropzone.addEventListener("click", () => els.fileInput.click());
els.dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") els.fileInput.click();
});
els.dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropzone.classList.add("dragover");
});
els.dropzone.addEventListener("dragleave", () => els.dropzone.classList.remove("dragover"));
els.dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropzone.classList.remove("dragover");
  const file = e.dataTransfer.files?.[0];
  if (file) handleImageSource(URL.createObjectURL(file), file.name);
});
els.fileInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) handleImageSource(URL.createObjectURL(file), file.name);
});

els.sampleBtn.addEventListener("click", () => {
  handleImageSource(generateSampleFundusDataUrl(), "sample_fundus_od.png");
});

els.clearBtn.addEventListener("click", () => {
  state.imageElement = null;
  state.lastResult = null;
  els.fileInput.value = "";
  els.analyzeBtn.disabled = true;
  els.resultsSection.classList.add("hidden");
});

els.viewOriginal.addEventListener("click", () => {
  state.viewMode = "original";
  els.viewOriginal.classList.add("active");
  els.viewGradcam.classList.remove("active");
  drawCanvas();
});

els.viewGradcam.addEventListener("click", () => {
  state.viewMode = "gradcam";
  els.viewGradcam.classList.add("active");
  els.viewOriginal.classList.remove("active");
  drawCanvas();
});

els.analyzeBtn.addEventListener("click", runScreening);
els.refreshQueueBtn.addEventListener("click", loadQueue);

checkBackend();
