// --- MAIN UI CONTROLLER FOR CAREEROS (GITHUB PAGES STATIC EDITION) ---

const HAS_ENV_KEY = false;

const TAB_PALETTE_INDEX = {
  "advisor": 0,
  "ai-suggestions": 1,
  "admissions": 2,
  "students": 3,
  "resume": 1,
  "interview": 0,
  "visual-studio": 2,
  "courses": 3,
  "timetable": 0,
  "settings": 1
};

const PALETTES_DARK = [
  ["#0ea5e9", "#6366f1", "#14b8a6"],
  ["#38bdf8", "#8b5cf6", "#ec4899"],
  ["#10b981", "#3b82f6", "#6366f1"],
  ["#f59e0b", "#ef4444", "#8b5cf6"]
];

const PALETTES_LIGHT = [
  ["#7dd3fc", "#a5b4fc", "#99f6e4"],
  ["#bae6fd", "#ddd6fe", "#fbcfe8"],
  ["#a7f3d0", "#bfdbfe", "#c7d2fe"],
  ["#fde68a", "#fecaca", "#ddd6fe"]
];

let activePaletteIdx = 0;
let latestVisualHtml = DEFAULT_VISUAL_PLAYGROUND;
let completedModules = JSON.parse(localStorage.getItem("careeros_completed_modules") || "{}");
let scheduleList = JSON.parse(localStorage.getItem("careeros_schedule") || "[]");
let studentRoster = JSON.parse(localStorage.getItem("careeros_students") || "null") || [...DEFAULT_STUDENTS];
let currentInterviewQuestion = "";

// --- 0. AMBIENT PARTICLE & EVOLVING RADIAL ORB CANVAS ---
function startAmbientCanvas() {
  const canvas = document.getElementById("careerosCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let w = canvas.width = window.innerWidth;
  let h = canvas.height = window.innerHeight;

  window.addEventListener("resize", () => {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  });

  const nodes = Array.from({ length: 50 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.42,
    vy: (Math.random() - 0.5) * 0.42,
    r: Math.random() * 2 + 1.1
  }));

  let t = 0;
  function frame() {
    const isDark = document.documentElement.getAttribute("data-theme") !== "light";
    const bg = isDark ? "#060913" : "#eef3fc";
    const colors = (isDark ? PALETTES_DARK : PALETTES_LIGHT)[activePaletteIdx % 4];

    t += 0.0075;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    colors.forEach((col, i) => {
      const ox = w * (0.22 + i * 0.28) + Math.sin(t + i * 2.1) * 145;
      const oy = h * (0.34 + (i % 2) * 0.32) + Math.cos(t * 0.9 + i) * 110;
      const rad = Math.max(w, h) * 0.44;
      const grad = ctx.createRadialGradient(ox, oy, 12, ox, oy, rad);
      grad.addColorStop(0, col + (isDark ? "2e" : "56"));
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });

    const lineCol = isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(71, 85, 105, 0.12)";
    const dotCol = isDark ? "rgba(226, 232, 240, 0.44)" : "rgba(30, 41, 59, 0.34)";

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      a.x += a.vx;
      a.y += a.vy;
      if (a.x < 0 || a.x > w) a.vx *= -1;
      if (a.y < 0 || a.y > h) a.vy *= -1;

      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fillStyle = dotCol;
      ctx.fill();

      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 145) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = lineCol;
          ctx.lineWidth = 1 - dist / 145;
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(frame);
  }
  frame();
}

function setTransitionFx(fx) {
  document.documentElement.setAttribute("data-fx", fx);
  localStorage.setItem("careeros_fx", fx);
}

function formatMarkdown(rawText) {
  if (!rawText) return "";
  if (typeof marked !== "undefined") {
    const processed = rawText.replace(/^\[Powered by (.*?)\]\s*/i, '<div class="model-badge">⚡ Powered by $1</div>\n\n');
    return marked.parse(processed);
  }
  return rawText.replace(/\n/g, "<br>");
}

// --- 1. THEME TOGGLE ---
function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  html.setAttribute("data-theme", next);
  document.getElementById("themeBtn").innerHTML = next === "dark" ? "☀️ Light" : "🌙 Dark";
  localStorage.setItem("careeros_theme", next);
}

