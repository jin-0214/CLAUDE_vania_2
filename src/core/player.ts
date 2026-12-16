import { derive, type PlayerParams } from './params';
import { isSolid, type Room } from './room';

export interface PlayerState {
  /** 当たり判定の左上（タイル座標） */
  x: number;
  y: number;
  /** 速度（タイル/秒、y は下向き正） */
  vx: number;
  vy: number;
  onGround: boolean;
  /** 1 = 右, -1 = 左 */
  facing: 1 | -1;
  /** ジャンプボタンで上昇中か（離したら上昇を抑える） */
  jumping: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
}

export interface InputFrame {
  left: boolean;
  right: boolean;
  /** このステップでジャンプボタンが押された */
  jumpPressed: boolean;
  /** ジャンプボタンが押されたままか */
  jumpHeld: boolean;
}

const EPS = 1e-6;

export function createPlayer(room: Room, p: PlayerParams): PlayerState {
  if (!room.spawn) throw new Error('この部屋には開始位置 P がありません');
  return placePlayer(room.spawn, p);
}

/** 足元のタイル位置（spawn と同じ形式）に立たせた状態を作る。 */
export function placePlayer(at: { x: number; y: number }, p: PlayerParams): PlayerState {
  return {
    x: at.x + (1 - p.width) / 2,
    y: at.y - p.height,
    vx: 0,
    vy: 0,
    onGround: true,
    facing: 1,
    jumping: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
  };
}

function approach(v: number, target: number, amount: number): number {
  return v < target ? Math.min(v + amount, target) : Math.max(v - amount, target);
}

/** 固定時間 dt（秒）だけプレイヤーを進める。s を書き換える。 */
export function stepPlayer(
  s: PlayerState,
  input: InputFrame,
  p: PlayerParams,
  room: Room,
  dt: number,
): void {
  const d = derive(p);

  // --- 横移動 ---
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir !== 0) s.facing = dir as 1 | -1;
  const accel = s.onGround
    ? dir !== 0 ? p.groundAccel : p.groundDecel
    : dir !== 0 ? p.airAccel : p.airDecel;
  s.vx = approach(s.vx, dir * p.walkSpeed, accel * dt);

  // --- ジャンプ（コヨーテタイムと先行入力） ---
  s.coyoteTimer = s.onGround ? p.coyoteTime : s.coyoteTimer - dt;
  s.jumpBufferTimer = input.jumpPressed ? p.jumpBuffer : s.jumpBufferTimer - dt;
  if (s.jumpBufferTimer > 0 && s.coyoteTimer > 0) {
    s.vy = -d.jumpVelocity;
    s.jumping = true;
    s.onGround = false;
    s.jumpBufferTimer = 0;
    s.coyoteTimer = 0;
  }
  // 短押し: ボタンを離したら上昇速度を抑える
  if (s.jumping && !input.jumpHeld && s.vy < -d.minJumpVelocity) {
    s.vy = -d.minJumpVelocity;
  }
  if (s.vy >= 0) s.jumping = false;

  // --- 重力 ---
  const g = s.vy > 0 ? d.gravity * p.fallGravityMultiplier : d.gravity;
  s.vy = Math.min(s.vy + g * dt, p.maxFallSpeed);

  // --- 移動と衝突（軸ごと） ---
  moveX(s, s.vx * dt, p, room);
  moveY(s, s.vy * dt, p, room);
}

function rowsOf(s: PlayerState, p: PlayerParams): [number, number] {
  return [Math.floor(s.y + EPS), Math.floor(s.y + p.height - EPS)];
}
function colsOf(s: PlayerState, p: PlayerParams): [number, number] {
  return [Math.floor(s.x + EPS), Math.floor(s.x + p.width - EPS)];
}

function moveX(s: PlayerState, dx: number, p: PlayerParams, room: Room): void {
  if (dx === 0) return;
  s.x += dx;
  const [r0, r1] = rowsOf(s, p);
  const col = dx > 0 ? Math.floor(s.x + p.width - EPS) : Math.floor(s.x + EPS);
  for (let ty = r0; ty <= r1; ty++) {
    if (isSolid(room, col, ty)) {
      s.x = dx > 0 ? col - p.width : col + 1;
      s.vx = 0;
      return;
    }
  }
}

function moveY(s: PlayerState, dy: number, p: PlayerParams, room: Room): void {
  s.y += dy;
  const [c0, c1] = colsOf(s, p);
  if (dy >= 0) {
    const row = Math.floor(s.y + p.height - EPS);
    for (let tx = c0; tx <= c1; tx++) {
      if (isSolid(room, tx, row)) {
        s.y = row - p.height;
        s.vy = 0;
        s.onGround = true;
        return;
      }
    }
    // 足元を少し下まで調べて、接地しているかを決める
    const below = Math.floor(s.y + p.height + 0.01);
    s.onGround = false;
    for (let tx = c0; tx <= c1; tx++) {
      if (isSolid(room, tx, below) && Math.abs(s.y + p.height - below) < 0.01) {
        s.onGround = true;
      }
    }
  } else {
    s.onGround = false;
    const row = Math.floor(s.y + EPS);
    for (let tx = c0; tx <= c1; tx++) {
      if (isSolid(room, tx, row)) {
        s.y = row + 1;
        s.vy = 0;
        s.jumping = false;
        return;
      }
    }
  }
}
