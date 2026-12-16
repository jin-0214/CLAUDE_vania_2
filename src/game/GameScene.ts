import Phaser from 'phaser';
import type { PlayerParams } from '../core/params';
import { createPlayer, stepPlayer, type PlayerState } from '../core/player';
import { isSolid, type Room } from '../core/room';
import type { InputCollector } from './input';

export const TILE = 16;
const STEP = 1 / 60;
const TRAIL_LEN = 120;

const C = {
  bg: 0x1d2027,
  grid: 0x262a33,
  wall: 0x8a8f99,
  wallTop: 0xb4b9c2,
  ruler: 0x3a4f6b,
  player: 0xe8e8e8,
  eye: 0x1d2027,
  trail: 0x6fb3ff,
};

export interface SceneDeps {
  room: Room;
  params: PlayerParams;
  input: InputCollector;
}

export class GameScene extends Phaser.Scene {
  private deps!: SceneDeps;
  private state!: PlayerState;
  private acc = 0;
  private playerGfx!: Phaser.GameObjects.Graphics;
  private trailGfx!: Phaser.GameObjects.Graphics;
  private trail: { x: number; y: number }[] = [];
  private follow!: Phaser.GameObjects.Zone;
  showTrail = true;

  constructor() {
    super('game');
  }

  init(deps: SceneDeps): void {
    this.deps = deps;
  }

  create(): void {
    const { room, params } = this.deps;
    this.state = createPlayer(room, params);
    this.drawRoom();
    this.trailGfx = this.add.graphics();
    this.playerGfx = this.add.graphics();

    this.follow = this.add.zone(0, 0, 1, 1);
    const cam = this.cameras.main;
    cam.setBackgroundColor(C.bg);
    cam.setZoom(2); // 内部解像度 640x360 を 2 倍表示（見た目は 320x180 相当）
    cam.setBounds(0, 0, room.width * TILE, room.height * TILE);
    cam.startFollow(this.follow, true, 0.15, 0.15);
    cam.setDeadzone(TILE * 2, TILE * 2);
    this.updateFollow();
    cam.centerOn(this.follow.x, this.follow.y);
  }

  /** 開始位置に戻す。 */
  respawn(): void {
    this.state = createPlayer(this.deps.room, this.deps.params);
    this.trail = [];
  }

  getState(): Readonly<PlayerState> {
    return this.state;
  }

  update(_time: number, deltaMs: number): void {
    // 固定ステップ（60Hz）で進める。重い瞬間に追いつき過ぎないよう上限を設ける。
    this.acc = Math.min(this.acc + deltaMs / 1000, STEP * 5);
    while (this.acc >= STEP) {
      stepPlayer(this.state, this.deps.input.take(), this.deps.params, this.deps.room, STEP);
      this.acc -= STEP;
      this.trail.push({ x: this.state.x + this.deps.params.width / 2, y: this.state.y + this.deps.params.height });
      if (this.trail.length > TRAIL_LEN) this.trail.shift();
    }
    this.updateFollow();
    this.drawPlayer();
    this.drawTrail();
  }

  private updateFollow(): void {
    const { params } = this.deps;
    this.follow.setPosition((this.state.x + params.width / 2) * TILE, (this.state.y + params.height / 2) * TILE);
  }

  private drawRoom(): void {
    const { room } = this.deps;
    const g = this.add.graphics();
    // 方眼（1 タイルごと）
    g.lineStyle(1, C.grid, 1);
    for (let x = 0; x <= room.width; x++) g.lineBetween(x * TILE, 0, x * TILE, room.height * TILE);
    for (let y = 0; y <= room.height; y++) g.lineBetween(0, y * TILE, room.width * TILE, y * TILE);

    // 床からの高さの目盛り（ジャンプ高さの確認用）
    const floorTop = room.spawn.y;
    g.lineStyle(1, C.ruler, 1);
    for (let h = 1; h <= 6; h++) {
      const y = (floorTop - h) * TILE;
      for (let x = TILE; x < room.width * TILE; x += 6) g.lineBetween(x, y, x + 3, y);
      this.add.text(TILE + 2, y - 9, `${h}`, { fontFamily: 'monospace', fontSize: "8px", fontStyle: "bold", color: '#6d87a8' }).setResolution(2);
    }

    // 壁
    for (let y = 0; y < room.height; y++) {
      for (let x = 0; x < room.width; x++) {
        if (!isSolid(room, x, y)) continue;
        g.fillStyle(C.wall, 1).fillRect(x * TILE, y * TILE, TILE, TILE);
        if (!isSolid(room, x, y - 1)) g.fillStyle(C.wallTop, 1).fillRect(x * TILE, y * TILE, TILE, 2);
      }
    }
  }

  private drawPlayer(): void {
    const { params } = this.deps;
    const s = this.state;
    const w = params.width * TILE;
    const h = params.height * TILE;
    const x = Math.round(s.x * TILE);
    const y = Math.round(s.y * TILE);
    const g = this.playerGfx.clear();
    g.fillStyle(C.player, 1).fillRect(x, y, w, h);
    // 向きが分かるように目を描く
    const ex = s.facing > 0 ? x + w - 4 : x + 2;
    g.fillStyle(C.eye, 1).fillRect(ex, y + 4, 2, 3);
  }

  private drawTrail(): void {
    const g = this.trailGfx.clear();
    if (!this.showTrail) return;
    this.trail.forEach((p, i) => {
      if (i % 3) return;
      g.fillStyle(C.trail, (i + 1) / this.trail.length).fillRect(p.x * TILE - 1, p.y * TILE - 1, 2, 2);
    });
  }
}
