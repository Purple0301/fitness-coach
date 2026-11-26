// exercises.js — the movement library the program generator draws from.
//
// equip tags: barbell | dumbbell | machine | cable | bodyweight
// compound movements are placed first in every session by program.js.

export const EQUIPMENT_PROFILES = {
  gym: { label: '完整健身房', allow: ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight'] },
  home: { label: '家用啞鈴 / 彈力帶', allow: ['dumbbell', 'bodyweight'] },
  bodyweight: { label: '純徒手', allow: ['bodyweight'] },
};

export const GROUPS = {
  chest: '胸',
  back: '背',
  legs: '腿',
  shoulders: '肩',
  arms: '手臂',
  core: '核心',
};

const E = (id, name, group, equip, compound) => ({ id, name, group, equip, compound });

export const EXERCISES = [
  // ---- Chest
  E('bb_bench', '槓鈴臥推', 'chest', 'barbell', true),
  E('bb_incline', '上斜槓鈴臥推', 'chest', 'barbell', true),
  E('db_bench', '啞鈴臥推', 'chest', 'dumbbell', true),
  E('db_incline', '上斜啞鈴臥推', 'chest', 'dumbbell', true),
  E('db_fly', '啞鈴飛鳥', 'chest', 'dumbbell', false),
  E('cable_fly', '繩索夾胸', 'chest', 'cable', false),
  E('pec_deck', '蝴蝶機夾胸', 'chest', 'machine', false),
  E('machine_press', '器械胸推', 'chest', 'machine', true),
  E('pushup', '伏地挺身', 'chest', 'bodyweight', true),
  E('dip', '雙槓撐體', 'chest', 'bodyweight', true),

  // ---- Back
  E('pullup', '引體向上', 'back', 'bodyweight', true),
  E('inverted_row', '反式划船', 'back', 'bodyweight', true),
  E('lat_pulldown', '滑輪下拉', 'back', 'cable', true),
  E('bb_row', '槓鈴划船', 'back', 'barbell', true),
  E('t_bar_row', 'T槓划船', 'back', 'barbell', true),
  E('deadlift', '硬舉', 'back', 'barbell', true),
  E('rdl', '羅馬尼亞硬舉', 'back', 'barbell', true),
  E('db_row', '啞鈴單手划船', 'back', 'dumbbell', true),
  E('seated_row', '坐姿划船', 'back', 'cable', true),
  E('machine_row', '器械划船', 'back', 'machine', true),
  E('straight_arm', '直臂下壓', 'back', 'cable', false),
  E('rear_delt_fly', '反向飛鳥', 'back', 'dumbbell', false),

  // ---- Legs
  E('bb_squat', '槓鈴深蹲', 'legs', 'barbell', true),
  E('front_squat', '前蹲舉', 'legs', 'barbell', true),
  E('hip_thrust', '槓鈴臀推', 'legs', 'barbell', true),
  E('leg_press', '腿推機', 'legs', 'machine', true),
  E('leg_ext', '腿屈伸', 'legs', 'machine', false),
  E('leg_curl', '腿彎舉', 'legs', 'machine', false),
  E('calf_raise', '站姿提踵', 'legs', 'machine', false),
  E('goblet_squat', '高腳杯深蹲', 'legs', 'dumbbell', true),
  E('bulgarian', '保加利亞分腿蹲', 'legs', 'dumbbell', true),
  E('db_lunge', '啞鈴弓箭步', 'legs', 'dumbbell', true),
  E('single_rdl', '單腿羅馬尼亞硬舉', 'legs', 'dumbbell', true),
  E('air_squat', '徒手深蹲', 'legs', 'bodyweight', true),
  E('glute_bridge', '臀橋', 'legs', 'bodyweight', false),
  E('db_calf', '啞鈴提踵', 'legs', 'dumbbell', false),

  // ---- Shoulders
  E('bb_ohp', '槓鈴肩推', 'shoulders', 'barbell', true),
  E('db_ohp', '啞鈴肩推', 'shoulders', 'dumbbell', true),
  E('machine_ohp', '器械肩推', 'shoulders', 'machine', true),
  E('pike_pushup', '派克伏地挺身', 'shoulders', 'bodyweight', true),
  E('lateral_raise', '側平舉', 'shoulders', 'dumbbell', false),
  E('front_raise', '前平舉', 'shoulders', 'dumbbell', false),
  E('face_pull', '臉拉', 'shoulders', 'cable', false),
  E('upright_row', '直立划船', 'shoulders', 'barbell', false),

  // ---- Arms
  E('bb_curl', '槓鈴彎舉', 'arms', 'barbell', false),
  E('db_curl', '啞鈴彎舉', 'arms', 'dumbbell', false),
  E('hammer_curl', '錘式彎舉', 'arms', 'dumbbell', false),
  E('cable_curl', '繩索彎舉', 'arms', 'cable', false),
  E('concentration', '集中彎舉', 'arms', 'dumbbell', false),
  E('tricep_pushdown', '三頭下壓', 'arms', 'cable', false),
  E('close_grip', '窄距臥推', 'arms', 'barbell', true),
  E('oh_extension', '過頭三頭伸展', 'arms', 'dumbbell', false),
  E('bench_dip', '板凳撐體', 'arms', 'bodyweight', false),

  // ---- Core
  E('plank', '棒式', 'core', 'bodyweight', false),
  E('side_plank', '側棒式', 'core', 'bodyweight', false),
  E('hanging_leg', '懸吊抬腿', 'core', 'bodyweight', false),
  E('crunch', '捲腹', 'core', 'bodyweight', false),
  E('dead_bug', '死蟲', 'core', 'bodyweight', false),
  E('ab_wheel', '腹肌滾輪', 'core', 'bodyweight', false),
  E('russian_twist', '俄羅斯轉體', 'core', 'dumbbell', false),
  E('cable_crunch', '繩索捲腹', 'core', 'cable', false),
];

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

export function byId(id) {
  return BY_ID.get(id) || null;
}

export function nameOf(id) {
  return BY_ID.get(id)?.name || id;
}

/** Exercises available for an equipment profile, optionally filtered by group. */
export function available(profileKey, group = null) {
  const allow = EQUIPMENT_PROFILES[profileKey]?.allow || EQUIPMENT_PROFILES.gym.allow;
  return EXERCISES.filter(
    (e) => allow.includes(e.equip) && (group === null || e.group === group)
  );
}

/** Exercises that are timed (seconds) rather than rep-counted. */
export const TIMED = new Set(['plank', 'side_plank', 'dead_bug']);
