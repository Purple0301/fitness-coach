// program.js — builds a weekly training split from the user's profile.
//
// The split shape is picked by training days/week; the set/rep prescription is
// picked by goal; the movement pool is filtered by available equipment.

import { available, TIMED } from './exercises.js';
import { uid } from './store.js';

export const GOALS = {
  muscle: { label: '增肌', kcalAdjust: 0.10, proteinPerKg: 1.9 },
  strength: { label: '增強力量', kcalAdjust: 0.05, proteinPerKg: 1.8 },
  fatloss: { label: '減脂', kcalAdjust: -0.20, proteinPerKg: 2.2 },
  recomp: { label: '維持/體態重組', kcalAdjust: 0, proteinPerKg: 2.0 },
};

export const EXPERIENCE = {
  beginner: { label: '新手（<6 個月）', volumeScale: 0.8 },
  intermediate: { label: '中階（6 個月 - 2 年）', volumeScale: 1.0 },
  advanced: { label: '進階（2 年以上）', volumeScale: 1.15 },
};

// Set/rep prescriptions. `rir` = reps in reserve (how many reps left in the tank).
const PRESCRIPTION = {
  muscle: {
    compound: { sets: 4, repMin: 6, repMax: 10, rir: 2, restSec: 150 },
    isolation: { sets: 3, repMin: 10, repMax: 15, rir: 1, restSec: 75 },
  },
  strength: {
    compound: { sets: 5, repMin: 3, repMax: 6, rir: 2, restSec: 210 },
    isolation: { sets: 3, repMin: 8, repMax: 12, rir: 2, restSec: 90 },
  },
  fatloss: {
    compound: { sets: 3, repMin: 8, repMax: 12, rir: 2, restSec: 90 },
    isolation: { sets: 3, repMin: 12, repMax: 20, rir: 1, restSec: 50 },
  },
  recomp: {
    compound: { sets: 4, repMin: 6, repMax: 12, rir: 2, restSec: 120 },
    isolation: { sets: 3, repMin: 10, repMax: 15, rir: 1, restSec: 70 },
  },
};

// Split templates. Each day lists [muscleGroup, howManyExercises].
// Order matters — the first group of the day gets the heaviest compound.
const SPLITS = {
  2: [
    { name: '全身 A', slots: [['legs', 2], ['chest', 1], ['back', 1], ['shoulders', 1], ['core', 1]] },
    { name: '全身 B', slots: [['back', 2], ['legs', 1], ['chest', 1], ['arms', 1], ['core', 1]] },
  ],
  3: [
    { name: '推（胸肩三頭）', slots: [['chest', 2], ['shoulders', 2], ['arms', 1]] },
    { name: '拉（背二頭）', slots: [['back', 3], ['arms', 2]] },
    { name: '腿 + 核心', slots: [['legs', 4], ['core', 2]] },
  ],
  4: [
    { name: '上肢 A（推為主）', slots: [['chest', 2], ['shoulders', 2], ['arms', 1]] },
    { name: '下肢 A（股四頭為主）', slots: [['legs', 4], ['core', 1]] },
    { name: '上肢 B（拉為主）', slots: [['back', 3], ['shoulders', 1], ['arms', 1]] },
    { name: '下肢 B（臀腿後側為主）', slots: [['legs', 4], ['core', 1]] },
  ],
  5: [
    { name: '胸 + 三頭', slots: [['chest', 3], ['arms', 2]] },
    { name: '背 + 二頭', slots: [['back', 3], ['arms', 2]] },
    { name: '腿', slots: [['legs', 5]] },
    { name: '肩 + 核心', slots: [['shoulders', 3], ['core', 2]] },
    { name: '弱點補強（全身）', slots: [['chest', 1], ['back', 1], ['legs', 1], ['arms', 1], ['core', 1]] },
  ],
  6: [
    { name: '推 A', slots: [['chest', 2], ['shoulders', 2], ['arms', 1]] },
    { name: '拉 A', slots: [['back', 3], ['arms', 2]] },
    { name: '腿 A', slots: [['legs', 4], ['core', 1]] },
    { name: '推 B', slots: [['shoulders', 2], ['chest', 2], ['arms', 1]] },
    { name: '拉 B', slots: [['back', 3], ['arms', 2]] },
    { name: '腿 B', slots: [['legs', 4], ['core', 1]] },
  ],
};

