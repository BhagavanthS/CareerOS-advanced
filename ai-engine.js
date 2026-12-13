// --- CLIENT-SIDE GEMINI AI & DETERMINISTIC INTELLIGENCE ENGINE ---

const GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash"
];

const VISUAL_SYSTEM_PROMPT = `
You are the Interactive Visual Engine inside Smart Career & Study Guide.
For ANY coding language, framework, algorithm, or CS concept, generate a single-file interactive HTML/CSS/JS visual playground.

DESIGN & INTERACTIVITY RULES:
1. Return a 2-sentence explanation followed by ONE complete runnable \`\`\`html code block.
2. Match this exact visual theme:
   - Background: #070c18 with subtle radial glows rgba(56,189,248,0.14) and rgba(192,132,252,0.14)
   - Glass Cards: background rgba(15,23,42,0.75), border 1px solid rgba(56,189,248,0.25), border-radius 16px, backdrop-filter blur(12px)
   - Accents: Cyan #38bdf8, Purple #c084fc, Green #4ade80, Amber #fbbf24, Text #f8fafc, Muted #94a3b8
3. MANDATORY "CHANGING MODE": Provide interactive sliders, live editable inputs, dropdowns, and toggles that immediately recalculate and redraw the visual output and live code preview.
4. MANDATORY "STEP-BY-STEP EXECUTION": Provide a "Next Step ->" and "Auto Play" stepper that highlights each command/line sequentially and updates the visual diagram simultaneously.
5. Use pure vanilla JS + SVG/Canvas/DOM elements with zero external local dependencies.
`;

async function askGemini(apiKey, prompt, temperature = 0.5, systemInstruction = null) {
  const key = (apiKey || "").trim();
  if (!key) return { text: null, modelOrError: null };

  let lastError = "";

  for (const modelName of GEMINI_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(key)}`;
      const body = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature }
      };
      if (systemInstruction) {
        body.systemInstruction = { parts: [{ text: systemInstruction }] };
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) {
        lastError = data?.error?.message || `HTTP ${res.status}`;
        continue;
      }

      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        return { text, modelOrError: modelName };
      }
      lastError = "Empty response from model";
    } catch (err) {
      lastError = err.message || "Network error";
    }
  }

  return { text: null, modelOrError: lastError };
}

function buildOfflineAnalysis(info, gap, hours, accuracy, academicSummary = "") {
  const mode = accuracy >= 70 ? "Strict Niche Track" : "Broad Exploratory Track";
  const gapEntries = Object.entries(gap);
  const gapText = gapEntries.length
    ? gapEntries.map(([k, v]) => `${k.toUpperCase()} (+${v} pts)`).join(", ")
    : "None (All benchmarks met!)";

  return `[Powered by Local Offline Engine]

### 1. Role Fit Verdict (${mode})
- **Target Career:** ${info.career} (${info.education})
- **Academic Record:** ${academicSummary || "Verified"}
- **Skill Deficits to Bridge:** ${gapText}
- **Weekly Pace:** ${hours} hrs/week

### 2. Personalized Learning Path & Actionable Projects
- **Phase 1 (Weeks 1-2):** Master core syntax & foundations in \`${info.key_skills}\` and build a clean CLI/CSV data analyzer.
- **Phase 2 (Weeks 3-4):** Implement an algorithmic problem solver or interactive dashboard hosted on GitHub.
- **Phase 3 (Weeks 5-6):** Build an end-to-end capstone portfolio project tailored specifically to **${info.career}**.

### 3. Suggested Learning Platforms
- **Free:** CS50 Python (Harvard), NPTEL SWAYAM, freeCodeCamp, NeetCode 150
- **Paid:** Coursera Specializations, Udemy Masterclasses`;
}

