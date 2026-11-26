// app.js — views, routing and event wiring.

import * as store from './store.js';
import { get, save, uid, today, daysAgo } from './store.js';
import { GROUPS, EQUIPMENT_PROFILES, nameOf } from './exercises.js';
import { generateProgram, prescriptionText, suggestNextDay, GOALS, EXPERIENCE } from './program.js';
import {
  targets, dayTotals, ACTIVITY, sessionVolume, sessionSets, e1rmSeries,
  personalRecords, weeklyVolume, weeklySetsByGroup,
} from './nutrition.js';
import { barChart, lineChart, macroBar } from './charts.js';

const view = document.getElementById('view');
const appTitle = document.getElementById('appTitle');
const toastEl = document.getElementById('toast');

const TAB_TITLES = {
  today: '今日', program: '課表', food: '飲食', stats: '數據',
  settings: '設定',
};

let tab = 'today';
let restTimer = null;
let statsExercise = null;   // exercise selected in the progression chart
let foodDate = today();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const num = (v, fallback = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};

let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
}

function go(next) {
  tab = next;
  appTitle.textContent = TAB_TITLES[next] || '';
  document.querySelectorAll('.tab').forEach((b) =>
    b.classList.toggle('is-active', b.dataset.tab === next));
  render();
  window.scrollTo(0, 0);
}

