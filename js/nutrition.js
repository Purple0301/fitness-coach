// nutrition.js — TDEE and macro targets, plus training-volume analytics.

import { GOALS } from './program.js';

export const ACTIVITY = {
  sedentary: { label: '久坐（辦公室、幾乎不動）', factor: 1.2 },
  light: { label: '輕度活動（每週運動 1-3 天）', factor: 1.375 },
  moderate: { label: '中度活動（每週運動 3-5 天）', factor: 1.55 },
  active: { label: '高度活動（每週運動 6-7 天）', factor: 1.725 },
  athlete: { label: '極高（體力工作 / 一日兩練）', factor: 1.9 },
};

/** Mifflin-St Jeor. Returns kcal/day at complete rest. */
export function bmr({ sex, weightKg, heightCm, age }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'female' ? base - 161 : base + 5;
}

export function ageFrom(birthYear) {
  return Math.max(14, new Date().getFullYear() - Number(birthYear));
}

/**
 * Daily calorie + macro targets.
 * Protein is set per goal (g/kg bodyweight), fat at 0.8 g/kg for hormonal
 * health, and carbohydrate takes whatever calories remain.
 */
export function targets(profile) {
  if (!profile) return null;
  const age = ageFrom(profile.birthYear);
  const weightKg = Number(profile.weightKg);
  const rest = bmr({ sex: profile.sex, weightKg, heightCm: Number(profile.heightCm), age });
  const tdee = rest * (ACTIVITY[profile.activity]?.factor ?? 1.375);
  const goal = GOALS[profile.goal] || GOALS.muscle;
  const kcal = Math.round(tdee * (1 + goal.kcalAdjust));

  const protein = Math.round(weightKg * goal.proteinPerKg);
  const fat = Math.round(weightKg * 0.8);
  const carbKcal = kcal - protein * 4 - fat * 9;
  // Very aggressive cuts on a heavy person can drive this negative; floor it and
  // shave fat instead of shipping a nonsensical negative carb target.
  const carb = Math.max(30, Math.round(carbKcal / 4));

  return { bmr: Math.round(rest), tdee: Math.round(tdee), kcal, protein, fat, carb };
}

/** Sum a day's logged meals. */
export function dayTotals(meals, date) {
  return meals
    .filter((m) => m.date === date)
    .reduce(
      (acc, m) => ({
        kcal: acc.kcal + (m.kcal || 0),
        protein: acc.protein + (m.protein || 0),
        carb: acc.carb + (m.carb || 0),
        fat: acc.fat + (m.fat || 0),
      }),
      { kcal: 0, protein: 0, carb: 0, fat: 0 }
    );
}

// ---- Training analytics ---------------------------------------------------

/** Total volume load (kg × reps) for one logged session. */
export function sessionVolume(workout) {
  let total = 0;
  for (const entry of workout.entries || []) {
    for (const s of entry.sets || []) {
      if (s.done) total += (Number(s.weight) || 0) * (Number(s.reps) || 0);
    }
  }
  return Math.round(total);
}

export function sessionSets(workout) {
  let n = 0;
  for (const entry of workout.entries || []) {
    for (const s of entry.sets || []) if (s.done) n++;
  }
  return n;
}

/** Epley estimated 1-rep max. Reps above ~12 make this unreliable, so cap it. */
export function e1rm(weight, reps) {
  const w = Number(weight) || 0;
  const r = Math.min(12, Number(reps) || 0);
  if (w <= 0 || r <= 0) return 0;
  return w * (1 + r / 30);
}

/** Best e1RM per session for one exercise, oldest first. */
export function e1rmSeries(workouts, exerciseId) {
  const points = [];
  for (const w of workouts) {
    let best = 0;
    for (const entry of w.entries || []) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const s of entry.sets || []) {
        if (s.done) best = Math.max(best, e1rm(s.weight, s.reps));
      }
    }
    if (best > 0) points.push({ date: w.date, value: Math.round(best * 10) / 10 });
  }
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

/** All-time heaviest single set per exercise — the PR board. */
export function personalRecords(workouts) {
  const prs = new Map();
  for (const w of workouts) {
    for (const entry of w.entries || []) {
      for (const s of entry.sets || []) {
        if (!s.done) continue;
        const est = e1rm(s.weight, s.reps);
        if (est <= 0) continue;
        const cur = prs.get(entry.exerciseId);
        if (!cur || est > cur.e1rm) {
          prs.set(entry.exerciseId, {
            exerciseId: entry.exerciseId,
            name: entry.name,
            weight: Number(s.weight),
            reps: Number(s.reps),
            e1rm: Math.round(est * 10) / 10,
            date: w.date,
          });
        }
      }
    }
  }
  return [...prs.values()].sort((a, b) => b.e1rm - a.e1rm);
}

/** ISO week key like "2026-W33" — used to bucket volume by week. */
export function weekKey(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const target = new Date(d);
  target.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 3); // nearest Thursday
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  firstThursday.setDate(firstThursday.getDate() - ((firstThursday.getDay() + 6) % 7) + 3);
  const week = 1 + Math.round((target - firstThursday) / (7 * 86400000));
  return `${target.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Weekly training volume for the last `weeks` weeks, oldest first. */
export function weeklyVolume(workouts, weeks = 8) {
  const buckets = new Map();
  for (const w of workouts) {
    const k = weekKey(w.date);
    buckets.set(k, (buckets.get(k) || 0) + sessionVolume(w));
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-weeks)
    .map(([label, value]) => ({ label: label.replace(/^\d+-/, ''), value }));
}

/** Weekly hard-set count per muscle group — the standard hypertrophy dosage check. */
export function weeklySetsByGroup(workouts, sinceDate) {
  const counts = {};
  for (const w of workouts) {
    if (sinceDate && w.date < sinceDate) continue;
    for (const entry of w.entries || []) {
      const done = (entry.sets || []).filter((s) => s.done).length;
      if (!done) continue;
      counts[entry.group || 'other'] = (counts[entry.group || 'other'] || 0) + done;
    }
  }
  return counts;
}