function buildOfflineVisual(topic) {
  const safeTopic = (topic || "Algorithm").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safeTopicJson = JSON.stringify(safeTopic);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><script src="https://cdn.tailwindcss.com"><\/script>
</head>
<body class="bg-slate-950 text-slate-100 p-6 font-sans">
  <div class="max-w-3xl mx-auto bg-slate-900 border border-sky-500/30 rounded-2xl p-6 shadow-xl">
    <div class="flex justify-between items-center border-b border-slate-800 pb-4 mb-5">
      <div>
        <span class="text-xs uppercase tracking-wider text-amber-400 font-bold">Offline Sandbox Demo Mode</span>
        <h2 class="text-xl font-bold text-white mt-1">Interactive Concept Simulator: ${safeTopic}</h2>
      </div>
      <span class="text-xs bg-slate-800 px-3 py-1 rounded-full text-sky-400">Add API Key for Full AI Generation</span>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div class="space-y-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
        <h3 class="text-sm font-semibold text-sky-400">Changing Mode Controls</h3>
        <div>
          <label class="text-xs text-slate-400">Input Array / Dataset Values (comma-separated)</label>
          <input id="arrInput" type="text" value="12, 28, 45, 63, 79, 94" oninput="render()"
            class="w-full mt-1 bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-white">
        </div>
        <div>
          <label class="text-xs text-slate-400">Multiplier / Scale Factor: <span id="multVal" class="text-sky-400 font-bold">1</span>x</label>
          <input id="multInput" type="range" min="1" max="5" value="1" oninput="render()" class="w-full mt-1 accent-sky-400">
        </div>
        <div class="flex gap-2 pt-2">
          <button onclick="stepNext()" class="bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-4 py-1.5 rounded text-xs">Next Execution Step -></button>
          <button onclick="resetStep()" class="bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded text-xs">Reset</button>
        </div>
      </div>
      <div class="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col justify-between">
        <h3 class="text-sm font-semibold text-purple-400 mb-3">Live Visual State</h3>
        <div id="bars" class="flex items-end gap-2 h-40 pt-4 px-2 border-b border-slate-800"></div>
        <p id="stepInfo" class="text-xs text-slate-400 mt-3 font-mono">Step 0: Ready. Modify values or click Next Step.</p>
      </div>
    </div>
  </div>
<script>
let activeIdx = -1;
const TOPIC_LABEL = ${safeTopicJson};
function render() {
  const mult = Number(document.getElementById('multInput').value);
  document.getElementById('multVal').textContent = mult;
  const nums = document.getElementById('arrInput').value.split(',').map(n => Math.max(5, Math.min(100, Number(n.trim()) || 10)));
  const maxVal = Math.max(...nums.map(n => n * mult), 1);
  const bars = document.getElementById('bars');
  bars.innerHTML = nums.map((n, i) => {
    const scaled = n * mult;
    const h = Math.round((scaled / maxVal) * 120);
    const active = i === activeIdx ? 'bg-amber-400 ring-2 ring-white' : 'bg-sky-500';
    return '<div class="flex-1 flex flex-col items-center gap-1">' +
      '<span class="text-[10px] text-slate-300">' + scaled + '</span>' +
      '<div class="w-full ' + active + ' rounded-t transition-all duration-300" style="height:' + h + 'px"></div>' +
      '<span class="text-[10px] text-slate-500">[' + i + ']</span>' +
    '</div>';
  }).join('');
}
function stepNext() {
  const len = document.getElementById('arrInput').value.split(',').length;
  activeIdx = (activeIdx + 1) % len;
  document.getElementById('stepInfo').textContent = 'Step ' + (activeIdx + 1) + ': Inspecting node index [' + activeIdx + '] for "' + TOPIC_LABEL + '"';
  render();
}
function resetStep() { activeIdx = -1; document.getElementById('stepInfo').textContent = 'Step 0: Reset complete.'; render(); }
render();
<\/script>
</body>
</html>`;
}

async function analyzeCareerProfile(payload) {
  const job = (payload.job || "Software Engineer").trim();
  const mathScore = safeInt(payload.math, 80);
  const scienceScore = safeInt(payload.science, 80);
  const hours = Math.max(1, safeInt(payload.hours, 10));
  const accuracy = safeInt(payload.accuracy, 80);
  const apiKey = payload.api_key || "";
  const profile = payload.profile || {};

  const userSkills = {
    coding: safeInt(payload.coding, 2),
    analytical: safeInt(payload.analytical, 2),
    dsa: safeInt(payload.dsa, 1)
  };

  const info = readCareer(job);
  const gap = findGap(userSkills, info);
  const topRecommendations = recommendTopCareers(mathScore, scienceScore, userSkills, 4);

  const multiplier = hours < 10 ? 2 : 1;
  const steps = Object.entries(gap).map(([s, diff]) => ({
    skill: s.toUpperCase(),
    diff,
    weeks: diff * multiplier,
    hours
  }));

  const skillsTokens = (info.key_skills || "").split(",").map(sk => sk.trim()).filter(Boolean).slice(0, 4);
  const learningPath = [
    {
      phase: "Phase 1: Core Foundations",
      duration: `${Math.max(1, multiplier)}–${Math.max(2, multiplier + 1)} Weeks`,
      focus: skillsTokens.slice(0, 2).join(", ") || "Core Fundamentals",
      deliverable: `Build a foundational mini-project in ${skillsTokens[0] || "Python"}`
    },
    {
      phase: "Phase 2: Applied Problem Solving",
      duration: `${Math.max(2, multiplier + 1)}–${Math.max(3, multiplier + 2)} Weeks`,
      focus: skillsTokens.length > 2 ? skillsTokens.slice(2).join(", ") : "Data Structures & Logic",
      deliverable: `Solve 25+ targeted problems & build an API/dashboard for ${info.career}`
    },
    {
      phase: "Phase 3: Capstone & Portfolio",
      duration: "2–3 Weeks",
      focus: `End-to-End ${info.career} Capstone`,
      deliverable: "Deploy a production-ready project with documentation & resume metrics"
    }
  ];

  const temp = Number((1.0 - (accuracy / 100.0) * 0.9).toFixed(2));
  const modeDesc = accuracy >= 70
    ? "hyper-strict, exact prerequisite matching and niche role focus"
    : "broad, exploratory adjacent career options and flexible interdisciplinary paths";

  const stage = profile.stage || "College / Engineering";
  const groupOrBranch = profile.group || "";
  const subjectsDetail = profile.subjectsText || `Math=${mathScore}, Science=${scienceScore}`;

  const prompt = `
    Analyze this student/learner profile and provide tailored career guidance and a personalized learning path.
    Precision Mode (${accuracy}%): Focus on ${modeDesc}.

    Education Stage: ${stage} (${groupOrBranch})
    Academic Marks / Metrics: ${subjectsDetail}
    Target Role: ${info.career}
    Required Education: ${info.education}
    Key Skills Needed: ${info.key_skills}
    Benchmark Check: Primary Quant/Math=${mathScore}/100 (Benchmark: ${info.min_math}), Core Domain/Science=${scienceScore}/100 (Benchmark: ${info.min_science})
    Skill Gaps (0-4 scale): ${JSON.stringify(gap)}
    Weekly Study Budget: ${hours} hours/week

    Provide a concise, well-formatted Markdown response covering:
    1. Stage-Specific Verdict & Realistic Timeline (tailored specifically for a ${stage} learner)
    2. Personalized Week-by-Week Learning Path & 3 Specific Actionable Projects
    3. Top Free & Paid Course Recommendations
  `;

  const { text: aiReply, modelOrError } = await askGemini(apiKey, prompt, temp);
  const aiInsight = aiReply && modelOrError
    ? `[Powered by ${modelOrError}]\n\n${aiReply}`
    : buildOfflineAnalysis(info, gap, hours, accuracy, `${stage} — ${subjectsDetail}`);

  return {
    info,
    gap,
    steps,
    top_recommendations: topRecommendations,
    learning_path: learningPath,
    academic_pass: mathScore >= info.min_math && scienceScore >= info.min_science,
    ai_insight: aiInsight
  };
}

async function runAdmissionEngine(payload) {
  const stage = payload.stage || "12th Grade";
  const score = safeFloat(payload.score, 85.0);
  const exam = (payload.exam || "JEE / Engineering Entrance").trim();
  const examScore = (payload.exam_score || "Not Taken Yet").trim();
  const targetDegree = (payload.target_degree || "B.Tech in AI & Data Science").trim();
  const region = (payload.region || "India").trim();
  const budget = (payload.budget || "Moderate / Public Universities").trim();
  const apiKey = payload.api_key || "";

  const normScore = score <= 10 ? score * 10 : score;
  const readiness = Math.min(
    98,
    Math.max(35, Math.round(normScore * 0.85 + (examScore && examScore.toLowerCase() !== "not taken yet" ? 12 : 4)))
  );

  const tierLabel = readiness >= 82
    ? "Tier 1 / Competitive Merit Ready"
    : readiness >= 65
      ? "Tier 2 / Strong Match & Target"
      : "Foundation Builder / Safe & Pathway Programs";

  const prompt = `
    Act as an expert AI University & College Admission Assistant.
    Applicant Profile:
    - Current Education Stage: ${stage}
    - Academic Aggregate / CGPA: ${score}
    - Entrance Exam & Score: ${exam} (${examScore})
    - Target Degree / Program: ${targetDegree}
    - Preferred Region: ${region}
    - Budget Preference: ${budget}

    Provide a structured Markdown admission plan with:
    1. **Eligibility & Admission Probability Assessment** (${tierLabel})
    2. **Recommended Institutions (Reach, Match, Safe)** tailored to ${region} and ${budget}
    3. **Entrance Exam & Cutoff Strategy** for ${exam}
    4. **Application & SOP / Document Checklist** with immediate next steps
  `;

  const { text: aiReply, modelOrError } = await askGemini(apiKey, prompt, 0.45);
  const guidance = aiReply && modelOrError
    ? `[Powered by ${modelOrError}]\n\n${aiReply}`
    : `[Powered by Local Offline Engine]

### 1. Admission Readiness: ${readiness}% (${tierLabel})
- **Target Program:** ${targetDegree} (${region})
- **Entrance Track:** ${exam} — Current status: \`${examScore}\`
- **Budget Fit:** ${budget}

### 2. Institution Shortlist Strategy
- **Reach (Ambitious):** Top national/global public institutes (IITs, NITs, IIITs, or top-50 global CS programs) — aim for top 5–10% percentile in ${exam}.
- **Match (Realistic):** Reputed state/central universities and accredited private universities matching a \`${score}\` academic record.
- **Safe (Backup):** Open-merit degree programs with strong placement cells and lateral-entry options.

### 3. Essential Application Checklist
- [ ] Official Academic Transcripts & Mark Sheets (${stage})
- [ ] Entrance Exam Scorecard / Registration (${exam})
- [ ] Statement of Purpose (SOP) tailored to **${targetDegree}**
- [ ] 2 Letters of Recommendation (LOR) & Portfolio/GitHub Links
- [ ] Scholarship / Fee-Waiver Financial Aid Forms`;

  return {
    readiness_score: readiness,
    tier_label: tierLabel,
    guidance
  };
}

