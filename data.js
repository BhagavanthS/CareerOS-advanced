// --- DATA LAYER FOR CAREEROS (GITHUB PAGES STATIC EDITION) ---

const FALLBACK_CAREERS = [
  {
    career: "AI / Machine Learning Engineer",
    education: "Bachelor Degree / B.Tech",
    min_math: 80,
    min_science: 78,
    study_hours: 12,
    coding: 3,
    analytical: 3,
    dsa: 3,
    key_skills: "Python, Machine Learning, Linear Algebra, SQL, PyTorch, Git",
    interests: "AI, Automation, Data",
    description: "Designs, trains, and deploys machine learning and generative AI models into production systems."
  },
  {
    career: "Full Stack Web Developer",
    education: "Bachelor Degree / B.Tech",
    min_math: 70,
    min_science: 70,
    study_hours: 10,
    coding: 3,
    analytical: 2,
    dsa: 2,
    key_skills: "JavaScript, HTML, CSS, React, Node.js, SQL, REST APIs, Git",
    interests: "Web, Product Building",
    description: "Builds responsive user interfaces, backend APIs, and scalable database-backed web applications."
  },
  {
    career: "Data Scientist",
    education: "Bachelor Degree / B.Tech",
    min_math: 82,
    min_science: 75,
    study_hours: 12,
    coding: 3,
    analytical: 4,
    dsa: 2,
    key_skills: "Python, Statistics, SQL, Pandas, Scikit-Learn, Data Visualization",
    interests: "Analytics, Research",
    description: "Extracts actionable insights from complex datasets using statistical modeling and machine learning."
  },
  {
    career: "Cloud & DevOps Engineer",
    education: "Bachelor Degree / B.Tech",
    min_math: 72,
    min_science: 72,
    study_hours: 10,
    coding: 3,
    analytical: 3,
    dsa: 2,
    key_skills: "Linux, Docker, Kubernetes, AWS, CI/CD, Git, Python",
    interests: "Infrastructure, Automation",
    description: "Automates cloud infrastructure, CI/CD pipelines, and resilient deployment workflows."
  },
  {
    career: "Backend Software Engineer",
    education: "Bachelor Degree / B.Tech",
    min_math: 75,
    min_science: 72,
    study_hours: 10,
    coding: 3,
    analytical: 3,
    dsa: 3,
    key_skills: "Python, Java, SQL, Data Structures, REST APIs, System Design, Git",
    interests: "Systems, Architecture",
    description: "Architects high-throughput APIs, microservices, and reliable data storage layers."
  },
  {
    career: "Cybersecurity Analyst",
    education: "Bachelor Degree / B.Tech",
    min_math: 72,
    min_science: 74,
    study_hours: 10,
    coding: 2,
    analytical: 3,
    dsa: 2,
    key_skills: "Networking, Linux, Security Auditing, Python, Threat Analysis, SIEM",
    interests: "Security, Forensics",
    description: "Monitors, detects, and mitigates security vulnerabilities across networks and cloud applications."
  }
];

let CAREER_ROWS = [...FALLBACK_CAREERS];
let CAREERS_LIST = FALLBACK_CAREERS.map(r => r.career).sort();

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = "";
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];

  const headers = rows[0].map(h => h.replace(/^\uFEFF/, "").trim().toLowerCase());
  const records = [];
  for (let r = 1; r < rows.length; r++) {
    if (rows[r].length === 1 && rows[r][0].trim() === "") continue;
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (rows[r][idx] || "").trim();
    });
    records.push(obj);
  }
  return records;
}

function getRowValue(cleanRow, possibleKeys, defaultVal = "") {
  for (const key of possibleKeys) {
    const val = cleanRow[key.toLowerCase()];
    if (val && val.trim()) return val.trim();
  }
  return defaultVal;
}

function safeInt(val, defaultVal = 0) {
  const n = parseInt(parseFloat(val), 10);
  return Number.isNaN(n) ? defaultVal : n;
}

