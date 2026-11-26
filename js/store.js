// store.js — localStorage persistence layer.
// One JSON blob under a single key. Everything else in the app reads/writes
// through here so swapping to IndexedDB or a cloud backend later is one file.

const KEY = 'fitcoach:v1';
const SCHEMA_VERSION = 1;

function emptyState() {
  return {
    version: SCHEMA_VERSION,
    profile: null,      // set by the onboarding form
    program: null,      // generated training split
    workouts: [],       // logged sessions
    meals: [],          // food entries
    bodyweight: [],     // { date, kg }
    chat: [],           // coach conversation history
    settings: {
      provider: 'gemini',                 // 'gemini' | 'claude'
      keys: { gemini: '', claude: '' },   // one key per provider
      models: { gemini: 'gemini-2.5-flash', claude: 'claude-opus-5' },
    },
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    return migrate(Object.assign(emptyState(), parsed));
  } catch (err) {
    console.error('讀取本機資料失敗，改用空白資料', err);
    return emptyState();
  }
}

/**
 * Bring older saved state up to the current shape. Settings used to be a flat
 * { apiKey, model } pair from before the app supported more than one provider.
 */
function migrate(s) {
  const base = emptyState().settings;
  s.settings = Object.assign({}, base, s.settings);
  s.settings.keys = Object.assign({}, base.keys, s.settings.keys);
  s.settings.models = Object.assign({}, base.models, s.settings.models);

  if (s.settings.apiKey) {
    // A pre-migration key was always an Anthropic one.
    if (!s.settings.keys.claude) s.settings.keys.claude = s.settings.apiKey;
    s.settings.provider = 'claude';
    delete s.settings.apiKey;
  }
  delete s.settings.model;
  return s;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    // QuotaExceededError is the realistic failure here (~5MB cap).
    alert('儲存失敗：瀏覽器儲存空間可能已滿。請到「設定」匯出備份後清理舊資料。');
    console.error(err);
  }
}

export function get() {
  return state;
}

/** Shallow-merge a patch into the root state and persist. */
export function update(patch) {
  Object.assign(state, patch);
  save();
  return state;
}

export function setProfile(profile) {
  state.profile = profile;
  save();
}

export function setProgram(program) {
  state.program = program;
  save();
}

export function addWorkout(workout) {
  state.workouts.push(workout);
  save();
  return workout;
}

export function updateWorkout(id, patch) {
  const w = state.workouts.find((x) => x.id === id);
  if (!w) return null;
  Object.assign(w, patch);
  save();
  return w;
}

export function deleteWorkout(id) {
  state.workouts = state.workouts.filter((w) => w.id !== id);
  save();
}

export function addMeal(meal) {
  state.meals.push(meal);
  save();
  return meal;
}

export function deleteMeal(id) {
  state.meals = state.meals.filter((m) => m.id !== id);
  save();
}

/** Body weight is keyed by date — logging twice on one day overwrites. */
export function setBodyweight(date, kg) {
  const existing = state.bodyweight.find((b) => b.date === date);
  if (existing) existing.kg = kg;
  else state.bodyweight.push({ date, kg });
  state.bodyweight.sort((a, b) => a.date.localeCompare(b.date));
  save();
}

export function setSettings(patch) {
  // `keys` and `models` are nested maps — merge them instead of replacing, so a
  // patch touching one provider can't wipe the other's key.
  const { keys, models, ...rest } = patch;
  Object.assign(state.settings, rest);
  if (keys) Object.assign(state.settings.keys, keys);
  if (models) Object.assign(state.settings.models, models);
  save();
}

/** The key + model for whichever provider is currently selected. */
export function activeProvider() {
  const { provider, keys, models } = state.settings;
  return { provider, apiKey: (keys[provider] || '').trim(), model: models[provider] };
}

export function setChat(messages) {
  // Keep the stored transcript bounded — the API context is capped separately.
  state.chat = messages.slice(-100);
  save();
}

// ---- Backup ---------------------------------------------------------------

export function exportJSON() {
  return JSON.stringify(state, null, 2);
}

export function importJSON(text) {
  const parsed = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null) throw new Error('格式錯誤');
  if (!Array.isArray(parsed.workouts)) throw new Error('缺少 workouts 欄位，不像是本 App 的備份檔');
  state = Object.assign(emptyState(), parsed, { version: SCHEMA_VERSION });
  save();
  return state;
}

export function wipe() {
  state = emptyState();
  save();
}

// ---- Helpers --------------------------------------------------------------

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Local-time YYYY-MM-DD. Never use toISOString() — that shifts across UTC. */
export function today(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return today(d);
}