async function predictStudentPerformance(payload) {
  const studentName = (payload.name || "Student").trim();
  const currentScore = safeFloat(payload.current_score, 78.0);
  const attendance = safeFloat(payload.attendance, 85.0);
  const studyHours = safeFloat(payload.study_hours, 12.0);
  const assignmentRate = safeFloat(payload.assignment_rate, 80.0);
  const mockAvg = safeFloat(payload.mock_avg, 75.0);
  const apiKey = payload.api_key || "";

  const basePct = currentScore <= 10 ? currentScore * 10 : currentScore;
  const studyFactor = Math.min(100.0, (studyHours / 20.0) * 100.0);

  let predictedPct = Number(
    (basePct * 0.40 + mockAvg * 0.25 + attendance * 0.15 + assignmentRate * 0.12 + studyFactor * 0.08).toFixed(1)
  );
  predictedPct = Math.min(99.5, Math.max(25.0, predictedPct));
  const predictedCgpa = Number((predictedPct / 10.0).toFixed(2));
  const delta = Number((predictedPct - basePct).toFixed(1));

  let riskLevel = "High Risk (Immediate Intervention Needed)";
  let riskColor = "#ef4444";
  if (predictedPct >= 80 && attendance >= 75) {
    riskLevel = "Low Risk (On Track for Distinction)";
    riskColor = "#10b981";
  } else if (predictedPct >= 62 && attendance >= 65) {
    riskLevel = "Moderate (Needs Targeted Practice)";
    riskColor = "#fbbf24";
  }

  const prompt = `
    Analyze this student's performance metrics and provide a concise, actionable academic prediction report:
    - Student: ${studentName}
    - Current Baseline: ${basePct}% (Predicted Final: ${predictedPct}% | Projected CGPA: ${predictedCgpa}/10)
    - Attendance: ${attendance}%
    - Weekly Self-Study: ${studyHours} hrs/week
    - Assignment Completion: ${assignmentRate}%
    - Mock Test Average: ${mockAvg}%
    - Risk Classification: ${riskLevel}

    Provide:
    1. **Performance Forecast Summary** (why the score is trending ${delta >= 0 ? "up" : "down"} by ${delta} pts)
    2. **Top 3 Bottlenecks & High-ROI Levers** to boost the score by +8–12%
    3. **7-Day Recovery / Acceleration Action Plan**
  `;

  const { text: aiReply, modelOrError } = await askGemini(apiKey, prompt, 0.4);
  const trendWord = delta >= 0 ? "improve" : "dip";
  const deltaSigned = `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}`;
  const analysis = aiReply && modelOrError
    ? `[Powered by ${modelOrError}]\n\n${aiReply}`
    : `[Powered by Local Offline Engine]

### 1. Forecast Summary for ${studentName}
- **Predicted Final Score:** **${predictedPct}%** (Projected CGPA: **${predictedCgpa} / 10**)
- **Trend:** Expected to ${trendWord} by **${deltaSigned}%** relative to current baseline (${basePct.toFixed(1)}%).
- **Risk Status:** ${riskLevel}

### 2. Key Optimization Levers
- **Attendance (${attendance}%):** ${attendance >= 80 ? "Great consistency!" : "Raise attendance above 80% to avoid missing core concepts and internal marks."}
- **Mock Tests (${mockAvg}%):** ${mockAvg >= 75 ? "Strong test readiness." : "Schedule 2 timed mock tests per week and review every wrong answer."}
- **Assignments (${assignmentRate}%):** ${assignmentRate >= 85 ? "Solid submission rate." : "Clear pending assignments first for guaranteed internal grade points."}

### 3. Next 7-Day Action Plan
- Dedicate **${Math.max(10, Math.round(studyHours + 3))} hrs/week** with 60% active recall / problem solving and 40% revision.`;

  return {
    predicted_pct: predictedPct,
    predicted_cgpa: predictedCgpa,
    delta,
    risk_level: riskLevel,
    risk_color: riskColor,
    analysis
  };
}