// --- 2. STAGE-AWARE ONBOARDING MODAL & SUBJECT CLASSIFICATION ---
function updateOnboardingFields() {
  const stage = document.getElementById("obStage").value;
  const groupWrap = document.getElementById("obGroupWrap");
  const collegeWrap = document.getElementById("obCollegeDeptWrap");
  const titleEl = document.getElementById("obSubjectPanelTitle");
  const grid = document.getElementById("obSubjectInputsGrid");

  groupWrap.style.display = stage === "12th Grade" ? "block" : "none";
  collegeWrap.style.display = stage === "College / Engineering" ? "block" : "none";

  let fields = [];

  if (stage === "10th Grade") {
    titleEl.textContent = "10th Grade Major Subjects (Marks out of 100)";
    fields = [
      { id: "sub1", label: "Mathematics", val: 85, max: 100, role: "quant" },
      { id: "sub2", label: "Science (Phy/Chem/Bio)", val: 84, max: 100, role: "core" },
      { id: "sub3", label: "English", val: 82, max: 100, role: "extra" },
      { id: "sub4", label: "Social Science", val: 80, max: 100, role: "extra" }
    ];
  } else if (stage === "12th Grade") {
    const grp = document.getElementById("ob12Group").value;
    titleEl.textContent = `12th Grade — ${grp} Marks (out of 100)`;

    if (grp === "Computer Science (PCMC)") {
      fields = [
        { id: "sub1", label: "Mathematics", val: 86, max: 100, role: "quant" },
        { id: "sub2", label: "Computer Science", val: 90, max: 100, role: "core" },
        { id: "sub3", label: "Physics", val: 82, max: 100, role: "extra" },
        { id: "sub4", label: "Chemistry", val: 80, max: 100, role: "extra" }
      ];
    } else if (grp === "Bio-Maths (PCMB)") {
      fields = [
        { id: "sub1", label: "Mathematics", val: 84, max: 100, role: "quant" },
        { id: "sub2", label: "Biology", val: 88, max: 100, role: "core" },
        { id: "sub3", label: "Physics", val: 82, max: 100, role: "extra" },
        { id: "sub4", label: "Chemistry", val: 83, max: 100, role: "extra" }
      ];
    } else if (grp === "Commerce") {
      fields = [
        { id: "sub1", label: "Business Maths / Stats", val: 84, max: 100, role: "quant" },
        { id: "sub2", label: "Accountancy", val: 88, max: 100, role: "core" },
        { id: "sub3", label: "Commerce", val: 85, max: 100, role: "extra" },
        { id: "sub4", label: "Economics", val: 82, max: 100, role: "extra" }
      ];
    } else {
      fields = [
        { id: "sub1", label: "Economics / Logic", val: 82, max: 100, role: "quant" },
        { id: "sub2", label: "Political Science / History", val: 86, max: 100, role: "core" },
        { id: "sub3", label: "English Literature", val: 88, max: 100, role: "extra" },
        { id: "sub4", label: "Sociology / Psychology", val: 84, max: 100, role: "extra" }
      ];
    }
  } else if (stage === "College / Engineering") {
    const dept = document.getElementById("obCollegeDept").value;
    titleEl.textContent = `College Academic Metrics (${dept.split("—")[0].trim()})`;
    fields = [
      { id: "sub1", label: "Current CGPA (out of 10)", val: 8.4, max: 10, step: "0.1", role: "cgpa" },
      { id: "sub2", label: "Core Programming / Domain (%)", val: 86, max: 100, role: "core" },
      { id: "sub3", label: "Engineering Maths / Quant (%)", val: 84, max: 100, role: "quant" },
      { id: "sub4", label: "12th Board Aggregate (%)", val: 88, max: 100, role: "extra" }
    ];
  } else {
    titleEl.textContent = "Professional Background & Core Ratings";
    fields = [
      { id: "sub1", label: "Years of Experience", val: 2, max: 40, role: "exp" },
      { id: "sub2", label: "Core Technical Proficiency (%)", val: 80, max: 100, role: "core" },
      { id: "sub3", label: "Analytical & Problem Solving (%)", val: 82, max: 100, role: "quant" },
      { id: "sub4", label: "Degree CGPA (out of 10)", val: 8.0, max: 10, step: "0.1", role: "extra" }
    ];
  }

  grid.innerHTML = fields.map(f => `
    <div>
      <label style="margin-top:4px; font-size:0.8rem;">${f.label}</label>
      <input type="number" id="ob_${f.id}" data-label="${f.label}" data-role="${f.role}"
             value="${f.val}" min="0" max="${f.max}" step="${f.step || 1}" />
    </div>
  `).join("");
}

function applyProfileToUI(p) {
  document.getElementById("navUserName").textContent = p.name || "Profile";
  document.getElementById("jobInput").value = p.job || "AI Engineer";
  document.getElementById("hoursInput").value = p.hours || 12;
  document.getElementById("dashStageBadge").textContent = p.group ? `${p.stage} • ${p.group}` : (p.stage || "College");

  if (p.subjectsText) {
    document.getElementById("dashAcademicSummary").textContent = `Recorded Marks: ${p.subjectsText}`;
  }
  if (p.quantScore !== undefined) {
    document.getElementById("mathInput").value = Math.round(p.quantScore);
  }
  if (p.coreScore !== undefined) {
    document.getElementById("scienceInput").value = Math.round(p.coreScore);
  }
}

function checkOnboarding() {
  updateOnboardingFields();
  const saved = localStorage.getItem("careeros_profile");
  if (!saved) {
    document.getElementById("onboardingModal").style.display = "flex";
  } else {
    const p = JSON.parse(saved);
    applyProfileToUI(p);
  }
}

function openOnboarding() {
  const saved = JSON.parse(localStorage.getItem("careeros_profile") || "{}");
  if (saved.name) document.getElementById("obName").value = saved.name;
  if (saved.hours) document.getElementById("obHours").value = saved.hours;
  if (saved.job) document.getElementById("obJob").value = saved.job;
  if (saved.stage) {
    document.getElementById("obStage").value = saved.stage;
    if (saved.stage === "12th Grade" && saved.group) {
      document.getElementById("ob12Group").value = saved.group;
    }
    if (saved.stage === "College / Engineering" && saved.group) {
      document.getElementById("obCollegeDept").value = saved.group;
    }
    updateOnboardingFields();
  }
  document.getElementById("onboardingModal").style.display = "flex";
}

function saveOnboarding() {
  const stage = document.getElementById("obStage").value;
  let group = "";
  if (stage === "12th Grade") group = document.getElementById("ob12Group").value;
  if (stage === "College / Engineering") group = document.getElementById("obCollegeDept").value;

  const subInputs = document.querySelectorAll("#obSubjectInputsGrid input");
  const subjectParts = [];
  let quantScore = 80;
  let coreScore = 80;

  subInputs.forEach(inp => {
    const lbl = inp.getAttribute("data-label");
    const role = inp.getAttribute("data-role");
    const val = parseFloat(inp.value) || 0;
    subjectParts.push(`${lbl}: ${val}`);

    if (role === "quant") quantScore = val;
    if (role === "core") coreScore = val;
    if (role === "cgpa" && !subInputs[2]) quantScore = val * 10;
  });

  const profile = {
    name: document.getElementById("obName").value.trim() || "Student",
    stage,
    group,
    job: document.getElementById("obJob").value.trim() || "AI Engineer",
    hours: document.getElementById("obHours").value || 12,
    subjectsText: subjectParts.join(" | "),
    quantScore,
    coreScore
  };

  localStorage.setItem("careeros_profile", JSON.stringify(profile));
  applyProfileToUI(profile);
  document.getElementById("onboardingModal").style.display = "none";
  runAdvisor();
}