function safeFloat(val, defaultVal = 0) {
  const n = parseFloat(val);
  return Number.isNaN(n) ? defaultVal : n;
}

async function loadCareerData() {
  try {
    let res = await fetch("./combined_career_data.csv");
    if (!res.ok) {
      res = await fetch("./data/combined_career_data.csv");
    }
    if (!res.ok) throw new Error("CSV fetch failed");
    const text = await res.text();
    const rawRecords = parseCSV(text);

    const parsed = [];
    for (const row of rawRecords) {
      const careerName = getRowValue(row, ["career", "recommended_career", "career_aspiration", "job profession"]);
      if (!careerName) continue;
      parsed.push({
        career: careerName,
        education: getRowValue(row, ["education_level", "education"], "Bachelor Degree / B.Tech"),
        min_math: safeInt(getRowValue(row, ["min_math", "math_score"], "75"), 75),
        min_science: safeInt(getRowValue(row, ["min_science", "physics_score"], "75"), 75),
        study_hours: safeInt(getRowValue(row, ["study_hours", "weekly_self_study_hours"], "10"), 10),
        coding: safeInt(getRowValue(row, ["coding", "coding_skills"], "3"), 3),
        analytical: safeInt(getRowValue(row, ["analytical", "analytical_skills"], "3"), 3),
        dsa: safeInt(getRowValue(row, ["dsa", "problem_solving_skills"], "3"), 3),
        key_skills: getRowValue(row, ["key_skills", "skills"], "Python, Problem Solving"),
        interests: getRowValue(row, ["interests"], "Technology"),
        description: getRowValue(row, ["description", "career_description"], `Career path for ${careerName}.`)
      });
    }

    if (parsed.length > 0) {
      CAREER_ROWS = parsed;
      CAREERS_LIST = Array.from(new Set(parsed.map(r => r.career))).sort();
    }
  } catch (err) {
    console.warn("Using fallback career dataset:", err.message);
  }

  const datalist = document.getElementById("careerOptions");
  if (datalist) {
    datalist.innerHTML = CAREERS_LIST.map(c => `<option value="${c.replace(/"/g, "&quot;")}">`).join("");
  }
}

function readCareer(job) {
  const q = (job || "").trim().toLowerCase();
  const match = CAREER_ROWS.find(r => r.career.toLowerCase().includes(q));
  if (match) return match;

  return {
    career: job || "Software Engineer",
    education: "Bachelor Degree / B.Tech",
    min_math: 75,
    min_science: 75,
    study_hours: 10,
    coding: 3,
    analytical: 3,
    dsa: 3,
    key_skills: "Python, SQL, Data Structures, Git, APIs",
    interests: "Technology, Innovation",
    description: `Standard career trajectory for ${job || "Software Engineer"}.`
  };
}

function recommendTopCareers(mathScore, scienceScore, userSkills, limit = 4) {
  const seen = new Set();
  const scored = [];

  for (const r of CAREER_ROWS) {
    const cname = r.career;
    if (seen.has(cname.toLowerCase())) continue;
    seen.add(cname.toLowerCase());

    const mathFit = Math.min(1.0, mathScore / Math.max(r.min_math, 1));
    const sciFit = Math.min(1.0, scienceScore / Math.max(r.min_science, 1));
    const codingFit = Math.min(1.0, (userSkills.coding ?? 2) / Math.max(r.coding, 1));
    const anaFit = Math.min(1.0, (userSkills.analytical ?? 2) / Math.max(r.analytical, 1));
    const dsaFit = Math.min(1.0, (userSkills.dsa ?? 1) / Math.max(r.dsa, 1));

    const overall = Math.round((mathFit * 0.22 + sciFit * 0.18 + codingFit * 0.25 + anaFit * 0.20 + dsaFit * 0.15) * 100);
    scored.push({
      career: cname,
      match_pct: Math.min(99, Math.max(35, overall)),
      education: r.education,
      key_skills: r.key_skills
    });
  }

  scored.sort((a, b) => b.match_pct - a.match_pct);
  return scored.slice(0, limit);
}