async function analyzeResumeText(payload) {
  const resumeText = (payload.resume_text || "").trim();
  const targetRole = (payload.target_role || "Software Engineer").trim();
  const apiKey = payload.api_key || "";

  if (!resumeText) {
    return { error: "Please paste your resume text or upload a .txt/.md resume file." };
  }

  const info = readCareer(targetRole);
  const roleKeywords = (info.key_skills || "").split(",").map(k => k.trim()).filter(Boolean);
  const extraKeywords = ["Git", "SQL", "Python", "API", "Testing", "Project", "Agile", "Docker", "Algorithms"];
  const checkKeywords = Array.from(new Set([...roleKeywords, ...extraKeywords]));

  const lowerResume = resumeText.toLowerCase();
  const matchedKw = checkKeywords.filter(kw => lowerResume.includes(kw.toLowerCase()));
  const missingKw = checkKeywords.filter(kw => !lowerResume.includes(kw.toLowerCase()));

  const hasMetrics = /\b\d+%|\b\d+x\b|\$\d+|\b\d+\s*(users|ms|requests|hours|students)/i.test(lowerResume);
  const hasSections = ["education", "experience", "project", "skill"].reduce(
    (acc, sec) => acc + (lowerResume.includes(sec) ? 1 : 0),
    0
  );
  const wordCount = resumeText.split(/\s+/).filter(Boolean).length;
  const lengthScore = wordCount >= 180 && wordCount <= 850 ? 20 : 10;
  const kwScore = Math.round((matchedKw.length / Math.max(checkKeywords.length, 1)) * 45);
  const metricScore = hasMetrics ? 20 : 6;
  const sectionScore = Math.min(15, hasSections * 4);
  const atsScore = Math.min(98, Math.max(20, kwScore + metricScore + sectionScore + lengthScore));

  const prompt = `
    Act as an expert Technical Recruiter & ATS Resume Optimizer.
    Target Role: ${targetRole}
    Computed ATS Score: ${atsScore}/100
    Matched Keywords: ${JSON.stringify(matchedKw)}
    Missing Keywords: ${JSON.stringify(missingKw)}

    Resume Text:
    """
    ${resumeText.slice(0, 4500)}
    """

    Provide a sharp, structured Markdown review:
    1. **ATS & Recruiter First Impression**
    2. **Top Strengths & Critical Red Flags**
    3. **3 Concrete Bullet-Point Rewrites** (transform weak/vague lines into quantified XYZ-format impact bullets)
    4. **Priority Keywords & Projects to Add** for ${targetRole}
  `;

  const { text: aiReply, modelOrError } = await askGemini(apiKey, prompt, 0.45);
  const critique = aiReply && modelOrError
    ? `[Powered by ${modelOrError}]\n\n${aiReply}`
    : `[Powered by Local Offline Engine]

### 1. ATS Audit for ${targetRole} (Score: ${atsScore}/100)
- **Word Count:** ${wordCount} words (${wordCount >= 180 && wordCount <= 850 ? "Optimal range" : "Consider tightening or expanding to 250-700 words"})
- **Quantified Impact Metrics:** ${hasMetrics ? "Detected numerical impact metrics!" : 'Missing! Add numbers (e.g., "Reduced latency by 35%", "Built app for 200+ users").'}
- **Core Sections Found:** ${hasSections}/4 (Education, Experience, Projects, Skills)

### 2. High-Impact Rewrite Template
- *Weak:* "Worked on a web app using Python."
- *Strong:* "Engineered a full-stack ${targetRole} analytics platform in Python & Flask, automating workflows and cutting manual processing time by 40%."

### 3. Next Steps
- Weave the missing keywords (**${missingKw.slice(0, 6).join(", ") || "None"}**) naturally into your **Projects** and **Technical Skills** sections.`;

  return {
    ats_score: atsScore,
    matched_keywords: matchedKw,
    missing_keywords: missingKw,
    word_count: wordCount,
    has_metrics: hasMetrics,
    critique
  };
}

