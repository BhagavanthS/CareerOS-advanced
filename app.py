import csv
import io
import json
import os
import re
import sqlite3
import tempfile
from datetime import datetime
import requests
from flask import Flask, render_template, request, jsonify, Response
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

app = Flask(__name__)
DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "careeros.db")


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS chat_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            role TEXT,
            message TEXT,
            lang TEXT,
            timestamp TEXT
        )
    """)
    conn.commit()
    conn.close()


init_db()

# Load pre-configured API key from .env if available (intentionally empty by default for security)
ENV_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()

# Gemini models in priority order
GEMINI_MODELS = [
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash"
]

VISUAL_SYSTEM_PROMPT = """
You are the Interactive Visual Engine inside CareerOS.
For ANY coding language, framework, algorithm, or CS concept, generate a single-file interactive HTML/CSS/JS visual playground.

DESIGN & INTERACTIVITY RULES:
1. Return a 2-sentence explanation followed by ONE complete runnable ```html code block.
2. Match this exact visual theme:
   - Background: #070c18 with subtle radial glows rgba(56,189,248,0.14) and rgba(192,132,252,0.14)
   - Glass Cards: background rgba(15,23,42,0.75), border 1px solid rgba(56,189,248,0.25), border-radius 16px, backdrop-filter blur(12px)
   - Accents: Cyan #38bdf8, Purple #c084fc, Green #4ade80, Amber #fbbf24, Text #f8fafc, Muted #94a3b8
3. MANDATORY "CHANGING MODE": Provide interactive sliders, live editable inputs, dropdowns, and toggles that immediately recalculate and redraw the visual output and live code preview.
4. MANDATORY "STEP-BY-STEP EXECUTION": Provide a "Next Step ->" and "Auto Play" stepper that highlights each command/line sequentially and updates the visual diagram simultaneously.
5. Use pure vanilla JS + SVG/Canvas/DOM elements with zero external local dependencies.
"""


def get_row_value(row, possible_keys, default=""):
    clean_row = {k.strip().lower(): v for k, v in row.items() if k is not None}
    for key in possible_keys:
        if key.lower() in clean_row and clean_row[key.lower()] and clean_row[key.lower()].strip():
            return clean_row[key.lower()].strip()
    return default


def safe_int(val, default=0):
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return default


def safe_float(val, default=0.0):
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def load_career_rows():
    file_path = "data/combined_career_data.csv"
    rows = []
    if os.path.exists(file_path):
        with open(file_path, mode="r", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                career_name = get_row_value(row, ["career", "recommended_career", "career_aspiration", "job profession"])
                if not career_name:
                    continue
                rows.append({
                    "career": career_name,
                    "education": get_row_value(row, ["education_level", "education"], "Bachelor Degree / B.Tech"),
                    "min_math": safe_int(get_row_value(row, ["min_math", "math_score"], 75), 75),
                    "min_science": safe_int(get_row_value(row, ["min_science", "physics_score"], 75), 75),
                    "study_hours": safe_int(get_row_value(row, ["study_hours", "weekly_self_study_hours"], 10), 10),
                    "coding": safe_int(get_row_value(row, ["coding", "coding_skills"], 3), 3),
                    "analytical": safe_int(get_row_value(row, ["analytical", "analytical_skills"], 3), 3),
                    "dsa": safe_int(get_row_value(row, ["dsa", "problem_solving_skills"], 3), 3),
                    "key_skills": get_row_value(row, ["key_skills", "skills"], "Python, Problem Solving"),
                    "interests": get_row_value(row, ["interests"], "Technology"),
                    "description": get_row_value(row, ["description", "career_description"], f"Career path for {career_name}.")
                })
    return rows


def get_all_careers():
    rows = load_career_rows()
    careers = [r["career"] for r in rows]
    if not careers:
        careers = [
            "AI / Machine Learning Engineer",
            "Full Stack Web Developer",
            "Data Scientist",
            "Cloud & DevOps Engineer",
            "Backend Software Engineer",
            "Cybersecurity Analyst"
        ]
    return sorted(list(set(careers)))


def read_career(job):
    rows = load_career_rows()
    for r in rows:
        if job.lower() in r["career"].lower():
            return r

    return {
        "career": job,
        "education": "Bachelor Degree / B.Tech",
        "min_math": 75,
        "min_science": 75,
        "study_hours": 10,
        "coding": 3,
        "analytical": 3,
        "dsa": 3,
        "key_skills": "Python, SQL, Data Structures, Git, APIs",
        "interests": "Technology, Innovation",
        "description": f"Standard career trajectory for {job}."
    }


def recommend_top_careers(math_score, science_score, user_skills, limit=4):
    rows = load_career_rows()
    seen = set()
    scored = []
    for r in rows:
        cname = r["career"]
        if cname.lower() in seen:
            continue
        seen.add(cname.lower())

        math_fit = min(1.0, math_score / max(r["min_math"], 1))
        sci_fit = min(1.0, science_score / max(r["min_science"], 1))
        coding_fit = min(1.0, user_skills.get("coding", 2) / max(r["coding"], 1))
        ana_fit = min(1.0, user_skills.get("analytical", 2) / max(r["analytical"], 1))
        dsa_fit = min(1.0, user_skills.get("dsa", 1) / max(r["dsa"], 1))

        overall = round((math_fit * 0.22 + sci_fit * 0.18 + coding_fit * 0.25 + ana_fit * 0.20 + dsa_fit * 0.15) * 100)
        scored.append({
            "career": cname,
            "match_pct": min(99, max(35, overall)),
            "education": r["education"],
            "key_skills": r["key_skills"]
        })

    scored.sort(key=lambda x: x["match_pct"], reverse=True)
    return scored[:limit]


def find_gap(user_skills, target):
    gap = {}
    for s in ["coding", "analytical", "dsa"]:
        needed = target[s]
        current = user_skills.get(s, 0)
        if current < needed:
            gap[s] = needed - current
    return gap


def build_offline_analysis(info, gap, hours, accuracy, academic_summary=""):
    mode = "Strict Niche Track" if accuracy >= 70 else "Broad Exploratory Track"
    gap_text = ", ".join([f"{k.upper()} (+{v} pts)" for k, v in gap.items()]) if gap else "None (All benchmarks met!)"
    return f"""[Powered by Local Offline Engine]

### 1. Role Fit Verdict ({mode})
- **Target Career:** {info['career']} ({info['education']})
- **Academic Record:** {academic_summary or 'Verified'}
- **Skill Deficits to Bridge:** {gap_text}
- **Weekly Pace:** {hours} hrs/week

### 2. Personalized Learning Path & Actionable Projects
- **Phase 1 (Weeks 1-2):** Master core syntax & foundations in `{info['key_skills']}` and build a clean CLI/CSV data analyzer.
- **Phase 2 (Weeks 3-4):** Implement an algorithmic problem solver or interactive dashboard hosted on GitHub.
- **Phase 3 (Weeks 5-6):** Build an end-to-end capstone portfolio project tailored specifically to **{info['career']}**.

### 3. Suggested Learning Platforms
- **Free:** CS50 Python (Harvard), NPTEL SWAYAM, freeCodeCamp, NeetCode 150
- **Paid:** Coursera Specializations, Udemy Masterclasses
"""


def build_offline_visual(topic):
    """Fallback interactive visual playground when no API key is configured."""
    safe_topic = topic.replace("<", "&lt;").replace(">", "&gt;")
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 p-6 font-sans">
  <div class="max-w-3xl mx-auto bg-slate-900 border border-sky-500/30 rounded-2xl p-6 shadow-xl">
    <div class="flex justify-between items-center border-b border-slate-800 pb-4 mb-5">
      <div>
        <span class="text-xs uppercase tracking-wider text-amber-400 font-bold">Offline Sandbox Demo Mode</span>
        <h2 class="text-xl font-bold text-white mt-1">Interactive Concept Simulator: {safe_topic}</h2>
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
function render() {{
  const mult = Number(document.getElementById('multInput').value);
  document.getElementById('multVal').textContent = mult;
  const nums = document.getElementById('arrInput').value.split(',').map(n => Math.max(5, Math.min(100, Number(n.trim()) || 10)));
  const maxVal = Math.max(...nums.map(n => n * mult), 1);
  const bars = document.getElementById('bars');
  bars.innerHTML = nums.map((n, i) => {{
    const scaled = n * mult;
    const h = Math.round((scaled / maxVal) * 120);
    const active = i === activeIdx ? 'bg-amber-400 ring-2 ring-white' : 'bg-sky-500';
    return `<div class="flex-1 flex flex-col items-center gap-1">
      <span class="text-[10px] text-slate-300">${{scaled}}</span>
      <div class="w-full ${{active}} rounded-t transition-all duration-300" style="height:${{h}}px"></div>
      <span class="text-[10px] text-slate-500">[${{i}}]</span>
    </div>`;
  }}).join('');
}}
function stepNext() {{
  const len = document.getElementById('arrInput').value.split(',').length;
  activeIdx = (activeIdx + 1) % len;
  document.getElementById('stepInfo').textContent = `Step ${{activeIdx + 1}}: Inspecting node index [${{activeIdx}}] for "${{ {safe_topic!r} }}"`;
  render();
}}
function resetStep() {{ activeIdx = -1; document.getElementById('stepInfo').textContent = 'Step 0: Reset complete.'; render(); }}
render();
</script>
</body>
</html>"""


LANG_NAMES = {
    "en": "English",
    "ta": "Tamil (தமிழ்)",
    "hi": "Hindi (हिंदी)",
    "te": "Telugu (తెలుగు)",
    "kn": "Kannada (ಕನ್ನಡ)",
    "ml": "Malayalam (മലയാളം)"
}

_whisper_model = None
_whisper_backend = None


def get_whisper_model():
    global _whisper_model, _whisper_backend
    if _whisper_model is not None:
        return _whisper_model, _whisper_backend
    local_small_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "whisper_models", "small")
    model_source = local_small_dir if os.path.exists(os.path.join(local_small_dir, "model.bin")) else "small"
    try:
        from faster_whisper import WhisperModel
        try:
            _whisper_model = WhisperModel(model_source, device="cpu", compute_type="int8")
        except Exception:
            _whisper_model = WhisperModel("base", device="cpu", compute_type="int8")
        _whisper_backend = "faster-whisper"
        return _whisper_model, _whisper_backend
    except Exception:
        pass
    try:
        import whisper
        _whisper_model = whisper.load_model("base")
        _whisper_backend = "openai-whisper"
        return _whisper_model, _whisper_backend
    except Exception:
        return None, None


def apply_language_instruction(prompt, lang="en"):
    lang = (lang or "en").strip().lower()
    lang_scripts = {
        "ta": "Tamil (தமிழ்)",
        "hi": "Hindi (हिंदी)",
        "te": "Telugu (తెలుగు)",
        "kn": "Kannada (ಕನ್ನಡ)",
        "ml": "Malayalam (മലയാളം)"
    }
    if lang in lang_scripts:
        return prompt + f"\n\nIMPORTANT LANGUAGE INSTRUCTION: Respond naturally in {lang_scripts[lang]} script. Keep technical keywords, programming terms, and Markdown headings clear."
    return prompt


def ask_gemini(custom_key, prompt, temperature=0.5, system_instruction=None):
    key_to_use = custom_key.strip() if custom_key else ENV_API_KEY
    if not key_to_use:
        return None, None

    client = genai.Client(
        api_key=key_to_use,
        http_options=types.HttpOptions(timeout=55000)
    )
    last_error = ""

    config_kwargs = {
        "temperature": temperature,
        "automatic_function_calling": types.AutomaticFunctionCallingConfig(disable=True)
    }
    if system_instruction:
        config_kwargs["system_instruction"] = system_instruction

    for model_name in GEMINI_MODELS:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(**config_kwargs)
            )
            return response.text, model_name
        except Exception as e:
            last_error = str(e)
            print(f"[Fallback] {model_name} unavailable ({last_error[:65]}...), trying next...")
            continue

    return None, last_error


# --- ROUTES ---

@app.route("/")
def index():
    careers_list = get_all_careers()
    has_env_key = bool(ENV_API_KEY)
    return render_template("index.html", careers=careers_list, has_env_key=has_env_key)


@app.route("/api/transcribe", methods=["POST"])
def transcribe_audio():
    """Offline Whisper Voice Recognition endpoint (en, ta, hi, te, kn, ml)."""
    if "audio" not in request.files:
        return jsonify({"error": "No audio file provided."}), 400

    audio_file = request.files["audio"]
    lang_hint = (request.form.get("language", "") or "").strip().lower()
    if lang_hint not in ("en", "ta", "hi", "te", "kn", "ml"):
        lang_hint = None

    model, backend = get_whisper_model()
    if model is None:
        return jsonify({"error": "Whisper model is not installed on the server.", "fallback": "browser"}), 503

    suffix = os.path.splitext(audio_file.filename or "audio.webm")[1] or ".webm"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            audio_file.save(tmp.name)
            tmp_path = tmp.name

        if backend == "faster-whisper":
            try:
                segments, info = model.transcribe(tmp_path, language=lang_hint, beam_size=5, vad_filter=True)
                text = " ".join(seg.text.strip() for seg in segments).strip()
            except Exception:
                segments, info = model.transcribe(tmp_path, language=lang_hint, beam_size=5, vad_filter=False)
                text = " ".join(seg.text.strip() for seg in segments).strip()
            detected = getattr(info, "language", None) or lang_hint or "en"
        else:
            result = model.transcribe(tmp_path, language=lang_hint)
            text = (result.get("text") or "").strip()
            detected = result.get("language") or lang_hint or "en"

        return jsonify({"text": text, "language": detected, "backend": backend})
    except Exception as e:
        return jsonify({"error": str(e), "fallback": "browser"}), 500
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


@app.route("/api/analyze", methods=["POST"])
def analyze():
    data = request.get_json() or {}
    job = data.get("job", "Software Engineer").strip()
    math_score = safe_int(data.get("math", 80), 80)
    science_score = safe_int(data.get("science", 80), 80)
    hours = max(1, safe_int(data.get("hours", 10), 10))
    accuracy = safe_int(data.get("accuracy", 80), 80)
    custom_key = data.get("api_key", "")
    profile = data.get("profile", {})
    lang = data.get("language", "en")

    user_skills = {
        "coding": safe_int(data.get("coding", 2), 2),
        "analytical": safe_int(data.get("analytical", 2), 2),
        "dsa": safe_int(data.get("dsa", 1), 1)
    }

    info = read_career(job)
    gap = find_gap(user_skills, info)
    top_recommendations = recommend_top_careers(math_score, science_score, user_skills, limit=4)

    multiplier = 2 if hours < 10 else 1
    steps = []
    for s, diff in gap.items():
        steps.append({
            "skill": s.upper(),
            "diff": diff,
            "weeks": diff * multiplier,
            "hours": hours
        })

    # Personalized learning path milestones
    skills_tokens = [sk.strip() for sk in info["key_skills"].split(",") if sk.strip()][:4]
    learning_path = [
        {
            "phase": "Phase 1: Core Foundations",
            "duration": f"{max(1, multiplier)}–{max(2, multiplier + 1)} Weeks",
            "focus": ", ".join(skills_tokens[:2]) if skills_tokens else "Core Fundamentals",
            "deliverable": f"Build a foundational mini-project in {skills_tokens[0] if skills_tokens else 'Python'}"
        },
        {
            "phase": "Phase 2: Applied Problem Solving",
            "duration": f"{max(2, multiplier + 1)}–{max(3, multiplier + 2)} Weeks",
            "focus": ", ".join(skills_tokens[2:]) if len(skills_tokens) > 2 else "Data Structures & Logic",
            "deliverable": f"Solve 25+ targeted problems & build an API/dashboard for {info['career']}"
        },
        {
            "phase": "Phase 3: Capstone & Portfolio",
            "duration": "2–3 Weeks",
            "focus": f"End-to-End {info['career']} Capstone",
            "deliverable": "Deploy a production-ready project with documentation & resume metrics"
        }
    ]

    temp = round(1.0 - (accuracy / 100.0) * 0.9, 2)
    mode_desc = (
        "hyper-strict, exact prerequisite matching and niche role focus"
        if accuracy >= 70
        else "broad, exploratory adjacent career options and flexible interdisciplinary paths"
    )

    stage = profile.get("stage", "College / Engineering")
    group_or_branch = profile.get("group", "")
    subjects_detail = profile.get("subjectsText", f"Math={math_score}, Science={science_score}")

    prompt = f"""
    Analyze this student/learner profile and provide tailored career guidance and a personalized learning path.
    Precision Mode ({accuracy}%): Focus on {mode_desc}.

    Education Stage: {stage} ({group_or_branch})
    Academic Marks / Metrics: {subjects_detail}
    Target Role: {info['career']}
    Required Education: {info['education']}
    Key Skills Needed: {info['key_skills']}
    Benchmark Check: Primary Quant/Math={math_score}/100 (Benchmark: {info['min_math']}), Core Domain/Science={science_score}/100 (Benchmark: {info['min_science']})
    Skill Gaps (0-4 scale): {gap}
    Weekly Study Budget: {hours} hours/week

    Provide a concise, well-formatted Markdown response covering:
    1. Stage-Specific Verdict & Realistic Timeline (tailored specifically for a {stage} learner)
    2. Personalized Week-by-Week Learning Path & 3 Specific Actionable Projects
    3. Top Free & Paid Course Recommendations
    """

    ai_insight, model_or_err = ask_gemini(custom_key, apply_language_instruction(prompt, lang), temperature=temp)

    if ai_insight and model_or_err:
        ai_insight = f"[Powered by {model_or_err}]\n\n{ai_insight}"
    else:
        ai_insight = build_offline_analysis(info, gap, hours, accuracy, f"{stage} — {subjects_detail}")

    return jsonify({
        "info": info,
        "gap": gap,
        "steps": steps,
        "top_recommendations": top_recommendations,
        "learning_path": learning_path,
        "academic_pass": (math_score >= info["min_math"] and science_score >= info["min_science"]),
        "ai_insight": ai_insight
    })


@app.route("/api/admission-assistant", methods=["POST"])
def admission_assistant():
    """AI Admission Assistant: Eligibility, Target Institutions, Exam Strategy & SOP Checklist."""
    data = request.get_json() or {}
    stage = data.get("stage", "12th Grade")
    score = safe_float(data.get("score", 85), 85.0)
    exam = data.get("exam", "JEE / Engineering Entrance").strip()
    exam_score = data.get("exam_score", "Not Taken Yet").strip()
    target_degree = data.get("target_degree", "B.Tech in AI & Data Science").strip()
    region = data.get("region", "India").strip()
    budget = data.get("budget", "Moderate / Public Universities").strip()
    custom_key = data.get("api_key", "")
    lang = data.get("language", "en")

    # Deterministic admission readiness score
    norm_score = score * 10 if score <= 10 else score
    readiness = min(98, max(35, round(norm_score * 0.85 + (12 if exam_score and exam_score.lower() != "not taken yet" else 4))))

    tier_label = (
        "Tier 1 / Competitive Merit Ready" if readiness >= 82
        else "Tier 2 / Strong Match & Target" if readiness >= 65
        else "Foundation Builder / Safe & Pathway Programs"
    )

    prompt = f"""
    Act as an expert AI University & College Admission Assistant.
    Applicant Profile:
    - Current Education Stage: {stage}
    - Academic Aggregate / CGPA: {score}
    - Entrance Exam & Score: {exam} ({exam_score})
    - Target Degree / Program: {target_degree}
    - Preferred Region: {region}
    - Budget Preference: {budget}

    Provide a structured Markdown admission plan with:
    1. **Eligibility & Admission Probability Assessment** ({tier_label})
    2. **Recommended Institutions (Reach, Match, Safe)** tailored to {region} and {budget}
    3. **Entrance Exam & Cutoff Strategy** for {exam}
    4. **Application & SOP / Document Checklist** with immediate next steps
    """

    ai_reply, model_or_err = ask_gemini(custom_key, apply_language_instruction(prompt, lang), temperature=0.45)

    if ai_reply and model_or_err:
        guidance = f"[Powered by {model_or_err}]\n\n{ai_reply}"
    else:
        guidance = f"""[Powered by Local Offline Engine]

### 1. Admission Readiness: {readiness}% ({tier_label})
- **Target Program:** {target_degree} ({region})
- **Entrance Track:** {exam} — Current status: `{exam_score}`
- **Budget Fit:** {budget}

### 2. Institution Shortlist Strategy
- **Reach (Ambitious):** Top national/global public institutes (IITs, NITs, IIITs, or top-50 global CS programs) — aim for top 5–10% percentile in {exam}.
- **Match (Realistic):** Reputed state/central universities and accredited private universities matching a `{score}` academic record.
- **Safe (Backup):** Open-merit degree programs with strong placement cells and lateral-entry options.

### 3. Essential Application Checklist
- [ ] Official Academic Transcripts & Mark Sheets ({stage})
- [ ] Entrance Exam Scorecard / Registration ({exam})
- [ ] Statement of Purpose (SOP) tailored to **{target_degree}**
- [ ] 2 Letters of Recommendation (LOR) & Portfolio/GitHub Links
- [ ] Scholarship / Fee-Waiver Financial Aid Forms
"""

    return jsonify({
        "readiness_score": readiness,
        "tier_label": tier_label,
        "guidance": guidance
    })


@app.route("/api/predict-performance", methods=["POST"])
def predict_performance():
    """Student Performance Prediction: Weighted forecast, risk tier, and intervention plan."""
    data = request.get_json() or {}
    student_name = data.get("name", "Student").strip()
    current_score = safe_float(data.get("current_score", 78), 78.0)
    attendance = safe_float(data.get("attendance", 85), 85.0)
    study_hours = safe_float(data.get("study_hours", 12), 12.0)
    assignment_rate = safe_float(data.get("assignment_rate", 80), 80.0)
    mock_avg = safe_float(data.get("mock_avg", 75), 75.0)
    custom_key = data.get("api_key", "")
    lang = data.get("language", "en")

    # Normalize if user entered CGPA <= 10
    is_cgpa = current_score <= 10
    base_pct = current_score * 10 if is_cgpa else current_score

    study_factor = min(100.0, (study_hours / 20.0) * 100.0)
    predicted_pct = round(
        base_pct * 0.40 +
        mock_avg * 0.25 +
        attendance * 0.15 +
        assignment_rate * 0.12 +
        study_factor * 0.08,
        1
    )
    predicted_pct = min(99.5, max(25.0, predicted_pct))
    predicted_cgpa = round(predicted_pct / 10.0, 2)
    delta = round(predicted_pct - base_pct, 1)

    if predicted_pct >= 80 and attendance >= 75:
        risk_level = "Low Risk (On Track for Distinction)"
        risk_color = "#10b981"
    elif predicted_pct >= 62 and attendance >= 65:
        risk_level = "Moderate (Needs Targeted Practice)"
        risk_color = "#fbbf24"
    else:
        risk_level = "High Risk (Immediate Intervention Needed)"
        risk_color = "#ef4444"

    prompt = f"""
    Analyze this student's performance metrics and provide a concise, actionable academic prediction report:
    - Student: {student_name}
    - Current Baseline: {base_pct}% (Predicted Final: {predicted_pct}% | Projected CGPA: {predicted_cgpa}/10)
    - Attendance: {attendance}%
    - Weekly Self-Study: {study_hours} hrs/week
    - Assignment Completion: {assignment_rate}%
    - Mock Test Average: {mock_avg}%
    - Risk Classification: {risk_level}

    Provide:
    1. **Performance Forecast Summary** (why the score is trending {'up' if delta >= 0 else 'down'} by {delta} pts)
    2. **Top 3 Bottlenecks & High-ROI Levers** to boost the score by +8–12%
    3. **7-Day Recovery / Acceleration Action Plan**
    """

    ai_reply, model_or_err = ask_gemini(custom_key, apply_language_instruction(prompt, lang), temperature=0.4)
    if ai_reply and model_or_err:
        analysis = f"[Powered by {model_or_err}]\n\n{ai_reply}"
    else:
        trend_word = "improve" if delta >= 0 else "dip"
        analysis = f"""[Powered by Local Offline Engine]

### 1. Forecast Summary for {student_name}
- **Predicted Final Score:** **{predicted_pct}%** (Projected CGPA: **{predicted_cgpa} / 10**)
- **Trend:** Expected to {trend_word} by **{delta:+.1f}%** relative to current baseline ({base_pct:.1f}%).
- **Risk Status:** {risk_level}

### 2. Key Optimization Levers
- **Attendance ({attendance}%):** {'Great consistency!' if attendance >= 80 else 'Raise attendance above 80% to avoid missing core concepts and internal marks.'}
- **Mock Tests ({mock_avg}%):** {'Strong test readiness.' if mock_avg >= 75 else 'Schedule 2 timed mock tests per week and review every wrong answer.'}
- **Assignments ({assignment_rate}%):** {'Solid submission rate.' if assignment_rate >= 85 else 'Clear pending assignments first for guaranteed internal grade points.'}

### 3. Next 7-Day Action Plan
- Dedicate **{max(10, round(study_hours + 3))} hrs/week** with 60% active recall / problem solving and 40% revision.
"""

    return jsonify({
        "predicted_pct": predicted_pct,
        "predicted_cgpa": predicted_cgpa,
        "delta": delta,
        "risk_level": risk_level,
        "risk_color": risk_color,
        "analysis": analysis
    })


@app.route("/api/analyze-resume", methods=["POST"])
def analyze_resume():
    """AI Resume Analyzer: ATS Score, Keyword Gap, Section Audit & AI Rewrites."""
    data = request.get_json() or {}
    resume_text = data.get("resume_text", "").strip()
    target_role = data.get("target_role", "Software Engineer").strip()
    custom_key = data.get("api_key", "")
    lang = data.get("language", "en")

    if not resume_text:
        return jsonify({"error": "Please paste your resume text or upload a .txt/.md resume file."}), 400

    info = read_career(target_role)
    role_keywords = [k.strip() for k in info["key_skills"].split(",") if k.strip()]
    extra_ats_keywords = ["Git", "SQL", "Python", "API", "Testing", "Project", "Agile", "Docker", "Algorithms"]
    check_keywords = list(dict.fromkeys(role_keywords + extra_ats_keywords))

    lower_resume = resume_text.lower()
    matched_kw = [kw for kw in check_keywords if kw.lower() in lower_resume]
    missing_kw = [kw for kw in check_keywords if kw.lower() not in lower_resume]

    # Deterministic ATS checks
    has_metrics = bool(re.search(r"\b\d+%|\b\d+x\b|\$\d+|\b\d+\s*(users|ms|requests|hours|students)", lower_resume))
    has_sections = sum(1 for sec in ["education", "experience", "project", "skill"] if sec in lower_resume)
    word_count = len(resume_text.split())
    length_score = 20 if 180 <= word_count <= 850 else 10
    kw_score = round((len(matched_kw) / max(len(check_keywords), 1)) * 45)
    metric_score = 20 if has_metrics else 6
    section_score = min(15, has_sections * 4)

    ats_score = min(98, max(20, kw_score + metric_score + section_score + length_score))

    prompt = f"""
    Act as an expert Technical Recruiter & ATS Resume Optimizer.
    Target Role: {target_role}
    Computed ATS Score: {ats_score}/100
    Matched Keywords: {matched_kw}
    Missing Keywords: {missing_kw}

    Resume Text:
    \"\"\"
    {resume_text[:4500]}
    \"\"\"

    Provide a sharp, structured Markdown review:
    1. **ATS & Recruiter First Impression**
    2. **Top Strengths & Critical Red Flags**
    3. **3 Concrete Bullet-Point Rewrites** (transform weak/vague lines into quantified XYZ-format impact bullets)
    4. **Priority Keywords & Projects to Add** for {target_role}
    """

    ai_reply, model_or_err = ask_gemini(custom_key, apply_language_instruction(prompt, lang), temperature=0.45)
    if ai_reply and model_or_err:
        critique = f"[Powered by {model_or_err}]\n\n{ai_reply}"
    else:
        critique = f"""[Powered by Local Offline Engine]

### 1. ATS Audit for {target_role} (Score: {ats_score}/100)
- **Word Count:** {word_count} words ({'Optimal range' if 180 <= word_count <= 850 else 'Consider tightening or expanding to 250-700 words'})
- **Quantified Impact Metrics:** {'Detected numerical impact metrics!' if has_metrics else 'Missing! Add numbers (e.g., "Reduced latency by 35%", "Built app for 200+ users").'}
- **Core Sections Found:** {has_sections}/4 (Education, Experience, Projects, Skills)

### 2. High-Impact Rewrite Template
- *Weak:* "Worked on a web app using Python."
- *Strong:* "Engineered a full-stack {target_role} analytics platform in Python & Flask, automating workflows and cutting manual processing time by 40%."

### 3. Next Steps
- Weave the missing keywords (**{', '.join(missing_kw[:6]) or 'None'}**) naturally into your **Projects** and **Technical Skills** sections.
"""

    return jsonify({
        "ats_score": ats_score,
        "matched_keywords": matched_kw,
        "missing_keywords": missing_kw,
        "word_count": word_count,
        "has_metrics": has_metrics,
        "critique": critique
    })


@app.route("/api/interview-prep", methods=["POST"])
def interview_prep():
    """AI Interview Preparation Assistant: Generate role questions & evaluate answers."""
    data = request.get_json() or {}
    action = data.get("action", "generate")
    role = data.get("role", "AI Engineer").strip()
    round_type = data.get("round_type", "Technical & Coding").strip()
    difficulty = data.get("difficulty", "Intermediate").strip()
    question = data.get("question", "").strip()
    answer = data.get("answer", "").strip()
    custom_key = data.get("api_key", "")
    lang = data.get("language", "en")

    if action == "generate":
        prompt = f"""
        Generate ONE realistic, high-value interview question for:
        - Target Role: {role}
        - Interview Round: {round_type}
        - Difficulty: {difficulty}

        Format your response in Markdown with:
        1. **Interview Question** (clear, specific, realistic)
        2. **What the Interviewer is Testing** (2 concise bullet points)
        3. **Quick Hint** (1 sentence without giving away the full answer)
        """
        ai_q, model_or_err = ask_gemini(custom_key, apply_language_instruction(prompt, lang), temperature=0.7)
        if ai_q and model_or_err:
            return jsonify({"question_md": f"[Powered by {model_or_err}]\n\n{ai_q}"})

        # Offline fallback questions by round
        offline_bank = {
            "Technical & Coding": f"Explain how you would design and optimize a core data pipeline or API endpoint for a **{role}** production system, including time/space trade-offs and error handling.",
            "DSA & Problem Solving": f"Given an unsorted array of integers and a target sum, how would you find all unique pairs in O(n) time? Walk through edge cases for a **{role}** interview.",
            "System Design / Architecture": f"Design a scalable, fault-tolerant service for a **{role}** use case handling 10,000 requests/second. Discuss caching, database indexing, and bottlenecks.",
            "Behavioral / HR": f"Tell me about a time you faced a tight deadline or technical disagreement on a project. How did you resolve it and what measurable outcome did you achieve?"
        }
        q_text = offline_bank.get(round_type, offline_bank["Technical & Coding"])
        return jsonify({
            "question_md": f"""[Powered by Local Offline Engine]

### Interview Question ({difficulty} • {round_type})
{q_text}

- **Testing:** Clarity of thought, trade-off analysis, and real-world applicability for **{role}**.
- **Hint:** Structure your response using *Context -> Approach -> Trade-offs -> Result*.
"""
        })

    # action == "evaluate"
    if not answer:
        return jsonify({"error": "Please write your answer before requesting evaluation."}), 400

    prompt = f"""
    Evaluate this candidate's interview answer:
    - Target Role: {role}
    - Round: {round_type} ({difficulty})
    - Question: {question}
    - Candidate's Answer: {answer}

    Provide structured Markdown feedback:
    1. **Score: X/10** with a 1-sentence verdict
    2. **Strengths** (what worked well)
    3. **Missing Points & Improvements** (specific technical or structural gaps)
    4. **Model Ideal Answer** (concise, high-scoring example response)
    """
    ai_eval, model_or_err = ask_gemini(custom_key, apply_language_instruction(prompt, lang), temperature=0.4)
    if ai_eval and model_or_err:
        return jsonify({"evaluation_md": f"[Powered by {model_or_err}]\n\n{ai_eval}"})

    wc = len(answer.split())
    score = min(9, max(4, 5 + (2 if wc >= 40 else 0) + (2 if any(k in answer.lower() for k in ["because", "trade-off", "complexity", "result", "o(", "scale", "example"]) else 0)))
    return jsonify({
        "evaluation_md": f"""[Powered by Local Offline Engine]

### Evaluation Score: {score}/10
- **Length & Depth:** {wc} words ({'Good detail' if wc >= 35 else 'Try expanding with concrete examples and metrics'}).
- **Strengths:** Addresses the core prompt for **{role}**.
- **How to Score 9+/10:** Explicitly state time/space complexity or measurable outcomes, mention at least one edge case, and summarize the final trade-off clearly.
"""
    })


@app.route("/api/generate-visual", methods=["POST"])
def generate_visual():
    """Universal Visual Topic Studio Endpoint: Generates live interactive HTML/JS playgrounds."""
    data = request.get_json() or {}
    topic = data.get("topic", "Python List Slicing & Indexing").strip()
    platform = data.get("platform", "Auto-Detect").strip()
    previous_code = data.get("previous_code", "").strip()
    custom_key = data.get("api_key", "")
    profile = data.get("profile", {})

    stage = profile.get("stage", "Student")
    target_job = profile.get("job", "Software Developer")

    prompt = (
        f"Learner Context: {stage} aiming for {target_job}.\n"
        f"Language / Platform Focus: {platform}\n"
        f"Topic to Visualize: {topic}\n"
        f"Build a rich interactive visual playground with live changeable values (sliders/inputs/toggles) "
        f"and a step-by-step execution inspector showing exact commands/syntax."
    )

    if previous_code:
        prompt += (
            f"\n\nITERATIVE UPDATE REQUEST: Modify and enhance the existing interactive HTML app below "
            f"according to the new instruction above while keeping existing working controls intact:\n"
            f"```html\n{previous_code}\n```"
        )

    raw_reply, model_or_err = ask_gemini(
        custom_key,
        prompt,
        temperature=0.35,
        system_instruction=VISUAL_SYSTEM_PROMPT
    )

    if not raw_reply:
        return jsonify({
            "explanation": "Running in **Offline Demo Sandbox** (add your Gemini API Key in **Settings** to generate custom AI visualizations for any language or topic).",
            "html_code": build_offline_visual(topic),
            "model": "Offline Sandbox"
        })

    html_match = re.search(r"```html\s*(.*?)\s*```", raw_reply, re.DOTALL | re.IGNORECASE)
    if html_match:
        html_code = html_match.group(1).strip()
        explanation = re.sub(r"```html.*?```", "", raw_reply, flags=re.DOTALL | re.IGNORECASE).strip()
    elif "<!DOCTYPE html>" in raw_reply or "<html" in raw_reply:
        start = raw_reply.find("<!DOCTYPE html>") if "<!DOCTYPE html>" in raw_reply else raw_reply.find("<html")
        html_code = raw_reply[start:].strip()
        explanation = raw_reply[:start].strip()
    else:
        html_code = build_offline_visual(topic)
        explanation = raw_reply

    return jsonify({
        "explanation": explanation or f"Interactive visual playground generated for **{topic}**.",
        "html_code": html_code,
        "model": model_or_err
    })


@app.route("/api/chat-history", methods=["GET", "DELETE"])
def chat_history_api():
    conn = get_db()
    if request.method == "DELETE":
        conn.execute("DELETE FROM chat_history")
        conn.commit()
        conn.close()
        return jsonify([])
    rows = [dict(r) for r in conn.execute("SELECT * FROM chat_history ORDER BY id ASC LIMIT 60").fetchall()]
    conn.close()
    return jsonify(rows)


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json() or {}
    message = data.get("message", "")
    profile = data.get("profile", {})
    custom_key = data.get("api_key", "")
    lang = data.get("language", "en")

    if not (custom_key.strip() or ENV_API_KEY):
        return jsonify({
            "reply": "⚠️ **No API key detected.** Click **🔑 Set Key** above or open **⚙️ Settings** to paste your Gemini API key. An API key is required for live AI chat."
        })

    ts = datetime.now().strftime("%H:%M")
    conn = get_db()
    recent = [dict(r) for r in conn.execute("SELECT role, message FROM chat_history ORDER BY id DESC LIMIT 6").fetchall()]
    conn.execute("INSERT INTO chat_history (role, message, lang, timestamp) VALUES (?, ?, ?, ?)", ("user", message, lang, ts))
    conn.commit()
    conn.close()

    system_context = f"""
    You are an expert, encouraging Career & Education Advisor.
    Current User Profile:
    - Name: {profile.get('name', 'Student')}
    - Highest Education / Stage: {profile.get('stage', 'College / Engineering')}
    - Stream / Department: {profile.get('group', 'General')}
    - Subject Marks / Academic Record: {profile.get('subjectsText', 'Not specified')}
    - Target Role: {profile.get('job', 'Tech Role')}
    - Weekly Study Hours: {profile.get('hours', 10)} hrs/week
    Recent Conversation: {json.dumps(list(reversed(recent)))}
    Keep answers concise, practical, and structured with Markdown bullet points.
    """

    reply, model_or_err = ask_gemini(custom_key, apply_language_instruction(f"{system_context}\n\nUser Question: {message}", lang), temperature=0.6)

    if reply is None:
        return jsonify({
            "reply": f"⚠️ **Network / Connection Error:** Could not reach Google Gemini servers ({model_or_err}). Check your API key and internet connection."
        })

    conn = get_db()
    conn.execute("INSERT INTO chat_history (role, message, lang, timestamp) VALUES (?, ?, ?, ?)", ("assistant", reply, lang, datetime.now().strftime("%H:%M")))
    conn.commit()
    conn.close()
    return jsonify({"reply": reply})


def _haversine_km(lat1, lon1, lat2, lon2):
    import math
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


@app.route("/api/nearby-campuses", methods=["POST"])
def nearby_campuses():
    d = request.get_json() or {}
    lat = d.get("lat")
    lon = d.get("lon")
    query = (d.get("query", "") or "").strip()
    radius_m = int(d.get("radius_m") or 15000)
    location_label = query or (f"GPS ({round(float(lat), 4)}, {round(float(lon), 4)})" if lat is not None and lon is not None else "Nearby")
    headers = {"User-Agent": "CareerOS-Navigator/1.0"}

    places = []
    seen_names = set()

    try:
        if lat is not None and lon is not None:
            q = f"""
            [out:json][timeout:18];
            (
              node["amenity"~"university|college|library|school|training|prep_school|research_institute"](around:{radius_m},{lat},{lon});
              way["amenity"~"university|college|library|school|training|prep_school|research_institute"](around:{radius_m},{lat},{lon});
              relation["amenity"~"university|college|library|school|training|prep_school|research_institute"](around:{radius_m},{lat},{lon});
              node["building"~"university|college"](around:{radius_m},{lat},{lon});
              way["building"~"university|college"](around:{radius_m},{lat},{lon});
            );
            out center 60;
            """
        elif query:
            safe_q = re.sub(r'["\\]', "", query)
            q = f"""
            [out:json][timeout:18];
            area["name"~"{safe_q}",i]->.searchArea;
            (
              node["amenity"~"university|college|library|school|training|prep_school|research_institute"](area.searchArea);
              way["amenity"~"university|college|library|school|training|prep_school|research_institute"](area.searchArea);
              node["building"~"university|college"](area.searchArea);
              way["building"~"university|college"](area.searchArea);
            );
            out center 60;
            """
        else:
            q = None

        if q:
            r = requests.post("https://overpass-api.de/api/interpreter", data={"data": q}, headers=headers, timeout=18)
            for el in r.json().get("elements", []):
                tags = el.get("tags", {})
                name = (tags.get("name") or tags.get("name:en") or "").strip()
                if not name:
                    continue
                norm = name.lower()
                if norm in seen_names:
                    continue
                seen_names.add(norm)

                plat = el.get("lat") or el.get("center", {}).get("lat")
                plon = el.get("lon") or el.get("center", {}).get("lon")
                if plat is None or plon is None:
                    continue

                raw_type = tags.get("amenity") or tags.get("building") or "college"
                atype = raw_type.replace("_", " ").title()
                dist_km = _haversine_km(float(lat), float(lon), float(plat), float(plon)) if (lat is not None and lon is not None) else None
                addr_parts = [tags.get("addr:street"), tags.get("addr:suburb"), tags.get("addr:city")]
                addr_str = ", ".join(p for p in addr_parts if p) or tags.get("addr:full") or f"{round(float(plat), 4)}, {round(float(plon), 4)}"
                places.append({
                    "id": len(places) + 1,
                    "name": name,
                    "type": atype,
                    "distance_km": dist_km,
                    "address": addr_str,
                    "phone": tags.get("phone") or tags.get("contact:phone") or "View on Google Maps",
                    "maps_url": f"https://www.google.com/maps/search/?api=1&query={plat},{plon}"
                })
    except Exception:
        pass

    if lat is not None and lon is not None:
        places.sort(key=lambda x: x["distance_km"] if x["distance_km"] is not None else 999)
    places = places[:40]

    # Gemini fallback if Overpass returned nothing (e.g. rate-limit or unmapped area)
    if not places:
        custom_key = (d.get("api_key", "") or "").strip()
        if custom_key or ENV_API_KEY:
            loc_desc = query or (f"latitude {lat}, longitude {lon}" if lat is not None and lon is not None else "Coimbatore, Tamil Nadu")
            prompt = f"""List 10 real colleges, universities, polytechnics, libraries, and coaching institutes near {loc_desc}.
Return ONLY a JSON array of objects with keys: "name", "type" (College/University/Library/Coaching/School), "address"."""
            raw, _ = ask_gemini(custom_key, prompt, temperature=0.3)
            if raw:
                try:
                    cleaned = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                    items = json.loads(cleaned)
                    for idx, it in enumerate(items[:15]):
                        nm = (it.get("name") or "").strip()
                        if not nm:
                            continue
                        places.append({
                            "id": idx + 1,
                            "name": nm,
                            "type": (it.get("type") or "College").title(),
                            "distance_km": None,
                            "address": it.get("address") or loc_desc,
                            "phone": "View on Google Maps",
                            "maps_url": f"https://www.google.com/maps/search/?api=1&query={requests.utils.quote(nm + ' ' + loc_desc)}"
                        })
                except Exception:
                    pass

    # Prioritize Sri Eshwar College of Engineering (SECE) when using GPS near Coimbatore/Kondampatty or searching Coimbatore
    sece_lat, sece_lon = 10.8278, 77.0604
    q_low = query.lower()
    in_coimbatore_query = any(k in q_low for k in ["coimbatore", "kondampatty", "kinathukadavu", "eshwar", "sece", "pollachi"])
    near_sece_gps = (lat is not None and lon is not None and _haversine_km(float(lat), float(lon), sece_lat, sece_lon) <= 40.0)
    if in_coimbatore_query or near_sece_gps:
        places = [p for p in places if "eshwar" not in p["name"].lower() and "sece" not in p["name"].lower()]
        sece_dist = _haversine_km(float(lat), float(lon), sece_lat, sece_lon) if (lat is not None and lon is not None) else None
        places.insert(0, {
            "id": 0,
            "name": "Sri Eshwar College of Engineering (SECE)",
            "type": "Engineering College",
            "is_home_campus": True,
            "distance_km": sece_dist,
            "address": "Kondampatty (Post), Vadasithur (Via), Kinathukadavu, Coimbatore, Tamil Nadu 641202",
            "phone": "View on Google Maps",
            "maps_url": f"https://www.google.com/maps/search/?api=1&query={sece_lat},{sece_lon}"
        })
        places = places[:40]

    return jsonify({
        "places": places,
        "location_label": location_label,
        "lat": lat,
        "lon": lon,
        "count": len(places)
    })


@app.route("/api/campus-details", methods=["POST"])
def campus_details():
    d = request.get_json() or {}
    name = d.get("name", "Institution")
    ftype = d.get("type", "College")
    address = d.get("address", "")
    custom_key = d.get("api_key", "")
    lang = d.get("language", "en")

    if not (custom_key.strip() or ENV_API_KEY):
        return jsonify({
            "summary": f"{name} ({ftype}) located at {address}. Configure your Gemini API key in Settings for AI-fetched programs and admission tips.",
            "highlights": ["Academic Programs", "Library & Labs", "Placement Cell", "Scholarship Support"],
            "programs": ["Undergraduate / Degree Tracks", "Skill Certification & Workshops", "Competitive Exam Prep"]
        })

    prompt = apply_language_instruction(f"""Provide concise academic & career guidance details for "{name}" ({ftype}, location: {address}).
Return ONLY JSON with keys:
- "summary": 2-sentence overview
- "highlights": list of 4 short facility/career highlights
- "programs": list of 3 relevant programs or study tracks""", lang)
    raw, _ = ask_gemini(custom_key, prompt, temperature=0.4)
    if raw:
        try:
            cleaned = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
            return jsonify(json.loads(cleaned))
        except Exception:
            pass
    return jsonify({
        "summary": f"{name} offers structured academic programs, study resources, and career preparation.",
        "highlights": ["Academic Guidance", "Study Resources", "Career Counseling", "Peer Community"],
        "programs": ["Core Foundation", "Skill Specialization", "Placement Readiness"]
    })


@app.route("/api/export-timetable", methods=["POST"])
def export_timetable():
    data = request.get_json() or {}
    schedule = data.get("schedule", [])

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Date", "Day", "Time Slot", "Activity / Exam / Shift", "Category", "Status"])

    for item in schedule:
        status = "Completed" if item.get("completed") else "Pending"
        writer.writerow([
            item.get("date", "Not Set"),
            item.get("day", ""),
            item.get("time", ""),
            item.get("title", ""),
            item.get("category", "Study"),
            status
        ])

    csv_data = output.getvalue()
    return Response(
        csv_data,
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment;filename=My_Smart_Study_Timetable.csv"}
    )


@app.route("/api/export-students", methods=["POST"])
def export_students():
    data = request.get_json() or {}
    students = data.get("students", [])

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Student Name", "Stage", "Stream/Dept", "Target Role", "Score/CGPA", "Attendance (%)", "Weekly Hours", "Status"])

    for st in students:
        writer.writerow([
            st.get("name", ""),
            st.get("stage", ""),
            st.get("group", ""),
            st.get("job", ""),
            st.get("score", ""),
            st.get("attendance", ""),
            st.get("hours", ""),
            st.get("status", "Active")
        ])

    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment;filename=Smart_Student_Records.csv"}
    )


if __name__ == "__main__":
    app.run(debug=True, port=5000)
