import Phaser from 'phaser';
import type { PlayerParams } from '../core/params';
import { createPlayer, placePlayer, stepPlayer, type PlayerState } from '../core/player';
import { isSolid } from '../core/room';
import { cellKey, checkTransition, findSafeSpot, playerCell, type World, type WorldRoom } from '../core/world';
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
  world: World;
  params: PlayerParams;
  input: InputCollector;
  /** 部屋を移ったときや、マップが更新されたときに呼ばれる */
  onChange?: () => void;
}

export class GameScene extends Phaser.Scene {
  private deps!: SceneDeps;
  private state!: PlayerState;
  private cur!: WorldRoom;
  private acc = 0;
  private roomLayer?: Phaser.GameObjects.Container;
  private playerGfx!: Phaser.GameObjects.Graphics;
  private trailGfx!: Phaser.GameObjects.Graphics;
  private trail: { x: number; y: number }[] = [];
  private follow!: Phaser.GameObjects.Zone;
  /** 訪れたセル（"cx,cy"） */
  readonly visited = new Set<string>();
  showTrail = true;
  paused = false;

  constructor() {
    super('game');
  }

  init(deps: SceneDeps): void {
    this.deps = deps;
  }

  create(): void {
    this.trailGfx = this.add.graphics().setDepth(1);
    this.playerGfx = this.add.graphics().setDepth(2);
    this.follow = this.add.zone(0, 0, 1, 1);
    const cam = this.cameras.main;
    cam.setBackgroundColor(C.bg);
    cam.setZoom(2); // 内部解像度 640x360 を 2 倍表示（見た目は 320x180 相当）
    cam.startFollow(this.follow, true, 0.15, 0.15);
    cam.setDeadzone(TILE * 2, TILE * 2);
    this.respawn();
  }

  /** 開始位置に戻す（マップの記録も消す）。 */
  respawn(): void {
    this.visited.clear();
    this.state = createPlayer(this.deps.world.start.room, this.deps.params);
    this.enterRoom(this.deps.world.start);
  }

  /** デバッグ用: 指定したセルの近くに移動する。 */
  warp(cx: number, cy: number): boolean {
    const r = this.deps.world.rooms.find((w) => cx >= w.cx && cy >= w.cy && cx < w.cx + w.cw && cy < w.cy + w.ch);
    if (!r) return false;
    const spot = findSafeSpot(this.deps.world, r, cx, cy);
    if (!spot) return false;
    this.state = placePlayer(spot, this.deps.params);
    this.enterRoom(r);
    return true;
  }

  get room(): WorldRoom {
    return this.cur;
  }

  getState(): Readonly<PlayerState> {
    return this.state;
  }

  /** いまいるセル */
  getCell(): { cx: number; cy: number } {
    return playerCell(this.deps.world, this.cur, this.state, this.deps.params);
  }

  update(_time: number, deltaMs: number): void {
    if (this.paused) {
      this.deps.input.take(); // 止めている間の入力は捨てる
      return;
    }
    const { world, params, input } = this.deps;
    // 固定ステップ（60Hz）で進める。重い瞬間に追いつき過ぎないよう上限を設ける。
    this.acc = Math.min(this.acc + deltaMs / 1000, STEP * 5);
    while (this.acc >= STEP) {
      stepPlayer(this.state, input.take(), params, this.cur.room, STEP);
      this.acc -= STEP;
      const next = checkTransition(world, this.cur, this.state, params);
      if (next !== this.cur) this.enterRoom(next, true);
      this.markVisited();
      this.trail.push({ x: this.state.x + params.width / 2, y: this.state.y + params.height });
      if (this.trail.length > TRAIL_LEN) this.trail.shift();
    }
    this.updateFollow();
    this.drawPlayer();
    this.drawTrail();
  }

  private markVisited(): void {
    const { cx, cy } = this.getCell();
    const k = cellKey(cx, cy);
    if (!this.visited.has(k)) {
      this.visited.add(k);
      this.deps.onChange?.();
    }
  }

  private enterRoom(r: WorldRoom, fromTransition = false): void {
    this.cur = r;
    this.trail = [];
    this.acc = 0;
    this.roomLayer?.destroy();
    this.roomLayer = this.drawRoom(r);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, r.room.width * TILE, r.room.height * TILE);
    this.updateFollow();
    cam.centerOn(this.follow.x, this.follow.y);
    if (fromTransition) cam.fadeIn(140, 17, 19, 24);
    this.markVisited();
    this.deps.onChange?.();
  }

  private updateFollow(): void {
    const { params } = this.deps;
    this.follow.setPosition((this.state.x + params.width / 2) * TILE, (this.state.y + params.height / 2) * TILE);
  }

  private drawRoom(r: WorldRoom): Phaser.GameObjects.Container {
    const { room } = r;
    const layer = this.add.container(0, 0).setDepth(0);
    const g = this.add.graphics();
    layer.add(g);
    // 方眼（1 タイルごと）
    g.lineStyle(1, C.grid, 1);
    for (let x = 0; x <= room.width; x++) g.lineBetween(x * TILE, 0, x * TILE, room.height * TILE);
    for (let y = 0; y <= room.height; y++) g.lineBetween(0, y * TILE, room.width * TILE, y * TILE);

    // 床からの高さの目盛り（data/world.json で ruler を指定した部屋だけ）
    if (r.ruler !== undefined) {
      g.lineStyle(1, C.ruler, 1);
      for (let h = 1; h <= 6; h++) {
        const y = (r.ruler - h) * TILE;
        for (let x = TILE; x < room.width * TILE; x += 6) g.lineBetween(x, y, x + 3, y);
        layer.add(
          this.add.text(TILE + 2, y - 9, `${h}`, { fontFamily: 'monospace', fontSize: '8px', fontStyle: 'bold', color: '#6d87a8' }).setResolution(2),
        );
      }
    }

    // 壁
    for (let y = 0; y < room.height; y++) {
      for (let x = 0; x < room.width; x++) {
        if (!isSolid(room, x, y)) continue;
        g.fillStyle(C.wall, 1).fillRect(x * TILE, y * TILE, TILE, TILE);
        if (y > 0 && !isSolid(room, x, y - 1)) g.fillStyle(C.wallTop, 1).fillRect(x * TILE, y * TILE, TILE, 2);
      }
    }

    // 部屋の名前（左上に小さく）
    layer.add(
      this.add.text(TILE + 2, TILE + 2, r.id, { fontFamily: 'monospace', fontSize: '8px', color: '#5b6270' }).setResolution(2),
    );
    return layer;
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