function render() {
  const s = get();
  if (!s.profile && tab !== 'settings') return renderOnboarding();

  switch (tab) {
    case 'today': return renderToday();
    case 'program': return renderProgram();
    case 'food': return renderFood();
    case 'stats': return renderStats();
    case 'settings': return renderSettings();
  }
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

function renderOnboarding() {
  appTitle.textContent = '開始設定';
  view.innerHTML = `
    <div class="card">
      <h2>先認識你一下</h2>
      <p class="sub">這些資料只會存在這支手機上，不會上傳到任何伺服器。</p>
    </div>
    <form id="profileForm" class="card">
      <div class="grid-2">
        <div class="field">
          <label for="sex">生理性別</label>
          <select id="sex" name="sex"><option value="male">男</option><option value="female">女</option></select>
        </div>
        <div class="field">
          <label for="birthYear">出生年</label>
          <input id="birthYear" name="birthYear" type="number" inputmode="numeric" value="2000" min="1930" max="2015" required>
        </div>
        <div class="field">
          <label for="heightCm">身高 (cm)</label>
          <input id="heightCm" name="heightCm" type="number" inputmode="decimal" step="0.1" value="172" required>
        </div>
        <div class="field">
          <label for="weightKg">體重 (kg)</label>
          <input id="weightKg" name="weightKg" type="number" inputmode="decimal" step="0.1" value="68" required>
        </div>
      </div>
      <div class="field">
        <label for="goal">目標</label>
        <select id="goal" name="goal">
          ${Object.entries(GOALS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="experience">訓練資歷</label>
        <select id="experience" name="experience">
          ${Object.entries(EXPERIENCE).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="activity">日常活動量（不含重訓）</label>
        <select id="activity" name="activity">
          ${Object.entries(ACTIVITY).map(([k, v]) =>
            `<option value="${k}"${k === 'light' ? ' selected' : ''}>${v.label}</option>`).join('')}
        </select>
      </div>
      <div class="grid-2">
        <div class="field">
          <label for="daysPerWeek">每週訓練天數</label>
          <select id="daysPerWeek" name="daysPerWeek">
            ${[2, 3, 4, 5, 6].map((n) => `<option value="${n}"${n === 4 ? ' selected' : ''}>${n} 天</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="equipment">可用器材</label>
          <select id="equipment" name="equipment">
            ${Object.entries(EQUIPMENT_PROFILES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
          </select>
        </div>
      </div>
      <button class="btn primary full" type="submit">產生我的課表</button>
    </form>
    <p class="disclaimer">本 App 提供的是一般健身與營養資訊，不能取代醫師、營養師或物理治療師的專業判斷。有疾病、用藥或身體不適時請先諮詢專業人員。</p>`;

  document.getElementById('profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const profile = Object.fromEntries(fd.entries());
    profile.birthYear = num(profile.birthYear, 2000);
    profile.heightCm = num(profile.heightCm, 170);
    profile.weightKg = num(profile.weightKg, 65);
    profile.daysPerWeek = num(profile.daysPerWeek, 4);
    store.setProfile(profile);
    store.setProgram(generateProgram(profile));
    store.setBodyweight(today(), profile.weightKg);
    toast('課表已產生');
    go('today');
  });
}

// ---------------------------------------------------------------------------
// Today
// ---------------------------------------------------------------------------

function renderToday() {
  const s = get();
  if (s.activeWorkout) return renderActiveWorkout();

  const t = targets(s.profile);
  const totals = dayTotals(s.meals, today());
  const nextIdx = suggestNextDay(s.program, s.workouts);
  const day = s.program?.days[nextIdx];
  const doneToday = s.workouts.some((w) => w.date === today());
  const last7 = s.workouts.filter((w) => w.date >= daysAgo(6));

  view.innerHTML = `
    <div class="tiles">
      <div class="tile"><div class="k">本週訓練</div><div class="v tabular">${last7.length}</div><div class="u">次 / 近 7 天</div></div>
      <div class="tile"><div class="k">今日熱量</div><div class="v tabular">${Math.round(totals.kcal)}</div><div class="u">/ ${t.kcal} kcal</div></div>
      <div class="tile"><div class="k">今日蛋白質</div><div class="v tabular">${Math.round(totals.protein)}</div><div class="u">/ ${t.protein} g</div></div>
    </div>

    <div class="card" style="margin-top:12px">
      <div class="ex-head">
        <h2 style="margin:0">${doneToday ? '今天已完成訓練 ✅' : '今天的訓練'}</h2>
        <span class="badge">Day ${nextIdx + 1}</span>
      </div>
      ${day ? `
        <p class="sub" style="margin:6px 0 10px"><b>${esc(day.name)}</b>　${day.exercises.length} 個動作</p>
        <ul class="list">
          ${day.exercises.map((ex) => `
            <li><div class="grow">
              <div class="t">${esc(ex.name)}</div>
              <div class="s">${esc(prescriptionText(ex))}</div>
            </div></li>`).join('')}
        </ul>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn primary full" data-act="start-workout" data-idx="${nextIdx}">
            ${doneToday ? '再練一次' : '開始訓練'}
          </button>
        </div>
      ` : '<p class="sub">還沒有課表，去「課表」分頁產生一份。</p>'}
    </div>

    <div class="card">
      <h3>今日營養進度</h3>
      ${progressRow('熱量', totals.kcal, t.kcal, 'kcal')}
      ${progressRow('蛋白質', totals.protein, t.protein, 'g')}
      ${progressRow('碳水', totals.carb, t.carb, 'g')}
      ${progressRow('脂肪', totals.fat, t.fat, 'g')}
      <button class="btn small" data-act="goto" data-tab="food">記錄飲食 →</button>
    </div>

    <div class="card">
      <h3>今日體重</h3>
      <div class="btn-row">
        <input id="bwInput" type="number" inputmode="decimal" step="0.1"
               placeholder="${s.bodyweight.at(-1)?.kg ?? s.profile.weightKg}" style="flex:1">
        <button class="btn" data-act="log-bw">記錄</button>
      </div>
    </div>

    <p class="disclaimer">訓練中若出現胸痛、頭暈、關節銳痛，請立刻停止並就醫。</p>`;
}

function progressRow(label, actual, target, unit) {
  const pct = target > 0 ? Math.min(140, (actual / target) * 100) : 0;
  const over = actual > target * 1.05;
  return `
    <div class="prow">
      <div class="lbl"><span>${label}</span><b class="tabular">${Math.round(actual)} / ${target} ${unit}</b></div>
      <div class="pbar${over ? ' over' : ''}"><span style="width:${Math.min(100, pct)}%"></span></div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Active workout
// ---------------------------------------------------------------------------

function startWorkout(dayIndex) {
  const s = get();
  const day = s.program.days[dayIndex];
  const workout = {
    id: uid(),
    date: today(),
    programId: s.program.id,
    dayIndex,
    dayName: day.name,
    startedAt: new Date().toISOString(),
    entries: day.exercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      name: ex.name,
      group: ex.group,
      timed: ex.timed,
      restSec: ex.restSec,
      target: `${ex.sets}×${ex.repMin}-${ex.repMax}`,
      sets: Array.from({ length: ex.sets }, () => ({ weight: '', reps: '', done: false })),
    })),
  };
  store.update({ activeWorkout: workout });
  render();
}

/** Heaviest completed set of this exercise in the most recent session that had it. */
function lastPerformance(exerciseId) {
  const { workouts } = get();
  for (let i = workouts.length - 1; i >= 0; i--) {
    for (const entry of workouts[i].entries || []) {
      if (entry.exerciseId !== exerciseId) continue;
      const done = (entry.sets || []).filter((x) => x.done);
      if (!done.length) continue;
      const top = done.reduce((a, b) => (num(b.weight) > num(a.weight) ? b : a));
      return { weight: top.weight, reps: top.reps, date: workouts[i].date };
    }
  }
  return null;
}

function renderActiveWorkout() {
  const w = get().activeWorkout;
  appTitle.textContent = '訓練中';

  view.innerHTML = `
    <div class="card">
      <div class="ex-head">
        <h2 style="margin:0">${esc(w.dayName)}</h2>
        <span class="badge">${esc(w.date)}</span>
      </div>
      <p class="sub" style="margin-top:6px">填入重量與次數後點右邊的 ✓ 完成該組，休息計時會自動開始。</p>
    </div>

    ${w.entries.map((entry, ei) => {
      const prev = lastPerformance(entry.exerciseId);
      const repUnit = entry.timed ? '秒' : '次';
      return `
      <div class="ex-card">
        <div class="ex-head">
          <span class="name">${esc(entry.name)}</span>
          <span class="s dim">${esc(entry.target)}</span>
        </div>
        <p class="ex-presc">${prev
          ? `上次：${prev.weight} kg × ${prev.reps} ${repUnit}（${prev.date}）`
          : '第一次做這個動作 — 從輕的開始抓感覺'}</p>
        <div class="set-hint"><span></span><span>重量 kg</span><span>${repUnit}</span><span></span></div>
        ${entry.sets.map((set, si) => `
          <div class="set-row">
            <span class="n">${si + 1}</span>
            <input type="number" inputmode="decimal" step="0.5" value="${esc(set.weight)}"
                   placeholder="${prev?.weight ?? ''}" data-field="weight" data-e="${ei}" data-s="${si}" aria-label="第 ${si + 1} 組重量">
            <input type="number" inputmode="numeric" value="${esc(set.reps)}"
                   placeholder="${prev?.reps ?? ''}" data-field="reps" data-e="${ei}" data-s="${si}" aria-label="第 ${si + 1} 組${repUnit}數">
            <button class="done-btn" aria-pressed="${set.done}" data-act="toggle-set" data-e="${ei}" data-s="${si}"
                    aria-label="完成第 ${si + 1} 組">✓</button>
          </div>`).join('')}
        <button class="btn small" data-act="add-set" data-e="${ei}">＋ 加一組</button>
      </div>`;
    }).join('')}

    <div class="card">
      <div class="field">
        <label for="wNotes">訓練筆記</label>
        <textarea id="wNotes" placeholder="今天狀態、痠痛、想調整的地方…">${esc(w.notes || '')}</textarea>
      </div>
      <div class="btn-row">
        <button class="btn primary" style="flex:1" data-act="finish-workout">完成訓練</button>
        <button class="btn danger" data-act="cancel-workout">放棄</button>
      </div>
    </div>`;
}

/**
 * Toggle in place rather than re-rendering: a full render mid-session would
 * blur whatever the user is typing in and reset the scroll position.
 */
function toggleSet(ei, si, btn) {
  const w = get().activeWorkout;
  const set = w.entries[ei].sets[si];
  set.done = !set.done;
  save();
  btn.setAttribute('aria-pressed', String(set.done));
  if (set.done) startRest(w.entries[ei].restSec || 90);
  else stopRest();
}

function startRest(seconds) {
  stopRest();
  let left = seconds;
  const box = document.createElement('div');
  box.className = 'rest-timer';
  box.innerHTML = `<span>休息 <b id="restLeft"></b></span><button type="button" id="restSkip">跳過</button>`;
  document.body.appendChild(box);

  const paint = () => {
    const m = Math.floor(left / 60);
    const sec = String(left % 60).padStart(2, '0');
    box.querySelector('#restLeft').textContent = `${m}:${sec}`;
  };
  paint();

  const tick = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      stopRest();
      toast('休息結束，開始下一組');
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
      return;
    }
    paint();
  }, 1000);

  box.querySelector('#restSkip').addEventListener('click', stopRest);
  restTimer = { tick, box };
}