/**
 * Pick `count` exercises for a muscle group, compounds first, avoiding anything
 * already used elsewhere in the week where possible.
 */
function pickForGroup(group, count, equipment, used) {
  const pool = available(equipment, group);
  if (pool.length === 0) return [];

  const compounds = pool.filter((e) => e.compound);
  const isolations = pool.filter((e) => !e.compound);
  const rank = (list) => [...list].sort((a, b) => (used.get(a.id) || 0) - (used.get(b.id) || 0));

  const picks = [];
  // Roughly 60% compound for multi-exercise slots; always at least one.
  const wantCompound = Math.max(1, Math.round(count * 0.6));

  for (const e of rank(compounds)) {
    if (picks.length >= Math.min(wantCompound, count)) break;
    picks.push(e);
  }
  for (const e of rank(isolations)) {
    if (picks.length >= count) break;
    picks.push(e);
  }
  // Bodyweight-only pools can run dry — backfill with whatever is left.
  for (const e of rank(pool)) {
    if (picks.length >= count) break;
    if (!picks.includes(e)) picks.push(e);
  }

  picks.forEach((e) => used.set(e.id, (used.get(e.id) || 0) + 1));
  return picks;
}

/**
 * @param {object} profile - { goal, experience, daysPerWeek, equipment }
 * @returns {object} program
 */
export function generateProgram(profile) {
  const days = Math.min(6, Math.max(2, Number(profile.daysPerWeek) || 3));
  const goal = PRESCRIPTION[profile.goal] ? profile.goal : 'muscle';
  const scale = EXPERIENCE[profile.experience]?.volumeScale ?? 1.0;
  const template = SPLITS[days];
  const used = new Map();

  const programDays = template.map((day) => {
    const exercises = [];
    for (const [group, count] of day.slots) {
      for (const ex of pickForGroup(group, count, profile.equipment, used)) {
        const base = PRESCRIPTION[goal][ex.compound ? 'compound' : 'isolation'];
        const timed = TIMED.has(ex.id);
        exercises.push({
          exerciseId: ex.id,
          name: ex.name,
          group: ex.group,
          sets: Math.max(2, Math.round(base.sets * scale)),
          // Isometric holds are prescribed in seconds, not reps — a 10-15
          // second plank is not a working set.
          repMin: timed ? 30 : base.repMin,
          repMax: timed ? 60 : base.repMax,
          rir: base.rir,
          restSec: base.restSec,
          timed,
        });
      }
    }
    return { name: day.name, exercises };
  });

  return {
    id: uid(),
    createdAt: new Date().toISOString(),
    goal,
    daysPerWeek: days,
    equipment: profile.equipment,
    experience: profile.experience,
    days: programDays,
  };
}

/** Prescription text for one exercise, e.g. "4 組 × 6-10 下 · 留 2 下 · 休 2:30". */
export function prescriptionText(ex) {
  const reps = ex.timed ? `${ex.repMin}-${ex.repMax} 秒` : `${ex.repMin}-${ex.repMax} 下`;
  const rest = ex.restSec >= 60
    ? `${Math.floor(ex.restSec / 60)}:${String(ex.restSec % 60).padStart(2, '0')}`
    : `${ex.restSec}s`;
  // "reps in reserve" is meaningless for an isometric hold.
  const effort = ex.timed ? '' : ` · 保留 ${ex.rir} 下`;
  return `${ex.sets} 組 × ${reps}${effort} · 休息 ${rest}`;
}

/**
 * Which day of the program to suggest next: the one after whatever was logged
 * most recently, so the rotation continues even if the user skips days.
 */
export function suggestNextDay(program, workouts) {
  if (!program) return 0;
  const forThisProgram = workouts.filter((w) => w.programId === program.id);
  if (forThisProgram.length === 0) return 0;
  const last = forThisProgram[forThisProgram.length - 1];
  return ((last.dayIndex ?? -1) + 1) % program.days.length;
}