function findGap(userSkills, target) {
  const gap = {};
  for (const s of ["coding", "analytical", "dsa"]) {
    const needed = target[s];
    const current = userSkills[s] ?? 0;
    if (current < needed) {
      gap[s] = needed - current;
    }
  }
  return gap;
}

const DEFAULT_VISUAL_PLAYGROUND = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  body { background: #060a14; color: #f8fafc; padding: 18px; }
  .grid { display: grid; grid-template-columns: 300px 1fr; gap: 16px; }
  @media(max-width: 760px){ .grid { grid-template-columns: 1fr; } }
  .card { background: rgba(20, 28, 46, 0.78); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 16px; padding: 16px; }
  h2 { font-size: 0.98rem; color: #38bdf8; margin-bottom: 5px; }
  p.sub { font-size: 0.78rem; color: #94a3b8; margin-bottom: 12px; }
  label { display: block; font-size: 0.75rem; color: #94a3b8; margin: 10px 0 4px; font-weight: 600; }
  input[type=text] { width: 100%; background: rgba(10,15,28,0.85); border: 1px solid rgba(56,189,248,0.3); color: #fff; padding: 8px 10px; border-radius: 10px; font-size: 0.82rem; }
  .btn-row { display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
  button { background: rgba(30,42,68,0.9); color: #f8fafc; border: 1px solid rgba(255,255,255,0.16); padding: 7px 12px; border-radius: 10px; cursor: pointer; font-size: 0.78rem; font-weight: 600; }
  button.primary { background: linear-gradient(135deg, #0284c7, #6366f1); color: #fff; border: none; }
  .array-box { display: flex; gap: 8px; flex-wrap: wrap; margin: 14px 0; justify-content: center; }
  .cell { width: 60px; border-radius: 12px; background: rgba(10,15,28,0.85); border: 2px solid rgba(56,189,248,0.3); text-align: center; padding: 9px 4px; transition: all 0.25s ease; }
  .cell.active { border-color: #fbbf24; background: rgba(251,191,36,0.18); transform: translateY(-5px) scale(1.06); }
  .cell.found { border-color: #10b981; background: rgba(16,185,129,0.2); transform: scale(1.08); }
  .cell.dim { opacity: 0.3; }
  .idx { font-size: 0.68rem; color: #94a3b8; }
  .val { font-size: 1.1rem; font-weight: 800; color: #fff; margin: 3px 0; }
  .code-box { background: #050914; border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 11px; font-family: ui-monospace, monospace; font-size: 0.78rem; line-height: 1.55; }
  .line { padding: 2px 8px; border-radius: 5px; color: #94a3b8; }
  .line.hl { background: rgba(56, 189, 248, 0.2); color: #fff; border-left: 3px solid #38bdf8; }
  .status { margin-top: 10px; padding: 9px 12px; border-radius: 10px; background: rgba(56,189,248,0.12); border: 1px solid rgba(56,189,248,0.3); font-size: 0.8rem; color: #e0f2fe; }
</style>
</head>
<body>
<div class="grid">
  <div class="card">
    <h2>🎛️ Changing Mode Controls</h2>
    <p class="sub">Modify the sorted array or target value to watch Binary Search adapt live.</p>
    <label>Sorted Array Values (comma-separated)</label>
    <input type="text" id="arrIn" value="10, 22, 35, 47, 59, 71, 88, 95" oninput="resetSim()">
    <label>Target Value to Find: <span id="targetLbl" style="color:#38bdf8;">71</span></label>
    <input type="text" id="targetIn" value="71" oninput="resetSim()">
    <div class="btn-row">
      <button class="primary" onclick="nextStep()">Next Step →</button>
      <button onclick="autoPlay()">▶ Auto Play</button>
      <button onclick="resetSim()">↺ Reset</button>
    </div>
  </div>
  <div class="card">
    <h2>🔍 Live Memory & Execution Trace (Binary Search)</h2>
    <p class="sub">Step through how low, mid, and high pointers narrow the search space in O(log n).</p>
    <div class="array-box" id="arrayVis"></div>
    <div class="code-box">
      <div class="line" id="L0">1. low, high = 0, len(arr) - 1</div>
      <div class="line" id="L1">2. while low &lt;= high:</div>
      <div class="line" id="L2">3.     mid = (low + high) // 2</div>
      <div class="line" id="L3">4.     if arr[mid] == target: return mid</div>
      <div class="line" id="L4">5.     elif arr[mid] &lt; target: low = mid + 1</div>
      <div class="line" id="L5">6.     else: high = mid - 1</div>
    </div>
    <div class="status" id="statusMsg">Click <strong>Next Step →</strong> or edit the array values on the left.</div>
  </div>
</div>
<script>
let arr = [], target = 71, low = 0, high = 0, mid = -1, done = false, timer = null;
function resetSim() {
  clearInterval(timer);
  arr = document.getElementById('arrIn').value.split(',').map(x => Number(x.trim())).filter(x => !isNaN(x)).sort((a,b)=>a-b);
  target = Number(document.getElementById('targetIn').value) || 0;
  document.getElementById('targetLbl').textContent = target;
  low = 0; high = arr.length - 1; mid = -1; done = false;
  highlightLine('L0');
  document.getElementById('statusMsg').innerHTML = 'Initialized <code>low = 0</code>, <code>high = ' + high + '</code>. Ready to search for <strong>' + target + '</strong>.';
  renderCells();
}
function highlightLine(id) {
  document.querySelectorAll('.line').forEach(el => el.classList.remove('hl'));
  if(id) document.getElementById(id).classList.add('hl');
}
function renderCells(foundIdx = -1) {
  const box = document.getElementById('arrayVis');
  box.innerHTML = arr.map((v, i) => {
    let cls = 'cell';
    if (i === foundIdx) cls += ' found';
    else if (i === mid) cls += ' active';
    else if (i < low || i > high) cls += ' dim';
    let tag = [];
    if (i === low) tag.push('L');
    if (i === mid) tag.push('M');
    if (i === high) tag.push('H');
    return '<div class="' + cls + '"><div class="idx">[' + i + '] ' + tag.join('/') + '</div><div class="val">' + v + '</div></div>';
  }).join('');
}
function nextStep() {
  if (done) return;
  if (low > high) {
    done = true; clearInterval(timer);
    highlightLine('L1');
    document.getElementById('statusMsg').innerHTML = '❌ Target <strong>' + target + '</strong> not found in array.';
    renderCells(); return;
  }
  mid = Math.floor((low + high) / 2);
  if (arr[mid] === target) {
    done = true; clearInterval(timer);
    highlightLine('L3');
    document.getElementById('statusMsg').innerHTML = '✅ Found <strong>' + target + '</strong> at index <code>[' + mid + ']</code>!';
    renderCells(mid);
  } else if (arr[mid] < target) {
    highlightLine('L4');
    document.getElementById('statusMsg').innerHTML = 'arr[' + mid + '] (' + arr[mid] + ') &lt; ' + target + ' → Moving <code>low = ' + (mid + 1) + '</code>';
    renderCells();
    low = mid + 1;
  } else {
    highlightLine('L5');
    document.getElementById('statusMsg').innerHTML = 'arr[' + mid + '] (' + arr[mid] + ') &gt; ' + target + ' → Moving <code>high = ' + (mid - 1) + '</code>';
    renderCells();
    high = mid - 1;
  }
}
function autoPlay() {
  if (done) resetSim();
  clearInterval(timer);
  timer = setInterval(() => { if (done) clearInterval(timer); else nextStep(); }, 950);
}
resetSim();
<\/script>
</body>
</html>`;

const coursesCatalog = [
  {
    id: "cs50p",
    title: "CS50's Introduction to Programming with Python",
    provider: "Harvard / edX",
    type: "Free",
    skill: "Coding",
    platform: "Python",
    url: "https://cs50.harvard.edu/python/",
    modules: [
      { name: "Functions & Variables", stars: 10 },
      { name: "Conditionals & Loops", stars: 15 },
      { name: "File I/O & CSV Handling", stars: 20 },
      { name: "Object-Oriented Programming", stars: 25 }
    ]
  },
  {
    id: "nptel_ai",
    title: "NPTEL: Artificial Intelligence (IIT Kharagpur)",
    provider: "IIT / NPTEL",
    type: "Free",
    skill: "Analytical & AI",
    platform: "Python",
    url: "https://nptel.ac.in/courses/106105077",
    modules: [
      { name: "Search Algorithms (BFS/DFS)", stars: 15 },
      { name: "Heuristic & A* Search", stars: 20 },
      { name: "Constraint Satisfaction", stars: 20 },
      { name: "Markov Decision Processes", stars: 25 }
    ]
  },
  {
    id: "neetcode150",
    title: "NeetCode 150 DSA Roadmap",
    provider: "NeetCode.io",
    type: "Free",
    skill: "DSA",
    platform: "Data Structures & Algorithms",
    url: "https://neetcode.io/roadmap",
    modules: [
      { name: "Arrays & Hashing", stars: 10 },
      { name: "Two Pointers & Sliding Window", stars: 15 },
      { name: "Binary Search & Linked Lists", stars: 20 },
      { name: "Trees & Dynamic Programming", stars: 30 }
    ]
  },
  {
    id: "coursera_ml",
    title: "Machine Learning Specialization",
    provider: "Coursera (Andrew Ng)",
    type: "Paid",
    skill: "AI & Math",
    platform: "Python",
    url: "https://www.coursera.org/specializations/machine-learning-introduction",
    modules: [
      { name: "Supervised Regression & Classification", stars: 15 },
      { name: "Neural Networks & TensorFlow", stars: 25 },
      { name: "Decision Trees & Ensembles", stars: 20 },
      { name: "Recommender Systems & RL", stars: 25 }
    ]
  },
  {
    id: "fcc_web",
    title: "Full-Stack Web & Coding Certifications",
    provider: "freeCodeCamp",
    type: "Free",
    skill: "Web & Coding",
    platform: "JavaScript / TypeScript / React",
    url: "https://www.freecodecamp.org/",
    modules: [
      { name: "Semantic HTML5 & Modern CSS3", stars: 10 },
      { name: "JavaScript ES6 & DOM Logic", stars: 15 },
      { name: "REST APIs & Backend Routing", stars: 20 },
      { name: "Database Integration & Deployment", stars: 25 }
    ]
  },
  {
    id: "udemy_dsa",
    title: "Mastering Data Structures & Algorithms using C and C++",
    provider: "Udemy (Abdul Bari)",
    type: "Paid",
    skill: "DSA",
    platform: "Data Structures & Algorithms",
    url: "https://www.udemy.com/course/datastructurescncpp/",
    modules: [
      { name: "Big-O Complexity Analysis", stars: 10 },
      { name: "Recursion & Backtracking", stars: 20 },
      { name: "Stacks, Queues & Hash Tables", stars: 20 },
      { name: "Graph Traversal & Shortest Path", stars: 30 }
    ]
  }
];

const DEFAULT_STUDENTS = [
  { name: "Aarav Sharma", dept: "CSE - AI & ML", score: 88, attendance: 93, hours: 16 },
  { name: "Priya Nair", dept: "Data Science", score: 76, attendance: 84, hours: 11 },
  { name: "Karthik V.", dept: "ECE", score: 63, attendance: 71, hours: 7 }
];

const SAMPLE_RESUME =
  "B.Tech Computer Science (AI & ML) undergraduate with 8.6 CGPA. Built a Gemini AI Career Advisor and Python/SQL analytics pipeline reducing manual screening time by 45%. Skills: Python, SQL, Machine Learning, Scikit-Learn, Pandas, Git, REST APIs, Docker.";
