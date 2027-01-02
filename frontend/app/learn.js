const PROG_KEY = "tsz_learn_progress_v1";
const WEAK_KEY = "tsz_weak_keys_v1";

const LESSONS = [
  { id: "orientation", title: "Keyboard Orientation & Posture", keys: "F J · Home Position", desc: "Set up a relaxed, balanced posture and locate the raised F and J anchors.", lines: [
    "Sit tall, relax your shoulders, and keep your wrists neutral.",
    "Place the left index finger on F and the right index finger on J.",
    "Keep your eyes on the screen and let your fingers return to home position."
  ]},
  { id: "home-row", title: "Home Row", keys: "ASDF JKL;", desc: "Build muscle memory on anchor keys with index fingers on F and J.", lines: [
    "asdf jkl; asdf jkl; fjdk slaj fjdk slaj",
    "dad sad fad lad ask flask fall all hall",
    "a glad lad had a small flask; ask dad"
  ]},
  { id: "top-row", title: "Top Row", keys: "QWERTY UIOP", desc: "Reach upward smoothly from the home row without lifting your wrists.", lines: [
    "qwer tyui op qwer tyui op qwer uiop",
    "type your quit trip pore wire true pure",
    "write a quiet report with proper power"
  ]},
  { id: "bottom-row", title: "Bottom Row", keys: "ZXCV BNM,./", desc: "Control lower-row reaches with curled fingers and steady rhythm.", lines: [
    "zxcv bnm, ./ zxcv bnm, ./ vmbc xzn,",
    "zinc cave brave move name main back van",
    "calm men can move a big box, then rest."
  ]},
  { id: "shift-caps", title: "Shift, Caps & Punctuation", keys: "A–Z : \" ' ? !", desc: "Use the opposite-hand Shift key for capitals and crisp punctuation.", lines: [
    "Hello! Typing well builds real speed.",
    "SSC, RRB, and Bank exams require focus.",
    "Practice daily: \"Accuracy first, then WPM!\""
  ]},
  { id: "numbers", title: "Numbers & Basic Symbols", keys: "0–9 @ # % - =", desc: "Keep eyes on the screen while reaching the number row confidently.", lines: [
    "1234 5678 90 100% 2026 2027 45-60 = 15",
    "Call #42 at 9:30 AM; fee is 10% + 5%.",
    "Ref ID: TSZ-2027-0102 | Target: 35 WPM"
  ]},
  { id: "common-words", title: "Common Words & Rhythm", keys: "Everyday Words", desc: "Build smooth movement through frequently used words and letter combinations.", lines: [
    "the and that with have from this people should",
    "there their which would about after before",
    "People should work together with focus and care."
  ]},
  { id: "punctuation", title: "Punctuation & Sentence Flow", keys: ", . ; : ? !", desc: "Practise punctuation, spacing and natural sentence rhythm.", lines: [
    "Wait, read, think; then type with care.",
    "The notice says: \"Practice daily, improve steadily.\"",
    "Can accuracy, rhythm, and focus improve your result? Yes!"
  ]},
  { id: "accuracy-drills", title: "Accuracy Challenge", keys: "Mixed Keyboard", desc: "Reduce repeated errors before increasing your typing speed.", lines: [
    "A clear plan, steady practice and careful review improve performance.",
    "Candidates should read the passage accurately and maintain a consistent pace.",
    "Small improvements made every day create lasting progress."
  ]},
  { id: "speed-drills", title: "Exam Speed Builders (35–50 WPM)", keys: "Mixed Drills", desc: "Sustained flow passages modeled on real government typing tests.", lines: [
    "Consistent daily practice trains your fingers to glide across the keyboard smoothly.",
    "Focus on steady rhythm and minimal errors so your net speed climbs past forty WPM.",
    "Stay calm under the timer, read one word ahead, and trust your touch typing habits."
  ]}
];

