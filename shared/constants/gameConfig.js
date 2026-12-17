export const RANKS = [
  { level: 1, name: 'Binh Nhì', short: 'BN', minExp: 0, color: '#94a3b8', emblem: '⌄' },
  { level: 2, name: 'Binh Nhất', short: 'B1', minExp: 450, color: '#cbd5e1', emblem: '⌄⌄' },
  { level: 3, name: 'Hạ Sĩ', short: 'HS', minExp: 1100, color: '#38bdf8', emblem: '⌃' },
  { level: 4, name: 'Trung Sĩ', short: 'TS', minExp: 2000, color: '#0ea5e9', emblem: '⌃⌃' },
  { level: 5, name: 'Thượng Sĩ', short: 'THS', minExp: 3200, color: '#22c55e', emblem: '⌃⌃⌃' },
  { level: 6, name: 'Thiếu Úy', short: 'TU', minExp: 4800, color: '#eab308', emblem: '★' },
  { level: 7, name: 'Trung Úy', short: 'TRU', minExp: 6800, color: '#f59e0b', emblem: '★★' },
  { level: 8, name: 'Đại Úy', short: 'DU', minExp: 9200, color: '#f97316', emblem: '★★★' },
  { level: 9, name: 'Thiếu Tá', short: 'TT', minExp: 12500, color: '#ef4444', emblem: '✦' },
  { level: 10, name: 'Đại Tá', short: 'DT', minExp: 17000, color: '#dc2626', emblem: '✦✦' },
  { level: 11, name: 'Thiếu Tướng', short: 'THT', minExp: 23000, color: '#a855f7', emblem: '✪' },
  { level: 12, name: 'Nguyên Soái', short: 'NS', minExp: 32000, color: '#facc15', emblem: '👑' },
];

export function getRankInfo(exp = 0) {
  let current = RANKS[0];
  let next = RANKS[1];
  for (let i = 0; i < RANKS.length; i++) {
    if (exp >= RANKS[i].minExp) {
      current = RANKS[i];
      next = RANKS[i + 1] || null;
    }
  }
  const pct = next
    ? Math.min(100, Math.max(0, ((exp - current.minExp) / Math.max(1, next.minExp - current.minExp)) * 100))
    : 100;
  return { current, next, pct, level: current.level };
}

export const SHOP_ITEMS = [
  {
    id: 'kevlar_pro',
    category: 'armor',
    name: 'Giáp Kevlar Spec-Ops (+25% Giáp)',
    desc: 'Hồi sinh với 125 Giáp và tăng khả năng giảm sát thương đạn lên 42%.',
    price: 1500,
    icon: '🛡️',
  },
  {
    id: 'ext_mag',
    category: 'weapon',
    name: 'Băng Đạn Mở Rộng (+20% Đạn)',
    desc: 'Tăng 20% số viên mỗi băng và 25% đạn dự trữ cho tất cả súng.',
    price: 1800,
    icon: '📦',
  },
  {
    id: 'tactical_pack',
    category: 'tactical',
    name: 'Túi Chiến Thuật (+1 Lựu Đạn)',
    desc: 'Mang thêm +1 HE, +1 Flashbang và +1 Smoke mỗi lần hồi sinh.',
    price: 1200,
    icon: '💣',
  },
  {
    id: 'vip_gold',
    category: 'perk',
    name: 'Huy Hiệu Đặc Nhiệm VVIP (+15% GP/EXP)',
    desc: 'Tăng 15% GP & EXP sau mỗi trận và +8% sát thương toàn bộ vũ khí.',
    price: 3500,
    icon: '👑',
  },
];

export const OPERATORS = [
  {
    id: 'devgru_blue',
    name: 'VANGUARD DEVGRU',
    shortName: 'DEVGRU',
    role: 'Đặc nhiệm Đột kích',
    faction: 'blue',
    modelUrl: '/models/bots/devgru_enemy.glb',
    tintHex: 0x3b82f6,
    abilityName: 'EMP DISRUPTOR',
    abilityDesc: 'Quét lộ toàn bộ địch trên radar trong 6.5s & làm nhiễu tầm nhìn địch gần.',
  },
  {
    id: 'recon_olive',
    name: 'RECON GHOST',
    shortName: 'RECON',
    role: 'Xạ thủ Trinh sát',
    faction: 'blue',
    modelUrl: '/models/bots/devgru_enemy.glb',
    tintHex: 0x4d7c0f,
    abilityName: 'TACTICAL OVERDRIVE',
    abilityDesc: 'Tăng 30% tốc độ bắn & hồi +30 HP mỗi mạng hạ gục trong 5.5s.',
  },
  {
    id: 'phantom_black',
    name: 'PHANTOM SHADOW',
    shortName: 'SHADOW',
    role: 'Biệt kích Đêm',
    faction: 'red',
    modelUrl: '/models/bots/devgru_enemy.glb',
    tintHex: 0x334155,
    abilityName: 'FLASH PULSE',
    abilityDesc: 'Phát xung choáng & làm chậm 55% kẻ địch trong bán kính 15m.',
  },
  {
    id: 'desert_breacher',
    name: 'DESERT BREACHER',
    shortName: 'BREACHER',
    role: 'Cận chiến Hạng nặng',
    faction: 'red',
    modelUrl: '/models/bots/devgru_enemy.glb',
    tintHex: 0xb45309,
    abilityName: 'BALLISTIC SURGE',
    abilityDesc: 'Lướt nhanh về phía trước + nạp đầy 125 Giáp chiến thuật tức thì.',
  },
];

export const MAP_CATALOG = [
  { id: 'warehouse', name: 'KHO CẢNG QUÂN SỰ', desc: 'Container thép PBR • Đấu tầm trung & đặt bom C4' },
  { id: 'desert', name: 'CĂN CỨ SA MẠC', desc: 'Tường cát PBR • Tầm nhìn xa cho Sniper AWM' },
  { id: 'biolab', name: 'TỔ HỢP KỸ THUẬT', desc: 'Hành lang hẹp PBR • Giao tranh cận chiến tốc độ cao' },
];

export const GAME_MODES = [
  { id: 'tdm', name: 'ĐẤU ĐỘI 5v5', tag: 'TDM', desc: 'Hồi sinh nhanh • Chạm 40 mạng thắng', goal: 40, duration: 300 },
  { id: 'c4', name: 'ĐẶT BOM C4', tag: '5v5 S&D', desc: 'Cài & gỡ bom Site A/B • Chạm 5 Round', goal: 5, duration: 115 },
  { id: 'gungame', name: 'ĐUA SÚNG 6 CẤP', tag: 'GUNGAME', desc: 'Mỗi mạng lên 1 súng • Chốt hạ Katana', goal: 6, duration: 240 },
  { id: 'ffa', name: 'ĐẤU ĐƠN TỰ DO', tag: 'FFA', desc: 'Mạnh ai nấy bắn • Chạm 25 mạng thắng', goal: 25, duration: 240 },
];

export const GUNGAME_LADDER = ['ak47', 'ar15', 'm4a1', 'awm', 'deagle', 'katana'];