async function generateInterviewQuestionEngine(payload) {
  const role = (payload.role || "AI Engineer").trim();
  const roundType = (payload.round_type || "Technical & Coding").trim();
  const difficulty = (payload.difficulty || "Intermediate").trim();
  const apiKey = payload.api_key || "";

  const prompt = `
    Generate ONE realistic, high-value interview question for:
    - Target Role: ${role}
    - Interview Round: ${roundType}
    - Difficulty: ${difficulty}

    Format your response in Markdown with:
    1. **Interview Question** (clear, specific, realistic)
    2. **What the Interviewer is Testing** (2 concise bullet points)
    3. **Quick Hint** (1 sentence without giving away the full answer)
  `;

  const { text: aiQ, modelOrError } = await askGemini(apiKey, prompt, 0.7);
  if (aiQ && modelOrError) {
    return { question_md: `[Powered by ${modelOrError}]\n\n${aiQ}` };
  }

  const offlineBank = {
    "Technical & Coding": `Explain how you would design and optimize a core data pipeline or API endpoint for a **${role}** production system, including time/space trade-offs and error handling.`,
    "System Design": `Design a scalable, fault-tolerant service for a **${role}** use case handling 10,000 requests/second. Discuss caching, database indexing, and bottlenecks.`,
    "Behavioral (STAR)": "Tell me about a time you faced a tight deadline or technical disagreement on a project. How did you resolve it and what measurable outcome did you achieve?",
    "HR & Culture Fit": `Why are you excited about working as a **${role}**, and how do you handle constructive feedback when collaborating in a fast-paced team?`
  };
  const qText = offlineBank[roundType] || offlineBank["Technical & Coding"];

  return {
    question_md: `[Powered by Local Offline Engine]

### Interview Question (${difficulty} • ${roundType})
${qText}

- **Testing:** Clarity of thought, trade-off analysis, and real-world applicability for **${role}**.
- **Hint:** Structure your response using *Context -> Approach -> Trade-offs -> Result*.`
  };
}

