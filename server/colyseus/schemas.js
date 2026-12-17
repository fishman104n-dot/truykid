import { Schema, MapSchema, defineTypes } from '@colyseus/schema';

export class PlayerState extends Schema {
  constructor() {
    super();
    this.sessionId = '';
    this.userId = '';
    this.name = 'Đặc Nhiệm';
    this.rankShort = 'BN';
    this.isGuest = true;
    this.team = 'blue'; // 'blue' | 'red'
    this.charId = 'devgru_blue';
    this.weaponId = 'ak47';
    this.ready = false;
    this.isHost = false;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.crouch = false;
    this.onGround = true;
    this.hp = 100;
    this.maxHp = 100;
    this.armor = 100;
    this.alive = true;
    this.kills = 0;
    this.deaths = 0;
    this.headshots = 0;
  }
}

defineTypes(PlayerState, {
  sessionId: 'string',
  userId: 'string',
  name: 'string',
  rankShort: 'string',
  isGuest: 'boolean',
  team: 'string',
  charId: 'string',
  weaponId: 'string',
  ready: 'boolean',
  isHost: 'boolean',
  x: 'number',
  y: 'number',
  z: 'number',
  yaw: 'number',
  pitch: 'number',
  crouch: 'boolean',
  onGround: 'boolean',
  hp: 'number',
  maxHp: 'number',
  armor: 'number',
  alive: 'boolean',
  kills: 'number',
  deaths: 'number',
  headshots: 'number',
});

export class C4State extends Schema {
  constructor() {
    super();
    this.planted = false;
    this.site = '';
    this.timer = 38;
    this.round = 1;
    this.attackerTeam = 'red';
  }
}

defineTypes(C4State, {
  planted: 'boolean',
  site: 'string',
  timer: 'number',
  round: 'number',
  attackerTeam: 'string',
});

export class BattleRoomState extends Schema {
  constructor() {
    super();
    this.code = '';
    this.name = 'Phòng Tác Chiến';
    this.mode = 'tdm';
    this.mapId = 'warehouse';
    this.weather = 'day';
    this.isPrivate = false;
    this.hasPin = false;
    this.fillBots = true;
    this.maxPlayers = 10;
    this.lockedBlue = 0;
    this.lockedRed = 0;
    this.phase = 'waiting'; // 'waiting' | 'countdown' | 'playing' | 'ended'
    this.countdown = 0;
    this.blueScore = 0;
    this.redScore = 0;
    this.matchGoal = 40;
    this.matchTime = 300;
    this.c4 = new C4State();
    this.players = new MapSchema();
  }
}

defineTypes(BattleRoomState, {
  code: 'string',
  name: 'string',
  mode: 'string',
  mapId: 'string',
  weather: 'string',
  isPrivate: 'boolean',
  hasPin: 'boolean',
  fillBots: 'boolean',
  maxPlayers: 'number',
  lockedBlue: 'number',
  lockedRed: 'number',
  phase: 'string',
  countdown: 'number',
  blueScore: 'number',
  redScore: 'number',
  matchGoal: 'number',
  matchTime: 'number',
  c4: C4State,
  players: { map: PlayerState },
});
