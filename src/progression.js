// Truy Kich Military Rank Progression, GP Armory Upgrades & Detailed Game Settings

export const MILITARY_RANKS = [
  { id: 'r1', name: 'Binh Nhì', short: 'BN2', minExp: 0, emblem: '⌄', color: '#94a3b8' },
  { id: 'r2', name: 'Binh Nhất', short: 'BN1', minExp: 350, emblem: '⌄⌄', color: '#cbd5e1' },
  { id: 'r3', name: 'Hạ Sĩ', short: 'HS', minExp: 800, emblem: '⌵', color: '#38bdf8' },
  { id: 'r4', name: 'Trung Sĩ', short: 'TS', minExp: 1400, emblem: '⌵⌵', color: '#22d3ee' },
  { id: 'r5', name: 'Thượng Sĩ', short: 'ThS', minExp: 2200, emblem: '⌵⌵⌵', color: '#34d399' },
  { id: 'r6', name: 'Thiếu Úy', short: 'TU1', minExp: 3200, emblem: '★', color: '#facc15' },
  { id: 'r7', name: 'Trung Úy', short: 'TU2', minExp: 4500, emblem: '★★', color: '#fbbf24' },
  { id: 'r8', name: 'Thượng Úy', short: 'TU3', minExp: 6000, emblem: '★★★', color: '#f59e0b' },
  { id: 'r9', name: 'Đại Úy', short: 'DU', minExp: 7800, emblem: '★★★★', color: '#fb923c' },
  { id: 'r10', name: 'Thiếu Tá', short: 'TT', minExp: 9800, emblem: '✦★', color: '#f97316' },
  { id: 'r11', name: 'Đại Tá', short: 'DT', minExp: 12500, emblem: '✦★★★', color: '#ef4444' },
  { id: 'r12', name: 'NGUYÊN SOÁI', short: 'NS', minExp: 16000, emblem: '👑', color: '#fde047' },
];

export function getRankInfo(exp = 0) {
  let idx = 0;
  for (let i = 0; i < MILITARY_RANKS.length; i++) {
    if (exp >= MILITARY_RANKS[i].minExp) idx = i;
  }
  const current = MILITARY_RANKS[idx];
  const next = MILITARY_RANKS[idx + 1] || null;
  const pct = next
    ? Math.max(0, Math.min(100, ((exp - current.minExp) / Math.max(1, next.minExp - current.minExp)) * 100))
    : 100;
  return { current, next, pct, level: idx + 1 };
}

export const GP_UPGRADES = [
  {
    id: 'vip_gold',
    name: 'Mạ Vàng VVIP',
    price: 1200,
    icon: '👑',
    desc: '+8% sát thương mọi vũ khí & +15% thưởng GP/EXP cuối trận',
  },
  {
    id: 'ext_mag',
    name: 'Băng Đạn Mở Rộng',
    price: 900,
    icon: '🔋',
    desc: '+20% số viên mỗi băng đạn & +25% đạn dự trữ',
  },
  {
    id: 'kevlar_pro',
    name: 'Giáp Kevlar+ 125',
    price: 1100,
    icon: '🛡️',
    desc: 'Khởi đầu & hồi sinh với 125 Giáp (giảm 42% sát thương nhận vào)',
  },
  {
    id: 'tactical_pack',
    name: 'Túi Lựu Đạn Pro',
    price: 850,
    icon: '💣',
    desc: '+1 Lựu đạn nổ HE, +1 Bom Choáng Flash, +1 Bom Khói Smoke',
  },
];

const CAREER_KEY = 'truykich_career_v2';
const LEGACY_CAREER_KEY = 'truykich_career_v1';
const SETTINGS_KEY = 'truykich_settings_v2';

export function loadCareer() {
  try {
    const raw = localStorage.getItem(CAREER_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return {
        kills: s.kills || 0,
        headshots: s.headshots || 0,
        wins: s.wins || 0,
        matches: s.matches || 0,
        exp: s.exp || 0,
        gp: typeof s.gp === 'number' ? s.gp : 2500,
        upgrades: Array.isArray(s.upgrades) ? s.upgrades : [],
      };
    }
    const legacy = JSON.parse(localStorage.getItem(LEGACY_CAREER_KEY) || '{}');
    return {
      kills: legacy.kills || 0,
      headshots: legacy.headshots || 0,
      wins: 0,
      matches: 0,
      exp: (legacy.kills || 0) * 35,
      gp: typeof legacy.gp === 'number' ? legacy.gp : 2500,
      upgrades: [],
    };
  } catch {
    return { kills: 0, headshots: 0, wins: 0, matches: 0, exp: 0, gp: 2500, upgrades: [] };
  }
}

export function saveCareer(career) {
  try {
    localStorage.setItem(CAREER_KEY, JSON.stringify(career));
  } catch {
    // ignore storage errors
  }
}

export const DEFAULT_SETTINGS = {
  sensitivity: 1.0,
  adsSensMult: 0.62,
  fov: 75,
  cameraMode: 'fps',
  masterVolume: 0.78,
  sfxVolume: 1.0,
  bgmVolume: 0.65,
  radioVoice: true,
  graphicsQuality: 'high', // 'high' | 'medium' | 'low'
  crosshairColor: '#22ff88',
  crosshairStyle: 'classic', // 'classic' | 'dot' | 'tshape'
  crosshairSize: 'medium', // 'small' | 'medium' | 'large'
  showFps: true,
  showDamageNumbers: true,
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    // Preserve legacy camera mode if present
    const legacyCam = localStorage.getItem('truykich_camera_mode_v1');
    return {
      ...DEFAULT_SETTINGS,
      ...(legacyCam === 'tps' ? { cameraMode: 'tps' } : {}),
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    localStorage.setItem('truykich_camera_mode_v1', settings.cameraMode === 'tps' ? 'tps' : 'fps');
  } catch {
    // ignore storage errors
  }
}