function stopRest() {
  if (!restTimer) return;
  clearInterval(restTimer.tick);
  restTimer.box.remove();
  restTimer = null;
}

function finishWorkout() {
  const s = get();
  const w = s.activeWorkout;
  w.notes = document.getElementById('wNotes')?.value ?? w.notes ?? '';
  w.finishedAt = new Date().toISOString();
  // Drop sets that were never completed so volume stats stay honest.
  w.entries = w.entries
    .map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) }))
    .filter((e) => e.sets.length > 0);

  if (w.entries.length === 0) {
    if (!confirm('沒有任何完成的組數，確定要結束嗎？（不會留下紀錄）')) return;
    stopRest();
    store.update({ activeWorkout: null });
    return go('today');
  }

  stopRest();
  store.addWorkout(w);
  store.update({ activeWorkout: null });
  toast(`完成！總訓練量 ${sessionVolume(w)} kg·下`);
  go('stats');
}

// ---------------------------------------------------------------------------
// Program
// ---------------------------------------------------------------------------

function renderProgram() {
  const s = get();
  const p = s.program;
  if (!p) {
    view.innerHTML = `<div class="card"><p class="sub">尚未產生課表。</p>
      <button class="btn primary full" data-act="regen">依目前設定產生課表</button></div>`;
    return;
  }

  view.innerHTML = `
    <div class="card">
      <h2>${GOALS[p.goal]?.label || p.goal} · 每週 ${p.daysPerWeek} 天</h2>
      <p class="sub">${EQUIPMENT_PROFILES[p.equipment]?.label || p.equipment}　·　建立於 ${p.createdAt.slice(0, 10)}</p>
    </div>

    ${p.days.map((d, i) => `
      <div class="card">
        <div class="ex-head">
          <h3 style="margin:0">Day ${i + 1}　${esc(d.name)}</h3>
          <button class="btn small" data-act="start-workout" data-idx="${i}">開始</button>
        </div>
        <ul class="list">
          ${d.exercises.map((ex) => `
            <li><div class="grow">
              <div class="t">${esc(ex.name)} <span class="s dim">· ${GROUPS[ex.group] || ''}</span></div>
              <div class="s">${esc(prescriptionText(ex))}</div>
            </div></li>`).join('')}
        </ul>
      </div>`).join('')}

    <div class="card">
      <h3>調整課表</h3>
      <div class="grid-2">
        <div class="field">
          <label for="pGoal">目標</label>
          <select id="pGoal">
            ${Object.entries(GOALS).map(([k, v]) =>
              `<option value="${k}"${k === s.profile.goal ? ' selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="pDays">每週天數</label>
          <select id="pDays">
            ${[2, 3, 4, 5, 6].map((n) =>
              `<option value="${n}"${n === Number(s.profile.daysPerWeek) ? ' selected' : ''}>${n} 天</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field">
        <label for="pEquip">可用器材</label>
        <select id="pEquip">
          ${Object.entries(EQUIPMENT_PROFILES).map(([k, v]) =>
            `<option value="${k}"${k === s.profile.equipment ? ' selected' : ''}>${v.label}</option>`).join('')}
        </select>
      </div>
      <button class="btn primary full" data-act="regen">重新產生課表</button>
      <p class="disclaimer">重新產生只會換掉課表，過去的訓練紀錄都會保留。</p>
    </div>`;
}

// ---------------------------------------------------------------------------
// Food
// ---------------------------------------------------------------------------

const QUICK_FOODS = [
  { name: '雞胸肉 100g', kcal: 165, protein: 31, carb: 0, fat: 3.6 },
  { name: '白飯 1 碗 (200g)', kcal: 280, protein: 5, carb: 62, fat: 0.6 },
  { name: '全蛋 1 顆', kcal: 78, protein: 6.3, carb: 0.6, fat: 5.3 },
  { name: '乳清蛋白 1 匙', kcal: 120, protein: 24, carb: 3, fat: 1.5 },
  { name: '地瓜 100g', kcal: 86, protein: 1.6, carb: 20, fat: 0.1 },
  { name: '無糖豆漿 400ml', kcal: 132, protein: 14, carb: 6, fat: 6 },
  { name: '鮭魚 100g', kcal: 208, protein: 20, carb: 0, fat: 13 },
  { name: '燕麥 50g', kcal: 190, protein: 6.5, carb: 33, fat: 3.5 },
];

function renderFood() {
  const s = get();
  const t = targets(s.profile);
  const totals = dayTotals(s.meals, foodDate);
  const meals = s.meals.filter((m) => m.date === foodDate);

  view.innerHTML = `
    <div class="card">
      <div class="btn-row" style="align-items:center">
        <button class="btn small" data-act="food-day" data-delta="-1">←</button>
        <input id="foodDate" type="date" value="${foodDate}" style="flex:1">
        <button class="btn small" data-act="food-day" data-delta="1">→</button>
      </div>
    </div>

    <div class="card">
      <h3>目標達成</h3>
      ${progressRow('熱量', totals.kcal, t.kcal, 'kcal')}
      ${progressRow('蛋白質', totals.protein, t.protein, 'g')}
      ${progressRow('碳水', totals.carb, t.carb, 'g')}
      ${progressRow('脂肪', totals.fat, t.fat, 'g')}
      <h3 style="margin-top:14px">熱量組成</h3>
      <div id="macroChart"></div>
    </div>

    <div class="card">
      <h3>快速加入</h3>
      <div class="suggestions">
        ${QUICK_FOODS.map((f, i) => `<button data-act="quick-food" data-i="${i}">${esc(f.name)}</button>`).join('')}
      </div>
    </div>

    <form class="card" id="mealForm">
      <h3>自行輸入</h3>
      <div class="field">
        <label for="mName">品項</label>
        <input id="mName" name="name" placeholder="例：便當 - 排骨飯" required>
      </div>
      <div class="grid-2">
        <div class="field"><label for="mKcal">熱量 kcal</label>
          <input id="mKcal" name="kcal" type="number" inputmode="decimal" step="1" required></div>
        <div class="field"><label for="mP">蛋白質 g</label>
          <input id="mP" name="protein" type="number" inputmode="decimal" step="0.1"></div>
        <div class="field"><label for="mC">碳水 g</label>
          <input id="mC" name="carb" type="number" inputmode="decimal" step="0.1"></div>
        <div class="field"><label for="mF">脂肪 g</label>
          <input id="mF" name="fat" type="number" inputmode="decimal" step="0.1"></div>
      </div>
      <button class="btn primary full" type="submit">加入紀錄</button>
    </form>

    <div class="card">
      <h3>${esc(foodDate)} 的紀錄（${meals.length}）</h3>
      ${meals.length === 0 ? '<p class="sub dim">這天還沒有紀錄。</p>' : `
        <ul class="list">
          ${meals.map((m) => `
            <li>
              <div class="grow">
                <div class="t">${esc(m.name)}</div>
                <div class="s tabular">${Math.round(m.kcal)} kcal · P ${m.protein || 0} / C ${m.carb || 0} / F ${m.fat || 0}</div>
              </div>
              <button class="x" data-act="del-meal" data-id="${m.id}" aria-label="刪除">✕</button>
            </li>`).join('')}
        </ul>`}
    </div>`;

  macroBar(document.getElementById('macroChart'), totals);

  document.getElementById('foodDate').addEventListener('change', (e) => {
    foodDate = e.target.value || today();
    render();
  });

  document.getElementById('mealForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    store.addMeal({
      id: uid(),
      date: foodDate,
      name: fd.get('name'),
      kcal: num(fd.get('kcal')),
      protein: num(fd.get('protein')),
      carb: num(fd.get('carb')),
      fat: num(fd.get('fat')),
    });
    toast('已加入');
    render();
  });
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

function renderStats() {
  const s = get();
  const t = targets(s.profile);

  // Exercises that actually have logged data, for the progression selector.
  const loggedIds = [...new Set(s.workouts.flatMap((w) => (w.entries || []).map((e) => e.exerciseId)))];
  if (!statsExercise || !loggedIds.includes(statsExercise)) statsExercise = loggedIds[0] || null;

  const prs = personalRecords(s.workouts);
  const setsByGroup = weeklySetsByGroup(s.workouts, daysAgo(6));
  const bw = s.bodyweight.map((b) => ({ label: b.date, value: b.kg }));
  const kcalDays = Array.from({ length: 7 }, (_, i) => {
    const d = daysAgo(6 - i);
    return { label: d.slice(5), value: Math.round(dayTotals(s.meals, d).kcal) };
  });

  view.innerHTML = `
    <div class="tiles">
      <div class="tile"><div class="k">總訓練次數</div><div class="v tabular">${s.workouts.length}</div><div class="u">場</div></div>
      <div class="tile"><div class="k">近 7 天組數</div><div class="v tabular">${Object.values(setsByGroup).reduce((a, b) => a + b, 0)}</div><div class="u">組</div></div>
      <div class="tile"><div class="k">個人紀錄</div><div class="v tabular">${prs.length}</div><div class="u">個動作</div></div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3>每週訓練量（重量 × 次數）</h3>
      <div class="chart" id="volChart"></div>
    </div>

    <div class="card">
      <h3>動作進步曲線（估算 1RM）</h3>
      ${loggedIds.length ? `
        <div class="field">
          <label for="exSel">選擇動作</label>
          <select id="exSel">
            ${loggedIds.map((id) => `<option value="${id}"${id === statsExercise ? ' selected' : ''}>${esc(nameOf(id))}</option>`).join('')}
          </select>
        </div>` : ''}
      <div class="chart" id="e1rmChart"></div>
    </div>

    <div class="card">
      <h3>近 7 天各部位組數</h3>
      <div class="chart" id="groupChart"></div>
      <p class="disclaimer">一般肌肥大建議每個部位每週 10-20 組有效組數，剛開始可從 10 組左右起跳。</p>
    </div>

    <div class="card">
      <h3>體重趨勢</h3>
      <div class="chart" id="bwChart"></div>
    </div>

    <div class="card">
      <h3>近 7 天熱量攝取</h3>
      <div class="chart" id="kcalChart"></div>
    </div>

    <div class="card">
      <h3>個人紀錄</h3>
      ${prs.length === 0 ? '<p class="sub dim">還沒有完成的組數。</p>' : `
        <div class="scroll-x"><table class="data">
          <thead><tr><th>動作</th><th class="num">最佳組</th><th class="num">估 1RM</th><th class="num">日期</th></tr></thead>
          <tbody>${prs.slice(0, 12).map((p) => `
            <tr><td>${esc(p.name)}</td>
              <td class="num">${p.weight}×${p.reps}</td>
              <td class="num">${p.e1rm} kg</td>
              <td class="num dim">${p.date.slice(5)}</td></tr>`).join('')}
          </tbody></table></div>`}
    </div>

    <div class="card">
      <h3>訓練歷史</h3>
      ${s.workouts.length === 0 ? '<p class="sub dim">尚無紀錄。</p>' : `
        <ul class="list">
          ${[...s.workouts].reverse().slice(0, 20).map((w) => `
            <li>
              <div class="grow">
                <div class="t">${esc(w.date)}　${esc(w.dayName || '')}</div>
                <div class="s tabular">${sessionSets(w)} 組 · ${sessionVolume(w).toLocaleString()} kg·下${w.notes ? ' · ' + esc(w.notes.slice(0, 24)) : ''}</div>
              </div>
              <button class="x" data-act="del-workout" data-id="${w.id}" aria-label="刪除">✕</button>
            </li>`).join('')}
        </ul>`}
    </div>`;

  barChart(document.getElementById('volChart'), {
    data: weeklyVolume(s.workouts, 8),
    format: (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v))),
    emptyMessage: '完成第一次訓練後就會出現趨勢圖',
  });

  lineChart(document.getElementById('e1rmChart'), {
    data: statsExercise ? e1rmSeries(s.workouts, statsExercise) : [],
    unit: ' kg',
    emptyMessage: '同一個動作累積兩次以上紀錄，就能看到進步曲線',
  });

  barChart(document.getElementById('groupChart'), {
    data: Object.entries(setsByGroup).map(([g, n]) => ({ label: GROUPS[g] || g, value: n })),
    format: (v) => String(Math.round(v)),
    emptyMessage: '近 7 天尚無訓練',
  });

  lineChart(document.getElementById('bwChart'), {
    data: bw, unit: ' kg', format: (v) => v.toFixed(1),
    emptyMessage: '到「今日」分頁記錄體重',
  });

  barChart(document.getElementById('kcalChart'), {
    data: kcalDays, target: t.kcal, targetLabel: '目標',
    format: (v) => String(Math.round(v)),
  });

  document.getElementById('exSel')?.addEventListener('change', (e) => {
    statsExercise = e.target.value;
    render();
  });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function renderSettings() {
  const s = get();
  const p = s.profile;
  const t = p ? targets(p) : null;

  view.innerHTML = `
    ${p ? `
    <div class="card">
      <h3>個人資料</h3>
      <div class="grid-2">
        <div class="field"><label for="sHeight">身高 cm</label>
          <input id="sHeight" type="number" inputmode="decimal" step="0.1" value="${p.heightCm}"></div>
        <div class="field"><label for="sWeight">體重 kg</label>
          <input id="sWeight" type="number" inputmode="decimal" step="0.1" value="${p.weightKg}"></div>
      </div>
      <div class="field"><label for="sActivity">日常活動量</label>
        <select id="sActivity">
          ${Object.entries(ACTIVITY).map(([k, v]) =>
            `<option value="${k}"${k === p.activity ? ' selected' : ''}>${v.label}</option>`).join('')}
        </select></div>
      <button class="btn primary full" data-act="save-profile">儲存並重算目標</button>
      ${t ? `<p class="sub" style="margin-top:10px">目前目標：BMR ${t.bmr} · TDEE ${t.tdee} · 每日 ${t.kcal} kcal（P ${t.protein} / C ${t.carb} / F ${t.fat} g）</p>` : ''}
    </div>` : ''}

    <div class="card">
      <h3>資料備份</h3>
      <p class="sub">所有資料只存在這支裝置。換手機或清除瀏覽器資料前，請先匯出備份。</p>
      <div class="btn-row" style="margin-top:10px">
        <button class="btn" data-act="export">匯出 JSON</button>
        <button class="btn" data-act="import">匯入備份</button>
      </div>
      <input id="importFile" type="file" accept="application/json,.json" hidden>
    </div>

    <div class="card">
      <h3>危險操作</h3>
      <button class="btn danger full" data-act="wipe">清除所有資料</button>
    </div>

    <p class="disclaimer">版本 1.1　·　資料格式 v1　·　${s.workouts.length} 筆訓練、${s.meals.length} 筆飲食紀錄</p>`;

  document.getElementById('importFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      store.importJSON(await file.text());
      toast('匯入成功');
      go('today');
    } catch (err) {
      alert(`匯入失敗：${err.message}`);
    }
  });
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------

