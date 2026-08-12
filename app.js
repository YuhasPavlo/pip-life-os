const STORAGE_KEY = "pip-life-os-v4";
const LEGACY_STORAGE_KEYS = ["pip-life-os-v2", "pip-life-os-v1"];

const defaultState = {
  character: {
    name: "PAVEL",
    totalXp: 0
  },
  quests: [],
  journal: [],
  skills: {
    Biology: 0,
    Robotics: 0,
    Engineering: 0,
    Math: 0,
    Czech: 0,
    English: 0,
    Physical: 0,
    Logistics: 0,
    Creativity: 0,
    Knowledge: 0
  }
};

let state = loadState();
let currentFilter = "all";
let toastTimer = null;

function loadState() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const key of LEGACY_STORAGE_KEYS) {
        const legacy = localStorage.getItem(key);
        if (legacy) {
          raw = legacy;
          break;
        }
      }
    }
    if (!raw) return structuredClone(defaultState);
    const merged = mergeState(JSON.parse(raw));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return structuredClone(defaultState);
  }
}

function mergeState(parsed) {
  return {
    ...structuredClone(defaultState),
    ...parsed,
    character: { ...defaultState.character, ...(parsed.character || {}) },
    skills: { ...defaultState.skills, ...(parsed.skills || {}) }
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
}

function levelFromXp(totalXp) {
  let level = 1;
  let spent = 0;
  let need = xpNeeded(level);

  while (totalXp >= spent + need) {
    spent += need;
    level += 1;
    need = xpNeeded(level);
  }

  return { level, current: totalXp - spent, need };
}

function xpNeeded(level) {
  return Math.round(100 * Math.pow(level, 1.28));
}

function skillLevel(xp) {
  let level = 1;
  let spent = 0;
  let need = Math.round(70 * Math.pow(level, 1.25));

  while (xp >= spent + need) {
    spent += need;
    level++;
    need = Math.round(70 * Math.pow(level, 1.25));
  }

  return { level, current: xp - spent, need };
}

function renderAll() {
  renderHome();
  renderQuests();
  renderSkills();
  renderJournal();
  renderVault();
  fillSkillSelect();
  saveState();
}

function renderHome() {
  const lv = levelFromXp(state.character.totalXp);

  document.getElementById("characterName").textContent = state.character.name;
  document.getElementById("levelValue").textContent = lv.level;
  document.getElementById("xpText").textContent = `${lv.current} / ${lv.need} XP`;
  document.getElementById("xpBar").style.width = `${Math.min(100, (lv.current / lv.need) * 100)}%`;

  const main = state.quests.find(q => q.type === "main" && !q.done);
  document.getElementById("mainQuestHome").innerHTML = main
    ? `<div class="mini-item"><div class="mini-title">${escapeHtml(main.title)}</div><div class="mini-meta">${main.xp} XP · ${escapeHtml(main.skill)}</div></div>`
    : `<div class="empty-state">Нет активного главного квеста</div>`;

  const active = state.quests.filter(q => !q.done).slice(0, 5);
  document.getElementById("todayQuests").innerHTML = active.length
    ? active.map(q => `<div class="mini-item"><div class="mini-title">○ ${escapeHtml(q.title)}</div><div class="mini-meta">${q.type.toUpperCase()} · ${q.xp} XP</div></div>`).join("")
    : `<div class="empty-state">Активных квестов нет</div>`;

  const top = Object.entries(state.skills).sort((a,b) => b[1] - a[1]).slice(0, 5);
  document.getElementById("homeSkills").innerHTML = top.map(([name, xp]) => {
    const s = skillLevel(xp);
    return `<div class="mini-item"><div class="row spread"><span class="mini-title">${name}</span><span>LVL ${s.level}</span></div><div class="mini-meta">${xp} total XP</div></div>`;
  }).join("");

  const latest = [...state.journal].sort((a,b) => b.createdAt - a.createdAt)[0];
  document.getElementById("latestJournal").innerHTML = latest
    ? `<div class="mini-title">${escapeHtml(latest.title || formatDate(latest.createdAt))}</div>
       <div class="mini-meta">${formatDate(latest.createdAt)} · mood ${latest.mood}/10</div>
       <div style="margin-top:8px;line-height:1.55">${escapeHtml(trimText(latest.text, 220))}</div>`
    : `<div class="empty-state">Записей пока нет</div>`;
}

function renderQuests() {
  const container = document.getElementById("questList");
  let list = [...state.quests].sort((a,b) => Number(a.done) - Number(b.done) || b.createdAt - a.createdAt);

  if (currentFilter === "main") list = list.filter(q => q.type === "main" && !q.done);
  if (currentFilter === "side") list = list.filter(q => q.type === "side" && !q.done);
  if (currentFilter === "done") list = list.filter(q => q.done);

  if (!list.length) {
    container.innerHTML = `<div class="card empty-state">Здесь пока ничего нет.</div>`;
    return;
  }

  container.innerHTML = list.map(q => `
    <article class="quest ${q.done ? "done" : ""}">
      <div class="quest-title">${q.done ? "✓ " : ""}${escapeHtml(q.title)}</div>
      <div class="quest-meta">${q.type.toUpperCase()} · ${q.xp} XP · ${escapeHtml(q.skill)} · ${formatDate(q.createdAt)}</div>
      ${q.note ? `<div class="quest-note">${escapeHtml(q.note)}</div>` : ""}
      <div class="quest-actions">
        ${q.done ? "" : `<button onclick="completeQuest('${q.id}')">COMPLETE</button>`}
        <button class="delete" onclick="deleteQuest('${q.id}')">DELETE</button>
      </div>
    </article>
  `).join("");
}

function renderSkills() {
  const container = document.getElementById("skillsGrid");

  container.innerHTML = Object.entries(state.skills)
    .sort((a,b) => b[1] - a[1])
    .map(([name, xp]) => {
      const s = skillLevel(xp);
      const pct = Math.min(100, (s.current / s.need) * 100);
      return `
        <div class="skill-card">
          <div class="row spread">
            <div class="skill-name">${escapeHtml(name)}</div>
            <strong>LVL ${s.level}</strong>
          </div>
          <div class="skill-info">${s.current} / ${s.need} XP · ${xp} total</div>
          <div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join("");
}


function renderVault() {
  const questCount = document.getElementById("vaultQuestCount");
  const journalCount = document.getElementById("vaultJournalCount");
  const lastBackup = document.getElementById("vaultLastBackup");

  if (questCount) questCount.textContent = String(state.quests.length);
  if (journalCount) journalCount.textContent = String(state.journal.length);

  const saved = localStorage.getItem("pip-life-os-last-backup");
  if (lastBackup) {
    lastBackup.textContent = saved
      ? new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(Number(saved)))
      : "—";
  }
}

function renderJournal() {
  const container = document.getElementById("journalList");
  const list = [...state.journal].sort((a,b) => b.createdAt - a.createdAt);

  if (!list.length) {
    container.innerHTML = `<div class="card empty-state">Дневник пуст. Добавь первую запись.</div>`;
    return;
  }

  container.innerHTML = list.map(e => `
    <article class="journal-entry">
      <h3>${escapeHtml(e.title || formatDate(e.createdAt))}</h3>
      <div class="entry-meta">${formatDate(e.createdAt)} · mood ${e.mood}/10 ${e.tag ? `· #${escapeHtml(e.tag)}` : ""}</div>
      <div class="entry-text">${escapeHtml(e.text)}</div>
      <div class="quest-actions">
        <button class="delete" onclick="deleteEntry('${e.id}')">DELETE</button>
      </div>
    </article>
  `).join("");
}

function fillSkillSelect() {
  const select = document.getElementById("questSkill");
  const current = select.value;
  select.innerHTML = Object.keys(state.skills).map(s => `<option value="${s}">${s}</option>`).join("");
  if (current && state.skills[current] !== undefined) select.value = current;
}

function completeQuest(id) {
  const quest = state.quests.find(q => q.id === id);
  if (!quest || quest.done) return;

  const beforeLevel = levelFromXp(state.character.totalXp).level;
  quest.done = true;
  quest.completedAt = Date.now();
  state.character.totalXp += quest.xp;
  state.skills[quest.skill] = (state.skills[quest.skill] || 0) + quest.xp;
  const afterLevel = levelFromXp(state.character.totalXp).level;

  renderAll();
  showToast(afterLevel > beforeLevel ? `LEVEL UP → ${afterLevel}` : `MISSION COMPLETE +${quest.xp} XP`);
}

function deleteQuest(id) {
  state.quests = state.quests.filter(q => q.id !== id);
  renderAll();
}

function deleteEntry(id) {
  state.journal = state.journal.filter(e => e.id !== id);
  renderAll();
}

window.completeQuest = completeQuest;
window.deleteQuest = deleteQuest;
window.deleteEntry = deleteEntry;

function switchScreen(screen) {
  document.querySelectorAll(".nav-btn, .mobile-nav-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));

  document.querySelectorAll(`[data-screen="${screen}"]`).forEach(b => b.classList.add("active"));
  document.getElementById(screen).classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-btn, .mobile-nav-btn").forEach(btn => {
  btn.addEventListener("click", () => switchScreen(btn.dataset.screen));
});

document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    renderQuests();
  });
});

const questDialog = document.getElementById("questDialog");
const questForm = document.getElementById("questForm");

function openQuestDialog() {
  questForm.reset();
  fillSkillSelect();
  questDialog.showModal();
}

document.getElementById("newQuestBtn").addEventListener("click", openQuestDialog);
document.getElementById("quickQuestBtn").addEventListener("click", openQuestDialog);

questForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const title = document.getElementById("questTitle").value.trim();
  if (!title) return;

  state.quests.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    title,
    type: document.getElementById("questType").value,
    xp: Number(document.getElementById("questXp").value),
    skill: document.getElementById("questSkill").value,
    note: document.getElementById("questNote").value.trim(),
    done: false,
    createdAt: Date.now()
  });

  questDialog.close();
  renderAll();
  showToast("QUEST ADDED");
});

const journalDialog = document.getElementById("journalDialog");
const journalForm = document.getElementById("journalForm");

function openJournalDialog() {
  journalForm.reset();
  journalDialog.showModal();
}

document.getElementById("newEntryBtn").addEventListener("click", openJournalDialog);
document.getElementById("quickEntryBtn").addEventListener("click", openJournalDialog);

journalForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = document.getElementById("entryText").value.trim();
  if (!text) return;

  state.journal.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    title: document.getElementById("entryTitle").value.trim(),
    text,
    mood: Number(document.getElementById("entryMood").value),
    tag: document.getElementById("entryTag").value.trim().replace(/^#/, ""),
    createdAt: Date.now()
  });

  journalDialog.close();
  renderAll();
  showToast("ENTRY SAVED");
});

document.getElementById("exportBtn").addEventListener("click", () => {
  const backup = {
    format: "PIP_LIFE_OS_BACKUP",
    version: 4,
    exportedAt: new Date().toISOString(),
    state
  };

  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `PIP_SAVE_${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  localStorage.setItem("pip-life-os-last-backup", String(Date.now()));
  renderVault();
  showToast("SAVE FILE CREATED");
});

document.getElementById("importInput").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const parsed = JSON.parse(await file.text());
    const incoming = parsed?.format === "PIP_LIFE_OS_BACKUP" ? parsed.state : parsed;
    if (!incoming || typeof incoming !== "object") throw new Error("Invalid backup");

    state = mergeState(incoming);
    saveState();
    renderAll();
    showToast("SAVE LOADED");
  } catch {
    showToast("LOAD ERROR");
  } finally {
    event.target.value = "";
  }
});

function formatDate(timestamp) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(timestamp));
}

function trimText(text, max) {
  return text.length > max ? text.slice(0, max).trim() + "…" : text;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function updateClock() {
  const el = document.getElementById("clock");
  if (!el) return;
  el.textContent = new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date());
}

setInterval(updateClock, 1000);
updateClock();
renderAll();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}