const ROWS = [
  ["`","1","2","3","4","5","6","7","8","9","0","-","="],
  ["q","w","e","r","t","y","u","i","o","p","[","]","\\"],
  ["a","s","d","f","g","h","j","k","l",";","'"],
  ["z","x","c","v","b","n","m",",",".","/"],
  [" "]
];

const FINGERS = {
  "`":"Left Pinky","1":"Left Pinky","q":"Left Pinky","a":"Left Pinky","z":"Left Pinky",
  "2":"Left Ring","w":"Left Ring","s":"Left Ring","x":"Left Ring",
  "3":"Left Middle","e":"Left Middle","d":"Left Middle","c":"Left Middle",
  "4":"Left Index","5":"Left Index","r":"Left Index","t":"Left Index","f":"Left Index","g":"Left Index","v":"Left Index","b":"Left Index",
  "6":"Right Index","7":"Right Index","y":"Right Index","u":"Right Index","h":"Right Index","j":"Right Index","n":"Right Index","m":"Right Index",
  "8":"Right Middle","i":"Right Middle","k":"Right Middle",",":"Right Middle",
  "9":"Right Ring","o":"Right Ring","l":"Right Ring",".":"Right Ring",
  "0":"Right Pinky","-":"Right Pinky","=":"Right Pinky","p":"Right Pinky","[":"Right Pinky","]":"Right Pinky","\\":"Right Pinky",";":"Right Pinky","'":"Right Pinky","/":"Right Pinky",
  " ":"Thumb · Space"
};

const loadJSON = (k) => { try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch { return {}; } };
const saveJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const starsFor = (acc, wpm) => acc >= 96 && wpm >= 30 ? 3 : acc >= 90 && wpm >= 20 ? 2 : acc >= 75 ? 1 : 0;
const normKey = (ch) => (ch || "").toLowerCase();

function keyAcc(stat) {
  const h = stat?.h || 0, m = stat?.m || 0, t = h + m;
  return t ? Math.round((h / t) * 100) : null;
}

function topWeakKeys(stats) {
  return Object.entries(stats)
    .map(([k, v]) => {
      const h = v.h || 0, m = v.m || 0, t = h + m;
      return { key: k, hits: h, misses: m, total: t, acc: t ? (h / t) * 100 : 100, missRate: t ? m / t : 0 };
    })
    .filter((x) => x.total > 0 && x.misses > 0)
    .sort((a, b) => b.missRate - a.missRate || b.misses - a.misses)
    .slice(0, 8);
}