// --- 3. 3D TAB NAVIGATION + EVOLVING BACKGROUND PALETTE ---
function switchTab(tabId, btn) {
  document.querySelectorAll(".view-section").forEach(el => el.classList.remove("active"));
  document.querySelectorAll(".nav-tab").forEach(el => el.classList.remove("active"));

  const targetSection = document.getElementById("tab-" + tabId);
  if (targetSection) {
    void targetSection.offsetWidth;
    targetSection.classList.add("active");
  }
  if (btn) btn.classList.add("active");

  if (TAB_PALETTE_INDEX[tabId] !== undefined) {
    activePaletteIdx = TAB_PALETTE_INDEX[tabId];
  }
}

function goToTimetable() {
  const ttBtn = document.getElementById("nav-btn-timetable");
  switchTab("timetable", ttBtn);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// --- 4. SETTINGS MANAGEMENT ---
function saveSettings() {
  const k = document.getElementById("settingsApiKey").value.trim();
  const defAcc = document.getElementById("settingsDefaultAcc").value;
  localStorage.setItem("careeros_api_key", k);
  localStorage.setItem("careeros_default_acc", defAcc);

  document.getElementById("userApiKey").value = k;
  updateKeyIndicator();

  document.getElementById("accuracyInput").value = defAcc;
  updateAccuracyLabel(defAcc);
  alert("Settings saved successfully!");
}

function resetWorkspace() {
  if (confirm("Clear all saved schedules, earned stars, and profile details?")) {
    localStorage.clear();
    sessionStorage.clear();
    location.reload();
  }
}

// --- 5. ACCURACY CONTROLLER ---
function updateAccuracyLabel(val) {
  const label = val >= 75 ? `${val}% (High Accuracy)` : val >= 40 ? `${val}% (Balanced)` : `${val}% (Widely Suitable)`;
  document.getElementById("lblAccuracy").textContent = label;
  document.getElementById("aiAccBadge").textContent = val + "%";
}

// --- 6. RUN CAREER ADVISOR & AI ANALYSIS ---
async function runAdvisor() {
  const resBox = document.getElementById("advisorResult");
  const aiBox = document.getElementById("aiAnalysisContent");
  resBox.innerHTML = "<p style='padding:20px;'>Calculating skill gaps and querying dataset...</p>";
  aiBox.innerHTML = `
    <div class="ai-thinking-box">
      <div class="thinking-logo-ring">
        <svg width="20" height="18" viewBox="0 0 200 180" xmlns="http://www.w3.org/2000/svg">
          <path d="M138 45 A 68 68 0 1 0 118 138 C 128 122 142 100 165 78 C 145 86 130 98 118 112 C 108 98 96 90 84 96 C 95 96 105 106 112 122 L 110 142 L 116 149 L 122 142 L 120 122 C 125 130 125 134 118 138 A 62 62 0 1 1 138 45 Z" fill="#0055b3"/>
          <circle cx="116" cy="86" r="11" fill="#002b70"/>
          <polygon points="175,46 180,61 196,61 183,70 188,85 175,76 162,85 167,70 154,61 170,61" fill="#ffcc00"/>
        </svg>
      </div>
      <div class="thinking-dots">
        <span>Analyzing career pathway</span>
        <span class="dot-bounce"></span><span class="dot-bounce"></span><span class="dot-bounce"></span>
      </div>
    </div>
  `;

  const savedProfile = JSON.parse(localStorage.getItem("careeros_profile") || "{}");
  const payload = {
    job: document.getElementById("jobInput").value,
    math: document.getElementById("mathInput").value,
    science: document.getElementById("scienceInput").value,
    hours: document.getElementById("hoursInput").value,
    coding: document.getElementById("codingInput").value,
    analytical: document.getElementById("analyticalInput").value,
    dsa: document.getElementById("dsaInput").value,
    accuracy: document.getElementById("accuracyInput").value,
    api_key: localStorage.getItem("careeros_api_key") || "",
    profile: savedProfile
  };

  const data = await analyzeCareerProfile(payload);
  const skillsList = (data.info.key_skills || "").split(",").map(s => s.trim()).filter(Boolean);
  const skillButtonsHtml = skillsList.map(sk => `
    <button class="visual-pill-btn" onclick="openTopicInVisualStudio('${sk.replace(/'/g, "\\'")}', 'Auto-Detect')">
      <span>${sk}</span>
      <span>🎨 Visualize</span>
    </button>
  `).join(" ");

  let html = `
    <div style="margin-bottom:14px;">
      <span class="pill">${data.info.education}</span>
      <span class="pill">${data.academic_pass ? "✓ Academic Foundation Ready" : "⚠ Strengthen Core Marks"}</span>
    </div>
    <h3 style="font-size:1.25rem; margin-bottom:6px;">${data.info.career}</h3>
    <p style="color:var(--text-secondary); font-size:0.88rem; margin-bottom:12px;">${data.info.description}</p>
    <div style="margin-bottom:14px;">
      <strong style="font-size:0.84rem; display:block; margin-bottom:6px;">Core Competencies (Click to Visualize):</strong>
      <div style="display:flex; flex-wrap:wrap; gap:6px;">${skillButtonsHtml}</div>
    </div>
    <h4>Actionable Learning Phases</h4>
  `;

  if (data.steps.length === 0) {
    html += `<div class="step-item"><span>🎉 You already meet all core skill benchmarks! Focus on capstone projects.</span></div>`;
  } else {
    data.steps.forEach((st, i) => {
      html += `
        <div class="step-item">
          <div>
            <strong>Phase ${i + 1}: Master ${st.skill}</strong>
            <div style="font-size:0.8rem; color:var(--text-secondary);">Bridge ${st.diff} point deficit • ${st.hours} hrs/week</div>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <button class="visual-pill-btn" onclick="openTopicInVisualStudio('${st.skill} fundamentals and step-by-step code examples', 'Auto-Detect')">🎨 Learn Visually</button>
            <span class="pill" style="margin:0;">~${st.weeks} Wks</span>
          </div>
        </div>
      `;
    });
  }

  if (data.learning_path && data.learning_path.length > 0) {
    html += `<h4 style="margin-top:16px;">Personalized Learning Path</h4>`;
    data.learning_path.forEach(lp => {
      html += `
        <div class="step-item">
          <div>
            <strong>${lp.phase}: ${lp.focus}</strong>
            <div style="font-size:0.8rem; color:var(--text-secondary);">Deliverable: ${lp.deliverable}</div>
          </div>
          <span class="pill" style="margin:0;">${lp.duration}</span>
        </div>
      `;
    });
  }

  if (data.top_recommendations && data.top_recommendations.length > 0) {
    html += `<h4 style="margin-top:16px;">Top Career Matches (Click to Switch)</h4><div class="rec-grid">`;
    data.top_recommendations.forEach(rec => {
      html += `
        <div class="rec-card" onclick="document.getElementById('jobInput').value='${rec.career.replace(/'/g, "\\'")}'; runAdvisor();">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong style="font-size:0.9rem;">${rec.career}</strong>
            <span class="pill pill-green" style="margin:0;">${rec.match_pct}%</span>
          </div>
          <div style="font-size:0.76rem; color:var(--text-secondary); margin-top:4px;">${rec.education}</div>
        </div>
      `;
    });
    html += `</div>`;
  }

  resBox.innerHTML = html;
  aiBox.innerHTML = data.ai_insight
    ? formatMarkdown(data.ai_insight)
    : "<p>💡 <strong>Tip:</strong> Add your Gemini API key in <strong>⚙️ Settings</strong> to unlock full AI career analysis here.</p>";
}

// --- 7. UNIVERSAL VISUAL STUDIO ENGINE ---
function openTopicInVisualStudio(topic, platform = "Auto-Detect") {
  const vsBtn = document.getElementById("nav-btn-visual-studio");
  switchTab("visual-studio", vsBtn);
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.getElementById("vsTopicInput").value = `Teach me ${topic} visually with live changeable values and step-by-step execution`;
  document.getElementById("vsPlatform").value = platform;
  document.getElementById("vsIterateCheck").checked = false;
  generateVisualStudio();
}

function launchPresetVisual(topic, platform) {
  document.getElementById("vsTopicInput").value = topic;
  document.getElementById("vsPlatform").value = platform;
  document.getElementById("vsIterateCheck").checked = false;
  generateVisualStudio();
}

async function generateVisualStudio() {
  const topic = document.getElementById("vsTopicInput").value.trim();
  if (!topic) return;

  const btn = document.getElementById("vsGenerateBtn");
  const badge = document.getElementById("vsEngineBadge");
  const expBox = document.getElementById("vsExplanationBox");
  const iterate = document.getElementById("vsIterateCheck").checked;

  btn.disabled = true;
  btn.textContent = "⏳ Building Interactive Visual...";
  badge.textContent = "Generating...";
  expBox.innerHTML = `
    <div class="ai-thinking-box">
      <div class="thinking-logo-ring">
        <svg width="20" height="18" viewBox="0 0 200 180" xmlns="http://www.w3.org/2000/svg">
          <path d="M138 45 A 68 68 0 1 0 118 138 C 128 122 142 100 165 78 C 145 86 130 98 118 112 C 108 98 96 90 84 96 C 95 96 105 106 112 122 L 110 142 L 116 149 L 122 142 L 120 122 C 125 130 125 134 118 138 A 62 62 0 1 1 138 45 Z" fill="#0055b3"/>
          <circle cx="116" cy="86" r="11" fill="#002b70"/>
          <polygon points="175,46 180,61 196,61 183,70 188,85 175,76 162,85 167,70 154,61 170,61" fill="#ffcc00"/>
        </svg>
      </div>
      <div class="thinking-dots">
        <span>Building interactive sandbox</span>
        <span class="dot-bounce"></span><span class="dot-bounce"></span><span class="dot-bounce"></span>
      </div>
    </div>
  `;

  const savedProfile = JSON.parse(localStorage.getItem("careeros_profile") || "{}");

  try {
    const data = await generateVisualPlayground({
      topic,
      platform: document.getElementById("vsPlatform").value,
      previous_code: iterate ? latestVisualHtml : "",
      api_key: localStorage.getItem("careeros_api_key") || "",
      profile: savedProfile
    });

    latestVisualHtml = data.html_code || DEFAULT_VISUAL_PLAYGROUND;
    document.getElementById("visualSandboxFrame").srcdoc = latestVisualHtml;
    expBox.innerHTML = formatMarkdown(data.explanation || "Visual playground generated!");
    badge.textContent = data.model || "Active";
  } catch (err) {
    expBox.textContent = "Error: " + err.message;
    badge.textContent = "Error";
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ Build Interactive Visual";
  }
}

function toggleVisualFullscreen() {
  document.getElementById("vsSandboxCard").classList.toggle("fullscreen");
}

function openVisualSource() {
  document.getElementById("visualSourcePre").textContent = latestVisualHtml;
  document.getElementById("visualCodeModal").style.display = "flex";
}

function copyVisualSource() {
  navigator.clipboard.writeText(latestVisualHtml);
  alert("Interactive playground HTML copied to clipboard!");
}

function downloadVisualHtml() {
  const blob = new Blob([latestVisualHtml], { type: "text/html" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "CareerOS_Interactive_Visual.html";
  a.click();
}

// --- 8. COURSES & MODULE STARS PROGRESSION ---
function openExternalCourse(event, url) {
  event.preventDefault();
  const win = window.open(url, "_blank", "noopener,noreferrer");
  if (!win) {
    window.top.location.href = url;
  }
}

function toggleModule(courseId, modIdx) {
  const key = `${courseId}_${modIdx}`;
  completedModules[key] = !completedModules[key];
  localStorage.setItem("careeros_completed_modules", JSON.stringify(completedModules));
  renderCourses();
}

function renderCourses() {
  const filter = document.getElementById("courseFilter").value;
  const grid = document.getElementById("coursesGrid");
  grid.innerHTML = "";

  let totalStars = 0;
  coursesCatalog.forEach(course => {
    course.modules.forEach((m, idx) => {
      if (completedModules[`${course.id}_${idx}`]) {
        totalStars += m.stars;
      }
    });
  });
  document.getElementById("totalStarsCount").textContent = totalStars;

  coursesCatalog
    .filter(c => filter === "all" || c.type === filter)
    .forEach(c => {
      const badgeClass = c.type === "Free" ? "tag-free" : "tag-paid";
      let courseStarsEarned = 0;
      let courseStarsMax = 0;
      let nextModule = null;

      let modulesHtml = `<div class="module-list">`;
      c.modules.forEach((m, idx) => {
        const isDone = !!completedModules[`${c.id}_${idx}`];
        courseStarsMax += m.stars;
        if (isDone) {
          courseStarsEarned += m.stars;
        } else if (!nextModule) {
          nextModule = m.name;
        }

        modulesHtml += `
          <label class="module-row" style="margin:0;">
            <span style="display:flex; align-items:center; ${isDone ? "text-decoration:line-through; opacity:0.65;" : ""}">
              <input type="checkbox" ${isDone ? "checked" : ""} onchange="toggleModule('${c.id}', ${idx})" />
              ${m.name}
            </span>
            <span class="star-badge">${isDone ? "⭐" : "☆"} +${m.stars}</span>
          </label>
        `;
      });
      modulesHtml += `</div>`;

      const topicToVisualize = nextModule || c.modules[0].name;
      const actionText = nextModule
        ? `▶ Continue: ${nextModule} ↗`
        : `🏆 Course Completed! Review Course ↗`;

      grid.innerHTML += `
        <div class="liquid-glass course-card">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <span class="pill ${badgeClass}">${c.type}</span>
                <span class="pill">${c.skill}</span>
              </div>
              <span class="star-badge">⭐ ${courseStarsEarned}/${courseStarsMax}</span>
            </div>
            <h3 style="margin-top:10px; font-size:1.05rem;">${c.title}</h3>
            <p style="color:var(--text-secondary); font-size:0.83rem; margin-top:3px;">Provider: ${c.provider}</p>
            ${modulesHtml}
          </div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <button class="visual-pill-btn" style="justify-content:center; padding:8px 12px;"
              onclick="openTopicInVisualStudio('${topicToVisualize.replace(/'/g, "\\'")}', '${c.platform}')">
              🎨 Visualize "${topicToVisualize}"
            </button>
            <a href="${c.url}" target="_blank" rel="noopener noreferrer"
               onclick="openExternalCourse(event, '${c.url}')" class="btn-continue">
              ${actionText}
            </a>
          </div>
        </div>
      `;
    });
}

// --- 9. TIMETABLE SCHEDULER WITH DATE & CLIENT-SIDE CSV EXPORT ---
function csvCell(val) {
  const s = String(val ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCSVFile(filename, rows) {
  const csvContent = rows.map(r => r.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function updateScheduleProgress() {
  const total = scheduleList.length;
  const done = scheduleList.filter(item => item.completed).length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  document.getElementById("dashSchedulePct").textContent = `${pct}% Completed (${done}/${total})`;
  document.getElementById("dashScheduleBar").style.width = `${pct}%`;

  const nextPending = scheduleList.find(item => !item.completed);
  if (total === 0) {
    document.getElementById("dashNextEvent").textContent = "No exams or shifts scheduled yet";
  } else if (nextPending) {
    const dateTag = nextPending.date ? `${nextPending.date} • ` : "";
    document.getElementById("dashNextEvent").textContent = `Next: ${dateTag}${nextPending.title}`;
  } else {
    document.getElementById("dashNextEvent").textContent = "All scheduled exams & tasks completed!";
  }

  document.getElementById("tabSchedulePct").textContent = `${pct}% (${done} of ${total} tasks)`;
  document.getElementById("tabScheduleBar").style.width = `${pct}%`;
}

function renderSchedule() {
  const tbody = document.getElementById("timetableBody");
  tbody.innerHTML = "";
  if (scheduleList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-secondary);">No schedules added yet. Add your exam dates or work shifts on the left!</td></tr>`;
    updateScheduleProgress();
    return;
  }
  scheduleList.forEach((item, idx) => {
    const rowClass = item.completed ? "row-completed" : "";
    const dateStr = item.date ? `<div style="font-size:0.78rem; color:var(--accent);">${item.date}</div>` : "";
    tbody.innerHTML += `
      <tr class="${rowClass}">
        <td>
          <input type="checkbox" style="width:16px; height:16px; accent-color:#10b981; cursor:pointer;"
            ${item.completed ? "checked" : ""} onchange="toggleScheduleDone(${idx})" />
        </td>
        <td><strong>${item.day}</strong>${dateStr}</td>
        <td>${item.time}</td>
        <td>${item.title}</td>
        <td><span class="pill">${item.category}</span></td>
        <td style="white-space:nowrap;">
          <button onclick="openTopicInVisualStudio('${item.title.replace(/'/g, "\\'")}', 'Auto-Detect')" title="Visualize Topic" style="background:none; border:none; cursor:pointer; margin-right:6px;">🎨</button>
          <button onclick="deleteSchedule(${idx})" style="background:none; border:none; color:#ef4444; cursor:pointer;">✕</button>
        </td>
      </tr>
    `;
  });
  updateScheduleProgress();
}

function addScheduleItem() {
  const title = document.getElementById("ttTitle").value.trim();
  if (!title) return;
  scheduleList.push({
    date: document.getElementById("ttDate").value,
    day: document.getElementById("ttDay").value,
    time: document.getElementById("ttTime").value,
    title,
    category: document.getElementById("ttCategory").value,
    completed: false
  });
  localStorage.setItem("careeros_schedule", JSON.stringify(scheduleList));
  document.getElementById("ttTitle").value = "";
  renderSchedule();
}

function toggleScheduleDone(idx) {
  scheduleList[idx].completed = !scheduleList[idx].completed;
  localStorage.setItem("careeros_schedule", JSON.stringify(scheduleList));
  renderSchedule();
}

function deleteSchedule(idx) {
  scheduleList.splice(idx, 1);
  localStorage.setItem("careeros_schedule", JSON.stringify(scheduleList));
  renderSchedule();
}

function exportCSV() {
  const rows = [["Date", "Day", "Time Slot", "Activity / Exam / Shift", "Category", "Status"]];
  scheduleList.forEach(item => {
    rows.push([
      item.date || "Not Set",
      item.day || "",
      item.time || "",
      item.title || "",
      item.category || "Study",
      item.completed ? "Completed" : "Pending"
    ]);
  });
  downloadCSVFile("My_Smart_Study_Timetable.csv", rows);
}

// --- 10. AI CHATBOT & MOTION WAITING ANIMATION ---
function toggleChat() {
  const drawer = document.getElementById("chatDrawer");
  drawer.style.display = drawer.style.display === "flex" ? "none" : "flex";
}

function toggleKeyInput() {
  const box = document.getElementById("customKeyBox");
  box.style.display = box.style.display === "none" ? "block" : "none";
}

function saveCustomKey() {
  const k = document.getElementById("userApiKey").value.trim();
  localStorage.setItem("careeros_api_key", k);
  document.getElementById("settingsApiKey").value = k;
  updateKeyIndicator();
}

async function sendChat() {
  const input = document.getElementById("chatInput");
  const text = input.value.trim();
  if (!text) return;

  const msgBox = document.getElementById("chatMessages");
  const userDiv = document.createElement("div");
  userDiv.className = "msg msg-user";
  userDiv.textContent = text;
  msgBox.appendChild(userDiv);
  input.value = "";
  msgBox.scrollTop = msgBox.scrollHeight;

  const typingDiv = document.createElement("div");
  typingDiv.className = "msg msg-bot";
  typingDiv.innerHTML = `
    <div class="ai-thinking-box">
      <div class="thinking-logo-ring">
        <svg width="20" height="18" viewBox="0 0 200 180" xmlns="http://www.w3.org/2000/svg">
          <path d="M138 45 A 68 68 0 1 0 118 138 C 128 122 142 100 165 78 C 145 86 130 98 118 112 C 108 98 96 90 84 96 C 95 96 105 106 112 122 L 110 142 L 116 149 L 122 142 L 120 122 C 125 130 125 134 118 138 A 62 62 0 1 1 138 45 Z" fill="#0055b3"/>
          <circle cx="116" cy="86" r="11" fill="#002b70"/>
          <polygon points="175,46 180,61 196,61 183,70 188,85 175,76 162,85 167,70 154,61 170,61" fill="#ffcc00"/>
        </svg>
      </div>
      <div class="thinking-dots">
        <span>Thinking</span>
        <span class="dot-bounce"></span>
        <span class="dot-bounce"></span>
        <span class="dot-bounce"></span>
      </div>
    </div>
  `;
  msgBox.appendChild(typingDiv);
  msgBox.scrollTop = msgBox.scrollHeight;

  const savedProfile = JSON.parse(localStorage.getItem("careeros_profile") || "{}");
  const data = await sendMentorChat({
    message: text,
    profile: savedProfile,
    api_key: localStorage.getItem("careeros_api_key") || ""
  });

  typingDiv.className = "msg msg-bot markdown-body";
  typingDiv.innerHTML = formatMarkdown(data.reply);
  msgBox.scrollTop = msgBox.scrollHeight;
}

// --- 11. API KEY MODAL & SECURITY HANDLERS ---
function updateKeyIndicator() {
  const savedKey = (localStorage.getItem("careeros_api_key") || "").trim();
  const navBtn = document.getElementById("navKeyBtn");
  const statusText = document.getElementById("keyStatusText");
  const settingsStatus = document.getElementById("settingsKeyStatusText");

  if (savedKey || HAS_ENV_KEY) {
    if (navBtn) {
      navBtn.innerHTML = "🔑 AI Ready";
      navBtn.style.borderColor = "#10b981";
      navBtn.style.color = "#10b981";
    }
    if (statusText) statusText.textContent = "Browser Key Active";
    if (settingsStatus) settingsStatus.textContent = "✓ Browser API Key Active (localStorage)";
  } else {
    if (navBtn) {
      navBtn.innerHTML = "🔑 Add Key";
      navBtn.style.borderColor = "#f59e0b";
      navBtn.style.color = "#f59e0b";
    }
    if (statusText) statusText.textContent = "Offline Demo (No Key)";
    if (settingsStatus) settingsStatus.textContent = "Not set (Intentionally Empty — Offline Demo Mode)";
  }
}

function openApiKeyModal() {
  const saved = localStorage.getItem("careeros_api_key") || "";
  document.getElementById("startupApiKeyInput").value = saved;
  document.getElementById("apiKeyModal").style.display = "flex";
}

function saveStartupApiKey() {
  const k = document.getElementById("startupApiKeyInput").value.trim();
  if (!k) {
    alert("Please paste a valid Gemini API key or choose Offline Demo Mode.");
    return;
  }
  localStorage.setItem("careeros_api_key", k);
  document.getElementById("settingsApiKey").value = k;
  document.getElementById("userApiKey").value = k;
  document.getElementById("apiKeyModal").style.display = "none";
  updateKeyIndicator();
  checkOnboarding();
}

function continueOfflineDemo() {
  sessionStorage.setItem("careeros_offline_ack", "1");
  document.getElementById("apiKeyModal").style.display = "none";
  updateKeyIndicator();
  checkOnboarding();
}

function clearSavedApiKey() {
  localStorage.removeItem("careeros_api_key");
  document.getElementById("settingsApiKey").value = "";
  document.getElementById("userApiKey").value = "";
  updateKeyIndicator();
  alert("Browser API key removed.");
}

// --- 12. AI ADMISSION ASSISTANT ---
async function runAdmissionAssistant() {
  const box = document.getElementById("admissionResult");
  box.innerHTML = "<p>Evaluating admission readiness and shortlisting institutions...</p>";
  try {
    const data = await runAdmissionEngine({
      stage: document.getElementById("admStage").value,
      score: document.getElementById("admScore").value,
      exam: document.getElementById("admExam").value,
      exam_score: document.getElementById("admExamScore").value,
      target_degree: document.getElementById("admDegree").value,
      region: document.getElementById("admRegion").value,
      budget: document.getElementById("admBudget").value,
      api_key: localStorage.getItem("careeros_api_key") || ""
    });
    const tierCls = data.readiness_score >= 80 ? "pill-green" : data.readiness_score >= 60 ? "pill-amber" : "pill-red";
    box.innerHTML = `
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
        <span class="pill ${tierCls}">Readiness: ${data.readiness_score}/100</span>
        <span class="pill">${data.tier_label}</span>
      </div>
      <div class="ai-box" style="margin-top:0;">${formatMarkdown(data.guidance)}</div>
    `;
  } catch (err) {
    box.innerHTML = `<p style="color:#ef4444;">Error: ${err.message}</p>`;
  }
}

// --- 13. SMART STUDENT MANAGEMENT & PERFORMANCE PREDICTION ---
function renderStudentRoster() {
  const tbody = document.getElementById("studentRosterBody");
  if (!tbody) return;
  tbody.innerHTML = "";
  studentRoster.forEach((s, idx) => {
    tbody.innerHTML += `
      <tr>
        <td><strong>${s.name}</strong></td>
        <td>${s.dept}</td>
        <td>${s.score}%</td>
        <td>${s.attendance}%</td>
        <td style="white-space:nowrap;">
          <button class="visual-pill-btn" onclick="loadStudentForPrediction(${idx})">Predict</button>
          <button onclick="deleteStudent(${idx})" style="background:none; border:none; color:#ef4444; cursor:pointer; margin-left:4px;">✕</button>
        </td>
      </tr>
    `;
  });
}

function addStudentRecord() {
  const name = document.getElementById("stuName").value.trim();
  if (!name) return;
  studentRoster.push({
    name,
    dept: document.getElementById("stuDept").value.trim() || "General",
    score: parseFloat(document.getElementById("stuScore").value) || 75,
    attendance: parseFloat(document.getElementById("stuAttendance").value) || 85,
    hours: parseFloat(document.getElementById("stuHours").value) || 10
  });
  localStorage.setItem("careeros_students", JSON.stringify(studentRoster));
  document.getElementById("stuName").value = "";
  renderStudentRoster();
}

function deleteStudent(idx) {
  studentRoster.splice(idx, 1);
  localStorage.setItem("careeros_students", JSON.stringify(studentRoster));
  renderStudentRoster();
}

function loadStudentForPrediction(idx) {
  const s = studentRoster[idx];
  if (!s) return;
  document.getElementById("predName").value = s.name;
  document.getElementById("predCurrent").value = s.score;
  document.getElementById("predAttendance").value = s.attendance;
  document.getElementById("predHours").value = s.hours;
  document.getElementById("predMock").value = s.score;
  runPerformancePrediction();
}

function exportStudentsCSV() {
  const rows = [["Student Name", "Department / Track", "Score (%)", "Attendance (%)", "Weekly Hours", "Status"]];
  studentRoster.forEach(st => {
    rows.push([
      st.name || "",
      st.dept || "",
      st.score ?? "",
      st.attendance ?? "",
      st.hours ?? "",
      st.status || "Active"
    ]);
  });
  downloadCSVFile("Smart_Student_Records.csv", rows);
}

async function runPerformancePrediction() {
  const box = document.getElementById("predictionResult");
  box.innerHTML = "<p>Running predictive model...</p>";
  try {
    const data = await predictStudentPerformance({
      name: document.getElementById("predName").value,
      current_score: document.getElementById("predCurrent").value,
      attendance: document.getElementById("predAttendance").value,
      study_hours: document.getElementById("predHours").value,
      assignment_rate: document.getElementById("predAssign").value,
      mock_avg: document.getElementById("predMock").value,
      api_key: localStorage.getItem("careeros_api_key") || ""
    });
    const riskCls = data.risk_level.includes("Low") ? "pill-green" : data.risk_level.includes("Moderate") ? "pill-amber" : "pill-red";
    box.innerHTML = `
      <div class="metric-stat-grid">
        <div class="metric-stat-box">
          <div class="metric-stat-val">${data.predicted_pct}%</div>
          <div class="metric-stat-lbl">Predicted Final</div>
        </div>
        <div class="metric-stat-box">
          <div class="metric-stat-val">${data.predicted_cgpa}</div>
          <div class="metric-stat-lbl">Projected CGPA</div>
        </div>
        <div class="metric-stat-box">
          <div class="metric-stat-val">${data.delta >= 0 ? "+" : ""}${data.delta}%</div>
          <div class="metric-stat-lbl">Trend Delta</div>
        </div>
      </div>
      <span class="pill ${riskCls}">${data.risk_level}</span>
      <div class="ai-box markdown-body">${formatMarkdown(data.analysis)}</div>
    `;
  } catch (err) {
    box.innerHTML = `<p style="color:#ef4444;">Error: ${err.message}</p>`;
  }
}

// --- 14. AI RESUME ANALYZER ---
function loadSampleResume() {
  document.getElementById("resText").value = SAMPLE_RESUME;
}

function handleResumeUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => { document.getElementById("resText").value = e.target.result; };
  reader.readAsText(file);
}

async function runResumeAnalyzer() {
  const box = document.getElementById("resumeResult");
  box.innerHTML = "<p>Scanning keywords and running AI critique...</p>";
  try {
    const data = await analyzeResumeText({
      resume_text: document.getElementById("resText").value,
      target_role: document.getElementById("resTargetRole").value,
      api_key: localStorage.getItem("careeros_api_key") || ""
    });
    if (data.error) {
      box.innerHTML = `<p style="color:#ef4444;">${data.error}</p>`;
      return;
    }
    const matchedHtml = (data.matched_keywords || []).map(k => `<span class="pill pill-green">✓ ${k}</span>`).join(" ");
    const missingHtml = (data.missing_keywords || []).map(k => `<span class="pill pill-red">+ ${k}</span>`).join(" ");
    box.innerHTML = `
      <div class="metric-stat-grid">
        <div class="metric-stat-box">
          <div class="metric-stat-val">${data.ats_score}/100</div>
          <div class="metric-stat-lbl">ATS Match Score</div>
        </div>
        <div class="metric-stat-box">
          <div class="metric-stat-val">${data.word_count}</div>
          <div class="metric-stat-lbl">Word Count</div>
        </div>
        <div class="metric-stat-box">
          <div class="metric-stat-val">${data.has_metrics ? "Yes" : "Missing"}</div>
          <div class="metric-stat-lbl">Quantified Metrics</div>
        </div>
      </div>
      <div style="margin-bottom:10px;"><strong>Matched Keywords:</strong><br>${matchedHtml || "None"}</div>
      <div style="margin-bottom:10px;"><strong>Missing Keywords:</strong><br>${missingHtml || "None"}</div>
      <div class="ai-box markdown-body">${formatMarkdown(data.critique)}</div>
    `;
  } catch (err) {
    box.innerHTML = `<p style="color:#ef4444;">Error: ${err.message}</p>`;
  }
}

// --- 15. AI INTERVIEW PREPARATION ASSISTANT ---
async function generateInterviewQuestion() {
  const box = document.getElementById("interviewQuestionBox");
  box.innerHTML = "<p>Generating tailored interview question...</p>";
  try {
    const data = await generateInterviewQuestionEngine({
      role: document.getElementById("intRole").value,
      round_type: document.getElementById("intRound").value,
      difficulty: document.getElementById("intDifficulty").value,
      api_key: localStorage.getItem("careeros_api_key") || ""
    });
    currentInterviewQuestion = data.question_md || "";
    box.innerHTML = formatMarkdown(currentInterviewQuestion);
  } catch (err) {
    box.innerHTML = `<p style="color:#ef4444;">Error: ${err.message}</p>`;
  }
}

async function evaluateInterviewAnswer() {
  const evalBox = document.getElementById("interviewEvalBox");
  evalBox.style.display = "block";
  evalBox.innerHTML = "<p>Evaluating your answer against interview rubric...</p>";
  try {
    const data = await evaluateInterviewAnswerEngine({
      role: document.getElementById("intRole").value,
      round_type: document.getElementById("intRound").value,
      difficulty: document.getElementById("intDifficulty").value,
      question: currentInterviewQuestion,
      answer: document.getElementById("intAnswer").value,
      api_key: localStorage.getItem("careeros_api_key") || ""
    });
    if (data.error) {
      evalBox.innerHTML = `<p style="color:#ef4444;">${data.error}</p>`;
      return;
    }
    evalBox.innerHTML = formatMarkdown(data.evaluation_md);
  } catch (err) {
    evalBox.innerHTML = `<p style="color:#ef4444;">Error: ${err.message}</p>`;
  }
}

// --- INITIALIZE ON LOAD ---
window.onload = async function() {
  startAmbientCanvas();

  setTimeout(() => {
    const splash = document.getElementById("splashScreen");
    if (splash) splash.classList.add("hidden");
  }, 750);

  const ttDateEl = document.getElementById("ttDate");
  if (ttDateEl) {
    ttDateEl.addEventListener("change", function() {
      if (this.value) {
        const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const d = new Date(this.value + "T00:00:00");
        document.getElementById("ttDay").value = days[d.getDay()];
      }
    });
    ttDateEl.valueAsDate = new Date();
  }

  const savedTheme = localStorage.getItem("careeros_theme");
  if (savedTheme) {
    document.documentElement.setAttribute("data-theme", savedTheme);
    document.getElementById("themeBtn").innerHTML = savedTheme === "dark" ? "☀️ Light" : "🌙 Dark";
  }

  const savedFx = localStorage.getItem("careeros_fx");
  if (savedFx) {
    document.documentElement.setAttribute("data-fx", savedFx);
    document.getElementById("fxSelect").value = savedFx;
  }

  const savedKey = localStorage.getItem("careeros_api_key");
  if (savedKey) {
    document.getElementById("userApiKey").value = savedKey;
    document.getElementById("settingsApiKey").value = savedKey;
  }
  updateKeyIndicator();

  const savedAcc = localStorage.getItem("careeros_default_acc");
  if (savedAcc) {
    document.getElementById("settingsDefaultAcc").value = savedAcc;
    document.getElementById("accuracyInput").value = savedAcc;
    updateAccuracyLabel(savedAcc);
  }

  document.getElementById("visualSandboxFrame").srcdoc = DEFAULT_VISUAL_PLAYGROUND;

  await loadCareerData();

  if (!HAS_ENV_KEY && !savedKey && !sessionStorage.getItem("careeros_offline_ack")) {
    openApiKeyModal();
  } else {
    checkOnboarding();
  }

  renderCourses();
  renderSchedule();
  renderStudentRoster();
};