async function evaluateInterviewAnswerEngine(payload) {
  const role = (payload.role || "AI Engineer").trim();
  const roundType = (payload.round_type || "Technical & Coding").trim();
  const difficulty = (payload.difficulty || "Intermediate").trim();
  const question = (payload.question || "").trim();
  const answer = (payload.answer || "").trim();
  const apiKey = payload.api_key || "";

  if (!answer) {
    return { error: "Please write your answer before requesting evaluation." };
  }

  const prompt = `
    Evaluate this candidate's interview answer:
    - Target Role: ${role}
    - Round: ${roundType} (${difficulty})
    - Question: ${question}
    - Candidate's Answer: ${answer}

    Provide structured Markdown feedback:
    1. **Score: X/10** with a 1-sentence verdict
    2. **Strengths** (what worked well)
    3. **Missing Points & Improvements** (specific technical or structural gaps)
    4. **Model Ideal Answer** (concise, high-scoring example response)
  `;

  const { text: aiEval, modelOrError } = await askGemini(apiKey, prompt, 0.4);
  if (aiEval && modelOrError) {
    return { evaluation_md: `[Powered by ${modelOrError}]\n\n${aiEval}` };
  }

  const wc = answer.split(/\s+/).filter(Boolean).length;
  const hasKeywords = ["because", "trade-off", "complexity", "result", "o(", "scale", "example"]
    .some(k => answer.toLowerCase().includes(k));
  const score = Math.min(9, Math.max(4, 5 + (wc >= 40 ? 2 : 0) + (hasKeywords ? 2 : 0)));

  return {
    evaluation_md: `[Powered by Local Offline Engine]

### Evaluation Score: ${score}/10
- **Length & Depth:** ${wc} words (${wc >= 35 ? "Good detail" : "Try expanding with concrete examples and metrics"}).
- **Strengths:** Addresses the core prompt for **${role}**.
- **How to Score 9+/10:** Explicitly state time/space complexity or measurable outcomes, mention at least one edge case, and summarize the final trade-off clearly.`
  };
}