document.querySelectorAll('.tab').forEach((btn) =>
  btn.addEventListener('click', () => go(btn.dataset.tab)));

document.getElementById('settingsBtn').addEventListener('click', () => go('settings'));

// Live-update set inputs without re-rendering (would lose focus mid-typing).
view.addEventListener('input', (e) => {
  const w = get().activeWorkout;
  if (!w) return;

  if (e.target.id === 'wNotes') {
    // Persist as typed — "＋ 加一組" re-renders and would otherwise drop it.
    w.notes = e.target.value;
    return save();
  }

  const field = e.target.dataset?.field;
  if (!field) return;
  w.entries[+e.target.dataset.e].sets[+e.target.dataset.s][field] = e.target.value;
  save();
});

view.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;

  switch (act) {
    case 'goto':
      return go(btn.dataset.tab);

    case 'start-workout':
      return startWorkout(+btn.dataset.idx);

    case 'toggle-set':
      return toggleSet(+btn.dataset.e, +btn.dataset.s, btn);

    case 'add-set': {
      const w = get().activeWorkout;
      w.entries[+btn.dataset.e].sets.push({ weight: '', reps: '', done: false });
      save();
      return render();
    }

    case 'finish-workout':
      return finishWorkout();

    case 'cancel-workout':
      if (confirm('放棄這次訓練？已填的內容不會保存。')) {
        stopRest();
        store.update({ activeWorkout: null });
        go('today');
      }
      return;

    case 'log-bw': {
      const val = num(document.getElementById('bwInput').value, 0);
      if (val <= 0) return toast('請輸入體重');
      store.setBodyweight(today(), val);
      const p = get().profile;
      p.weightKg = val;              // keep TDEE in step with actual bodyweight
      store.setProfile(p);
      toast('已記錄體重');
      return render();
    }

    case 'regen': {
      const p = get().profile;
      p.goal = document.getElementById('pGoal')?.value || p.goal;
      p.daysPerWeek = num(document.getElementById('pDays')?.value, p.daysPerWeek);
      p.equipment = document.getElementById('pEquip')?.value || p.equipment;
      store.setProfile(p);
      store.setProgram(generateProgram(p));
      toast('課表已更新');
      return render();
    }

    case 'food-day': {
      const d = new Date(foodDate + 'T00:00:00');
      d.setDate(d.getDate() + Number(btn.dataset.delta));
      foodDate = today(d);
      return render();
    }

    case 'quick-food': {
      const f = QUICK_FOODS[+btn.dataset.i];
      store.addMeal({ id: uid(), date: foodDate, ...f });
      toast(`已加入 ${f.name}`);
      return render();
    }

    case 'del-meal':
      store.deleteMeal(btn.dataset.id);
      return render();

    case 'del-workout':
      if (confirm('刪除這筆訓練紀錄？')) {
        store.deleteWorkout(btn.dataset.id);
        render();
      }
      return;

    case 'save-profile': {
      const p = get().profile;
      p.heightCm = num(document.getElementById('sHeight').value, p.heightCm);
      p.weightKg = num(document.getElementById('sWeight').value, p.weightKg);
      p.activity = document.getElementById('sActivity').value;
      store.setProfile(p);
      store.setBodyweight(today(), p.weightKg);
      toast('已更新');
      return render();
    }

    case 'export': {
      const blob = new Blob([store.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `fitcoach-backup-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    }

    case 'import':
      return document.getElementById('importFile').click();

    case 'wipe':
      if (confirm('確定清除所有訓練、飲食與設定？此動作無法復原。')) {
        store.wipe();
        go('today');
      }
      return;
  }
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

if (location.protocol === 'file:') {
  view.innerHTML = `<div class="card"><h2>需要用網頁伺服器開啟</h2>
    <p class="sub">這個 App 使用 ES modules 與 Service Worker，直接用 file:// 開啟會被瀏覽器擋下。
    請在這個資料夾執行 <code>python -m http.server 8080</code>，再開 http://localhost:8080 。</p></div>`;
} else {
  go('today');
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW 註冊失敗', err));
    });
  }
}