function buildWeakDrill(stats) {
  const weak = topWeakKeys(stats).map((item) => item.key.toLowerCase());
  const words = ["safe","fall","ask","glass","flag","half","shall","flash","skill","still","small","class","basic","focus","quick","quiet","write","right","learn","clear","daily","steady","hands","press","space","train","start","smart","practice","accurate","better","people","report","result","typing","strong","simple","calm","work","form","read","time","name","make","move","look","feel","good","great","letter","number","lesson","keyboard","candidate","success","improve","progress"];
  if (!weak.length) return ["asdf jkl; fall ask; safe hands;","a small task asks all staff to stay calm","steady practice builds skill and confidence"];
  const ranked = words.map((word) => ({ word, score: [...word].reduce((sum, ch) => sum + (weak.includes(ch) ? 1 : 0), 0) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.word.length - b.word.length);
  const selected = ranked.slice(0, 20).map((item) => item.word);
  if (!selected.length) {
    return [
      "Use a calm, even rhythm; keep your eyes on the text.",
      "Press each key gently, release it, and return to home position.",
      "Practise spaces, commas, full stops, numbers, and symbols with care."
    ];
  }
  return [selected.slice(0, 7).join(" "), selected.slice(7, 14).join(" "), selected.slice(14).join(" ") + ". Keep a steady rhythm and return each finger to its home position." ];
}

export async function renderLearnPage({ nav, footer, root = "" }) {
  const app = document.getElementById("app");
  if (!app) return;
  document.title = "Touch Typing Academy | TypingSkillZone";

  let progress = loadJSON(PROG_KEY);
  let weakStats = loadJSON(WEAK_KEY);
  let activeLesson = LESSONS[0];
  let sessionDuration = 3;
  let deadlineMs = 0;
  let isCustomDrill = false;
  let heatmap = true;
  let text = activeLesson.lines.join(" ");
  let typed = "";
  let startMs = 0;
  let sessionKeys = {};
  let finished = false;
  let timerId = null;
  let viewMode = "catalogue";
  let catalogueScrollY = 0;

  const stopTimer = () => { if (timerId) { clearInterval(timerId); timerId = null; } };
  const resetSession = () => { stopTimer(); typed = ""; startMs = 0; deadlineMs = 0; sessionKeys = {}; finished = false; text = activeLesson.lines.join(" "); };
  const completeSession = () => { if (finished) return; finished = true; stopTimer(); mergeSession(); if (!isCustomDrill) { const s = calcStats(); const prev = progress[activeLesson.id] || {}; const st = starsFor(s.acc, s.wpm); progress[activeLesson.id] = { stars: Math.max(prev.stars || 0, st), bestWpm: Math.max(prev.bestWpm || 0, s.wpm), bestAcc: Math.max(prev.bestAcc || 0, s.acc) }; saveJSON(PROG_KEY, progress); } };

  const calcStats = () => {
    const errs = [...typed].reduce((n, ch, i) => n + (ch === text[i] ? 0 : 1), 0);
    const total = typed.length;
    const acc = total ? Math.max(0, Math.round(((total - errs) / total) * 100)) : 100;
    const mins = startMs ? Math.max((Date.now() - startMs) / 60000, 1 / 60) : 0;
    const wpm = mins ? Math.max(0, Math.round(((total - errs) / 5) / mins)) : 0;
    return { errs, total, acc, wpm };
  };

  const mergeSession = () => {
    for (const [k, v] of Object.entries(sessionKeys)) {
      if (!weakStats[k]) weakStats[k] = { h: 0, m: 0 };
      weakStats[k].h += v.h || 0;
      weakStats[k].m += v.m || 0;
    }
    saveJSON(WEAK_KEY, weakStats);
    sessionKeys = {};
  };

  const renderLessonCards = () => LESSONS.map((l) => {
    const p = progress[l.id] || {};
    const st = p.stars || 0;
    const badge = "★".repeat(st) + "☆".repeat(3 - st);
    return `<button type="button" class="learn-card${!isCustomDrill && activeLesson.id === l.id ? " is-active" : ""}" data-lesson="${l.id}">
      <span class="learn-card-top"><strong>${esc(l.title)}</strong><span class="learn-stars" aria-label="${st} of 3 stars">${badge}</span></span>
      <span class="learn-card-keys">${esc(l.keys)}</span>
      <span class="learn-card-desc">${esc(l.desc)}</span>
      <span class="learn-card-meta">${p.bestWpm ? `Best: ${p.bestWpm} WPM · ${p.bestAcc || 0}%` : "Not started · Free"}</span>
    </button>`;
  }).join("");

  const renderKeyboard = () => {
    const nextChar = text[typed.length] || "";
    const target = normKey(nextChar);
    const hint = nextChar ? `${nextChar !== nextChar.toLowerCase() ? "Opposite-hand Shift + " : ""}${FINGERS[target] || "Standard finger"}` : "Lesson Complete";
    const rowsHtml = ROWS.map((row) => `<div class="learn-kb-row">${row.map((k) => {
      const cls = ["learn-key"];
      const fingerClass = {"Left Pinky":"finger-left-pinky","Left Ring":"finger-left-ring","Left Middle":"finger-left-middle","Left Index":"finger-left-index","Right Index":"finger-right-index","Right Middle":"finger-right-middle","Right Ring":"finger-right-ring","Right Pinky":"finger-right-pinky","Thumb · Space":"finger-thumb"};
      if (fingerClass[FINGERS[k]]) cls.push(fingerClass[FINGERS[k]]);
      if (k === " ") cls.push("learn-key--space");
      if (!finished && target === k) cls.push("learn-key--active");
      if (heatmap) {
        const a = keyAcc(weakStats[k]);
        if (a !== null) {
          if (a < 80) cls.push("learn-key--weak");
          else if (a < 94) cls.push("learn-key--amber");
          else cls.push("learn-key--strong");
        }
      }
      const label = k === " " ? "SPACE" : k.toUpperCase();
      return `<span class="${cls.join(" ")}" data-key="${esc(k)}">${label}</span>`;
    }).join("")}</div>`).join("");
    return `<div class="learn-kb-head">
      <span>Next key: <strong data-next-key>${nextChar === " " ? "SPACE" : esc(nextChar || "—")}</strong></span>
      <span class="learn-finger-pill" data-finger-hint>${esc(hint)}</span>
      <label class="learn-toggle"><input type="checkbox" data-heatmap ${heatmap ? "checked" : ""}> Heatmap mode</label>
    </div>
    <div class="learn-keyboard" aria-label="On-screen QWERTY keyboard">${rowsHtml}</div>
    <div class="learn-finger-legend" aria-label="Finger colour guide"><span class="finger-left-pinky">Left pinky</span><span class="finger-left-ring">Left ring</span><span class="finger-left-middle">Left middle</span><span class="finger-left-index">Left index</span><span class="finger-right-index">Right index</span><span class="finger-right-middle">Right middle</span><span class="finger-right-ring">Right ring</span><span class="finger-right-pinky">Right pinky</span></div>`;
  };

  const renderWeakMatrix = () => {
    const list = topWeakKeys(weakStats);
    const pills = list.length ? list.map((item) => {
      const cls = item.acc < 80 ? "is-weak" : item.acc < 94 ? "is-amber" : "is-strong";
      const lbl = item.key === " " ? "SPACE" : item.key.toUpperCase();
      return `<div class="weak-key-pill ${cls}"><strong>${esc(lbl)}</strong><span>${Math.round(item.acc)}%</span><small>${item.misses} miss${item.misses === 1 ? "" : "es"}</small></div>`;
    }).join("") : `<p class="learn-empty">Complete a lesson to populate your Adaptive Weak-Key Practice Matrix.</p>`;
    return `<section class="learn-panel" aria-labelledby="weak-title">
      <div class="learn-panel-head">
        <div><h2 id="weak-title">Adaptive Weak-Key Practice Matrix</h2><p>Keys ranked by your highest live miss rate from <code>tsz_weak_keys_v1</code>.</p></div>
        <div class="learn-panel-actions">
          <button type="button" class="button button-primary" data-drill-weak>Drill My Weak Keys</button>
          <button type="button" class="button button-secondary" data-clear-stats>Clear Stats</button>
        </div>
      </div>
      <div class="weak-keys-grid">${pills}</div>
    </section>`;
  };

  const renderChars = () => [...text].map((ch, i) => {
    const disp = ch === " " ? " " : esc(ch);
    if (i < typed.length) return `<span class="${typed[i] === ch ? "learn-char--ok" : "learn-char--err"}">${disp}</span>`;
    if (i === typed.length && !finished) return `<span class="learn-char--cur">${disp}</span>`;
    return `<span>${disp}</span>`;
  }).join("");

  const draw = () => {
    const { wpm, acc, errs } = calcStats();
    const idx = LESSONS.findIndex((l) => l.id === activeLesson.id);
    const nextLesson = LESSONS[(idx + 1) % LESSONS.length];
    const doneStars = finished ? starsFor(acc, wpm) : 0;
    const remaining = startMs ? Math.max(0, (deadlineMs - Date.now()) / 1000) : sessionDuration * 60;
    const completedLessons = LESSONS.filter((lesson) => (progress[lesson.id]?.stars || 0) > 0).length;
    const bestSpeed = Math.max(0, ...LESSONS.map((lesson) => progress[lesson.id]?.bestWpm || 0));
    const catalogueMarkup = `
      <div class="learn-banner">
        <div>
          <span class="learn-badge">Academy 2.0 · Free learning</span>
          <h1>Build effortless typing. One focused session at a time.</h1>
          <p>Follow a structured path from keyboard basics to exam-ready speed. Choose a lesson to open its own distraction-free practice room.</p>
        </div>
        <a class="learn-banner-link" href="${root}/exams">Explore Exam Tests →</a>
      </div>
      <section class="learn-overview" aria-label="Your learning overview">
        <div><span>Lessons completed</span><strong>${completedLessons}<small> / ${LESSONS.length}</small></strong></div>
        <div><span>Best recorded speed</span><strong>${bestSpeed}<small> WPM</small></strong></div>
        <div><span>Practice duration</span><strong>3 <small>or</small> 5<small> min</small></strong></div>
      </section>
      <div class="learn-section-heading"><div><span class="learn-section-kicker">YOUR LEARNING PATH</span><h2>Choose your next lesson</h2><p>Open any lesson to see its guidance, practice and results in a dedicated workspace.</p></div><span class="learn-lesson-count">${LESSONS.length} guided lessons</span></div>
      <section class="learn-lesson-grid" aria-label="Touch typing lessons">${renderLessonCards()}</section>
      <div data-weak-wrap>${renderWeakMatrix()}</div>`;
    const practiceMarkup = `
      <div class="learn-practice-top">
        <button type="button" class="learn-back-button" data-back-lessons><span aria-hidden="true">←</span> All lessons</button>
        <span class="learn-breadcrumb">Touch Typing Academy <span>/</span> ${esc(activeLesson.title)}</span>
      </div>
      <section class="learn-lesson-hero">
        <div class="learn-lesson-hero-copy">
          <span class="learn-badge">LESSON ${String(idx + 1).padStart(2,"0")} OF ${LESSONS.length} · ${isCustomDrill ? "PERSONALISED DRILL" : "GUIDED PRACTICE"}</span>
          <h1>${isCustomDrill ? "Your personalised weak-key drill" : esc(activeLesson.title)}</h1>
          <p>${isCustomDrill ? "A focused exercise built around the keys that need more practice." : esc(activeLesson.desc)}</p>
          <span class="learn-card-keys">${esc(activeLesson.keys)}</span>
        </div>
        <div class="learn-lesson-targets">
          <div><strong>03:00</strong><span>Quick focus</span></div>
          <div><strong>05:00</strong><span>Deep practice</span></div>
          <p>Accuracy first. Build speed with relaxed, consistent movement.</p>
        </div>
      </section>
      <section class="learn-panel learn-practice-panel">
        <div class="learn-panel-head">
          <div><span class="learn-section-kicker">PRACTICE SESSION</span><h2>${isCustomDrill ? "Adaptive weak-key practice" : "Your lesson workspace"}</h2><p>Choose a duration, then start typing. Your timer begins with your first keystroke.</p></div>
          <div class="learn-stats">
            <div class="learn-stat"><span>Net WPM</span><strong data-wpm>${wpm}</strong></div>
            <div class="learn-stat"><span>Accuracy</span><strong data-acc>${acc}%</strong></div>
            <div class="learn-stat"><span>Errors</span><strong data-err>${errs}</strong></div>
          </div>
        </div>
        <div class="learn-session-bar"><strong>Session duration</strong><div class="learn-duration-switch" role="group" aria-label="Practice duration"><button type="button" data-duration="3" aria-pressed="${sessionDuration === 3}" class="${sessionDuration === 3 ? "is-selected" : ""}">3 minutes</button><button type="button" data-duration="5" aria-pressed="${sessionDuration === 5}" class="${sessionDuration === 5 ? "is-selected" : ""}">5 minutes</button></div><span class="learn-countdown" data-timer>${Math.floor(remaining / 60)}:${String(Math.ceil(remaining) % 60).padStart(2,"0")}</span></div>
        <div class="learn-session-progress" role="progressbar" aria-label="Timed session progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${startMs ? Math.min(100, Math.round((1 - remaining / (sessionDuration * 60)) * 100)) : 0}"><span data-session-progress style="width:${startMs ? Math.min(100, Math.round((1 - remaining / (sessionDuration * 60)) * 100)) : 0}%"></span></div>
        <div class="learn-stage" tabindex="0" data-stage aria-label="Typing lesson stage">
          <div class="learn-text" data-text>${renderChars()}</div>
          <textarea class="learn-input" data-input rows="2" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Type the displayed lesson text" ${finished ? "disabled" : ""} placeholder="Click here and type the passage. Keep your eyes on the text above…"></textarea>
        </div>
        <div class="learn-controls">
          <button type="button" class="button button-secondary" data-restart>Restart session</button>
          ${finished ? `<span class="learn-done-badge">Complete! ${"★".repeat(doneStars)}${"☆".repeat(3 - doneStars)} · ${wpm} WPM · ${acc}%</span><button type="button" class="button button-primary" data-next="${nextLesson.id}">Next Lesson →</button>` : `<span class="learn-hint">Ready when you are · timer starts on your first keystroke</span>`}
        </div>
        <div class="learn-keyboard-section"><div class="learn-keyboard-title"><div><strong>Keyboard & finger guide</strong><span>Follow the highlighted key and use the suggested finger.</span></div></div><div data-kb-wrap>${renderKeyboard()}</div></div>
      </section>`;
    app.innerHTML = `${nav("learn")}<main class="learn-wrap container ${viewMode === "practice" ? "learn-wrap--practice" : "learn-wrap--catalogue"}">${viewMode === "catalogue" ? catalogueMarkup : practiceMarkup}</main>${footer()}`;

    const input = app.querySelector("[data-input]");
    const stage = app.querySelector("[data-stage]");
    const focusInput = () => { if (input && !finished) input.focus({ preventScroll: true }); };

    stage?.addEventListener("click", focusInput);
    input?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") event.preventDefault();
    });
    input?.addEventListener("paste", (event) => event.preventDefault());
    app.querySelector("[data-heatmap]")?.addEventListener("change", (e) => {
      heatmap = Boolean(e.target.checked);
      const wrap = app.querySelector("[data-kb-wrap]");
      if (wrap) wrap.innerHTML = renderKeyboard();
      draw();
    });

    app.querySelectorAll("[data-lesson]").forEach((btn) => btn.addEventListener("click", () => {
      const found = LESSONS.find((l) => l.id === btn.dataset.lesson);
      if (!found) return;
      catalogueScrollY = window.scrollY; activeLesson = found; isCustomDrill = false; viewMode = "practice"; resetSession();
      draw(); window.scrollTo({ top: 0, behavior: "instant" });
      app.querySelector("[data-input]")?.focus({ preventScroll: true });
    }));

    app.querySelector("[data-back-lessons]")?.addEventListener("click", () => { viewMode = "catalogue"; resetSession(); draw(); window.scrollTo({ top: catalogueScrollY, behavior: "instant" }); });

    app.querySelector("[data-restart]")?.addEventListener("click", () => {
      resetSession();
      draw();
      app.querySelector("[data-input]")?.focus({ preventScroll: true });
    });

    app.querySelector("[data-next]")?.addEventListener("click", (e) => {
      const nid = e.currentTarget.dataset.next;
      const found = LESSONS.find((l) => l.id === nid) || LESSONS[0];
      activeLesson = found; isCustomDrill = false; viewMode = "practice"; resetSession();
      draw();
      app.querySelector("[data-input]")?.focus({ preventScroll: true });
    });

    app.querySelector("[data-drill-weak]")?.addEventListener("click", () => {
      catalogueScrollY = window.scrollY; stopTimer(); isCustomDrill = true; viewMode = "practice";
      activeLesson = { ...activeLesson, lines: buildWeakDrill(weakStats) };
      resetSession();
      draw();
      app.querySelector("[data-input]")?.focus({ preventScroll: true });
    });

    app.querySelectorAll("[data-duration]").forEach((btn) => btn.addEventListener("click", () => { const value = Number(btn.dataset.duration); if (![3,5].includes(value) || value === sessionDuration) return; sessionDuration = value; resetSession(); draw(); }));

    app.querySelector("[data-clear-stats]")?.addEventListener("click", () => {
      weakStats = {}; saveJSON(WEAK_KEY, weakStats); resetSession();
      draw();
    });

    input?.addEventListener("input", () => {
      if (finished) return;
      const val = input.value;
      if (!startMs && val.length > 0) {
        startMs = Date.now();
        deadlineMs = startMs + sessionDuration * 60000;
        timerId = setInterval(() => { const s = calcStats(); const left = Math.max(0, (deadlineMs - Date.now()) / 1000); const w = app.querySelector("[data-wpm]"); const a = app.querySelector("[data-acc]"); const e = app.querySelector("[data-err]"); const t = app.querySelector("[data-timer]"); const bar = app.querySelector("[data-session-progress]"); if (w) w.textContent = String(s.wpm); if (a) a.textContent = s.acc + "%"; if (e) e.textContent = String(s.errs); if (t) t.textContent = Math.floor(Math.ceil(left) / 60) + ":" + String(Math.ceil(left) % 60).padStart(2,"0"); if (bar) bar.style.width = Math.min(100, Math.round((1 - left / (sessionDuration * 60)) * 100)) + "%"; if (left <= 0) { completeSession(); draw(); } }, 250);
      }
      if (val.length > typed.length) {
        for (let i = typed.length; i < Math.min(val.length, text.length); i++) {
          const exp = normKey(text[i]);
          if (!sessionKeys[exp]) sessionKeys[exp] = { h: 0, m: 0 };
          if (val[i] === text[i]) sessionKeys[exp].h += 1;
          else sessionKeys[exp].m += 1;
        }
      }
      if (val.length >= text.length) { const seed = activeLesson.lines.join(" "); while (text.length <= val.length) text += " " + seed; }
      typed = val;
      const textEl = app.querySelector("[data-text]");
      if (textEl) textEl.innerHTML = renderChars();
      const s = calcStats();
      const wEl = app.querySelector("[data-wpm]");
      const aEl = app.querySelector("[data-acc]");
      const eEl = app.querySelector("[data-err]");
      if (wEl) wEl.textContent = String(s.wpm);
      if (aEl) aEl.textContent = `${s.acc}%`;
      if (eEl) eEl.textContent = String(s.errs);

      const kb = app.querySelector("[data-kb-wrap]");
      if (kb) {
        const nextChar = text[typed.length] || "";
        const nextKey = normKey(nextChar);
        kb.querySelector(".learn-key--active")?.classList.remove("learn-key--active");
        let keyNode = null;
        for (const node of kb.querySelectorAll("[data-key]")) {
          if (node.dataset.key === nextKey) { keyNode = node; break; }
        }
        if (keyNode && !finished) keyNode.classList.add("learn-key--active");
        const nextLabel = kb.querySelector("[data-next-key]");
        if (nextLabel) nextLabel.textContent = nextChar === " " ? "SPACE" : (nextChar || "—");
        const fingerHint = kb.querySelector("[data-finger-hint]");
        if (fingerHint) fingerHint.textContent = nextChar
          ? (nextChar !== nextChar.toLowerCase() ? "Opposite-hand Shift + " : "") + (FINGERS[nextKey] || "Standard finger")
          : "Lesson Complete";
      }

      if (typed.length >= text.length) { completeSession(); draw(); }
    });

    if (input) input.value = typed;
  };

  draw();
}