async function generateVisualPlayground(payload) {
  const topic = (payload.topic || "Python List Slicing & Indexing").trim();
  const platform = (payload.platform || "Auto-Detect").trim();
  const previousCode = (payload.previous_code || "").trim();
  const apiKey = payload.api_key || "";
  const profile = payload.profile || {};

  const stage = profile.stage || "Student";
  const targetJob = profile.job || "Software Developer";

  let prompt =
    `Learner Context: ${stage} aiming for ${targetJob}.\n` +
    `Language / Platform Focus: ${platform}\n` +
    `Topic to Visualize: ${topic}\n` +
    `Build a rich interactive visual playground with live changeable values (sliders/inputs/toggles) ` +
    `and a step-by-step execution inspector showing exact commands/syntax.`;

  if (previousCode) {
    prompt +=
      `\n\nITERATIVE UPDATE REQUEST: Modify and enhance the existing interactive HTML app below ` +
      `according to the new instruction above while keeping existing working controls intact:\n` +
      `\`\`\`html\n${previousCode}\n\`\`\``;
  }

  const { text: rawReply, modelOrError } = await askGemini(apiKey, prompt, 0.35, VISUAL_SYSTEM_PROMPT);

  if (!rawReply) {
    return {
      explanation: "Running in **Offline Demo Sandbox** (add your Gemini API Key in **Settings** to generate custom AI visualizations for any language or topic).",
      html_code: buildOfflineVisual(topic),
      model: "Offline Sandbox"
    };
  }

  const htmlMatch = rawReply.match(/```html\s*([\s\S]*?)\s*```/i);
  if (htmlMatch) {
    const htmlCode = htmlMatch[1].trim();
    const explanation = rawReply.replace(/```html[\s\S]*?```/i, "").trim();
    return {
      explanation: explanation || `Interactive visual playground generated for **${topic}**.`,
      html_code: htmlCode,
      model: modelOrError
    };
  }

  const doctypeIdx = rawReply.indexOf("<!DOCTYPE html>");
  const htmlIdx = doctypeIdx !== -1 ? doctypeIdx : rawReply.indexOf("<html");
  if (htmlIdx !== -1) {
    return {
      explanation: rawReply.slice(0, htmlIdx).trim() || `Interactive visual playground generated for **${topic}**.`,
      html_code: rawReply.slice(htmlIdx).trim(),
      model: modelOrError
    };
  }

  return {
    explanation: rawReply,
    html_code: buildOfflineVisual(topic),
    model: modelOrError
  };
}

