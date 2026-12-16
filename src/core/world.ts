import type { PlayerParams } from './params';
import type { PlayerState } from './player';
import { isSolid, parseRoom, type Room } from './room';

/** data/world.json の形 */
export interface WorldDef {
  /** マップの 1 マス（セル）の大きさ（タイル） */
  cell: { w: number; h: number };
  start: string;
  /** x, y はセル単位の位置。ruler は高さ目盛りの基準にする床の行（任意） */
  rooms: { id: string; x: number; y: number; ruler?: number }[];
}

export interface WorldRoom {
  id: string;
  room: Room;
  /** セル単位の位置と大きさ */
  cx: number;
  cy: number;
  cw: number;
  ch: number;
  /** タイル単位の原点（ワールド座標） */
  ox: number;
  oy: number;
  ruler?: number;
}

export interface World {
  cellW: number;
  cellH: number;
  start: WorldRoom;
  rooms: WorldRoom[];
}

/** 部屋データを読み込み、大きさと重なりを確かめてワールドを作る。 */
export function buildWorld(def: WorldDef, texts: Record<string, string>): World {
  const { w: cellW, h: cellH } = def.cell;
  const rooms = def.rooms.map((r): WorldRoom => {
    const text = texts[r.id];
    if (text === undefined) throw new Error(`rooms/${r.id}.txt がありません`);
    const room = parseRoom(text);
    if (room.width % cellW || room.height % cellH) {
      throw new Error(`${r.id} の大きさ ${room.width}x${room.height} がセル ${cellW}x${cellH} の倍数ではありません`);
    }
    return {
      id: r.id, room,
      cx: r.x, cy: r.y, cw: room.width / cellW, ch: room.height / cellH,
      ox: r.x * cellW, oy: r.y * cellH,
      ruler: r.ruler,
    };
  });
  const used = new Map<string, string>();
  for (const r of rooms) {
    for (let y = r.cy; y < r.cy + r.ch; y++) {
      for (let x = r.cx; x < r.cx + r.cw; x++) {
        const k = cellKey(x, y);
        if (used.has(k)) throw new Error(`${r.id} と ${used.get(k)} がセル ${k} で重なっています`);
        used.set(k, r.id);
      }
    }
  }
  const start = rooms.find((r) => r.id === def.start);
  if (!start) throw new Error(`開始の部屋 ${def.start} がありません`);
  return { cellW, cellH, start, rooms };
}

export const cellKey = (cx: number, cy: number) => `${cx},${cy}`;

/** ワールドのタイル座標を含む部屋 */
export function roomAt(world: World, wx: number, wy: number): WorldRoom | undefined {
  return world.rooms.find(
    (r) => wx >= r.ox && wy >= r.oy && wx < r.ox + r.room.width && wy < r.oy + r.room.height,
  );
}

/**
 * 出口のつながりを確かめる。外周の穴の外側が、別の部屋の通れるタイルになっていなければエラー。
 * 戻り値はエラーの一覧（空ならOK）。
 */
export function validateConnections(world: World): string[] {
  const errors: string[] = [];
  for (const r of world.rooms) {
    const { width: w, height: h } = r.room;
    const edge: [number, number, number, number, string][] = [];
    for (let y = 0; y < h; y++) {
      edge.push([0, y, -1, 0, '左'], [w - 1, y, 1, 0, '右']);
    }
    for (let x = 0; x < w; x++) {
      edge.push([x, 0, 0, -1, '上'], [x, h - 1, 0, 1, '下']);
    }
    for (const [x, y, dx, dy, side] of edge) {
      if (isSolid(r.room, x, y)) continue;
      const wx = r.ox + x + dx;
      const wy = r.oy + y + dy;
      const other = roomAt(world, wx, wy);
      if (!other) {
        errors.push(`${r.id} の${side}の出口 (${x},${y}) の先に部屋がありません`);
      } else if (isSolid(other.room, wx - other.ox, wy - other.oy)) {
        errors.push(`${r.id} の${side}の出口 (${x},${y}) の先が ${other.id} の壁です`);
      }
    }
  }
  return errors;
}

/**
 * プレイヤーの中心が今の部屋の外に出たら、隣の部屋に移す。
 * 位置は新しい部屋の座標に直し、速度はそのまま引き継ぐ。移った先の部屋を返す。
 */
export function checkTransition(world: World, cur: WorldRoom, s: PlayerState, p: PlayerParams): WorldRoom {
  const cx = s.x + p.width / 2;
  const cy = s.y + p.height / 2;
  if (cx >= 0 && cy >= 0 && cx < cur.room.width && cy < cur.room.height) return cur;
  const next = roomAt(world, cur.ox + cx, cur.oy + cy);
  if (!next) return cur;
  s.x += cur.ox - next.ox;
  s.y += cur.oy - next.oy;
  return next;
}

/** プレイヤーの中心があるセル（ワールドのセル座標） */
export function playerCell(world: World, cur: WorldRoom, s: PlayerState, p: PlayerParams): { cx: number; cy: number } {
  const x = Math.min(Math.max(s.x + p.width / 2, 0), cur.room.width - 1e-6);
  const y = Math.min(Math.max(s.y + p.height / 2, 0), cur.room.height - 1e-6);
  return { cx: cur.cx + Math.floor(x / world.cellW), cy: cur.cy + Math.floor(y / world.cellH) };
}

export type EdgeKind = 'wall' | 'exit' | 'inside';

/** マップ表示用: あるセルの上下左右の辺が、外壁か・出口か・部屋の内側か */
export function cellEdges(world: World, r: WorldRoom, cx: number, cy: number): Record<'top' | 'bottom' | 'left' | 'right', EdgeKind> {
  const lx = (cx - r.cx) * world.cellW;
  const ly = (cy - r.cy) * world.cellH;
  const { width: w, height: h } = r.room;
  const scan = (xs: number[], ys: number[]): EdgeKind =>
    xs.some((x) => ys.some((y) => !isSolid(r.room, x, y))) ? 'exit' : 'wall';
  const range = (a: number, n: number) => Array.from({ length: n }, (_, i) => a + i);
  return {
    top: ly === 0 ? scan(range(lx, world.cellW), [0]) : 'inside',
    bottom: ly + world.cellH === h ? scan(range(lx, world.cellW), [h - 1]) : 'inside',
    left: lx === 0 ? scan([0], range(ly, world.cellH)) : 'inside',
    right: lx + world.cellW === w ? scan([w - 1], range(ly, world.cellH)) : 'inside',
  };
}

/**
 * 指定したセルの近くで安全に立てる場所を探す（デバッグ用ワープ）。
 * 下が床で、上に 2 タイル分の空間がある場所のうち、セルの中心に最も近いものを選ぶ。
 */
export function findSafeSpot(world: World, r: WorldRoom, cx: number, cy: number): { x: number; y: number } | null {
  const { room } = r;
  const tx = (cx - r.cx + 0.5) * world.cellW;
  const ty = (cy - r.cy + 0.5) * world.cellH;
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = 1; y < room.height - 1; y++) {
    for (let x = 1; x < room.width - 1; x++) {
      if (isSolid(room, x, y) || isSolid(room, x, y - 1) || !isSolid(room, x, y + 1)) continue;
      const d = Math.abs(x + 0.5 - tx) + Math.abs(y - ty) * 2;
      if (!best || d < best.d) best = { x, y: y + 1, d };
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}