async function sendMentorChat(payload) {
  const message = payload.message || "";
  const profile = payload.profile || {};
  const apiKey = (payload.api_key || "").trim();

  if (!apiKey) {
    return {
      reply: "⚠️ **No API key detected.** Click **🔑 Set Key** above or open **⚙️ Settings** to paste your Gemini API key. An API key is required for live AI chat."
    };
  }

  const systemContext = `
    You are an expert, encouraging Career & Education Advisor.
    Current User Profile:
    - Name: ${profile.name || "Student"}
    - Highest Education / Stage: ${profile.stage || "College / Engineering"}
    - Stream / Department: ${profile.group || "General"}
    - Subject Marks / Academic Record: ${profile.subjectsText || "Not specified"}
    - Target Role: ${profile.job || "Tech Role"}
    - Weekly Study Hours: ${profile.hours || 10} hrs/week
    Keep answers concise, practical, and structured with Markdown bullet points.
  `;

  const { text: reply, modelOrError } = await askGemini(apiKey, `${systemContext}\n\nUser Question: ${message}`, 0.6);
  if (!reply) {
    return {
      reply: `⚠️ **Network / Connection Error:** Could not reach Google Gemini servers (${modelOrError}). Check your API key and internet connection.`
    };
  }

  return { reply };
}
