import { describe, expect, it } from 'vitest';
import defaults from '../../data/player.json';
import { derive, type PlayerParams } from './params';
import { createPlayer, stepPlayer, type InputFrame, type PlayerState } from './player';
import { parseRoom, type Room } from './room';

const DT = 1 / 60;
const P: PlayerParams = { ...defaults };

// 天井の高い空き部屋（床の上面は y = 19）
const OPEN = parseRoom(
  ['#'.repeat(30), ...Array.from({ length: 18 }, () => '#' + '.'.repeat(28) + '#'), '#..P' + '.'.repeat(26), '#'.repeat(30)]
    .map((r) => r.padEnd(30, '#').slice(0, 30))
    .join('\n'),
);

const idle: InputFrame = { left: false, right: false, jumpPressed: false, jumpHeld: false };

function run(s: PlayerState, room: Room, frames: number, input: (i: number) => InputFrame) {
  let peak = Infinity;
  for (let i = 0; i < frames; i++) {
    stepPlayer(s, input(i), P, room, DT);
    peak = Math.min(peak, s.y);
  }
  return peak;
}

function settle(room: Room): PlayerState {
  const s = createPlayer(room, P);
  run(s, room, 10, () => idle);
  return s;
}

describe('derive', () => {
  it('初速と重力から最高到達点が maxJumpHeight になる', () => {
    const d = derive(P);
    expect(d.jumpVelocity ** 2 / (2 * d.gravity)).toBeCloseTo(P.maxJumpHeight);
  });
});

describe('ジャンプ', () => {
  it('長押しで maxJumpHeight だけ跳ぶ', () => {
    const s = settle(OPEN);
    const startY = s.y;
    const peak = run(s, OPEN, 90, (i) => ({ ...idle, jumpPressed: i === 0, jumpHeld: true }));
    expect(startY - peak).toBeGreaterThan(P.maxJumpHeight * 0.95);
    expect(startY - peak).toBeLessThan(P.maxJumpHeight * 1.05);
  });

  it('短押しで minJumpHeight 付近まで跳ぶ', () => {
    const s = settle(OPEN);
    const startY = s.y;
    const peak = run(s, OPEN, 90, (i) => ({ ...idle, jumpPressed: i === 0, jumpHeld: i === 0 }));
    expect(startY - peak).toBeGreaterThan(P.minJumpHeight * 0.9);
    expect(startY - peak).toBeLessThan(P.minJumpHeight * 1.25);
  });

  it('着地して止まる', () => {
    const s = settle(OPEN);
    const startY = s.y;
    run(s, OPEN, 120, (i) => ({ ...idle, jumpPressed: i === 0, jumpHeld: true }));
    expect(s.onGround).toBe(true);
    expect(s.y).toBeCloseTo(startY);
  });

  it('先行入力: 着地の少し前に押したジャンプが着地時に出る', () => {
    const s = settle(OPEN);
    s.y -= 1; // 1 タイル浮かせる
    s.onGround = false;
    let jumped = false;
    for (let i = 0; i < 60 && !jumped; i++) {
      // 床まで残り 0.3 タイル以内で一度だけ押す
      const near = 19 - (s.y + P.height) < 0.3 && s.vy > 0;
      stepPlayer(s, { ...idle, jumpPressed: near, jumpHeld: true }, P, OPEN, DT);
      if (s.vy < 0) jumped = true;
    }
    expect(jumped).toBe(true);
  });

  it('空中では（コヨーテタイムを過ぎたら）ジャンプできない', () => {
    const s = settle(OPEN);
    s.y -= 5;
    s.onGround = false;
    s.coyoteTimer = 0;
    run(s, OPEN, 10, () => idle);
    stepPlayer(s, { ...idle, jumpPressed: true, jumpHeld: true }, P, OPEN, DT);
    expect(s.vy).toBeGreaterThan(0);
  });
});

describe('横移動', () => {
  it('walkSpeed まで加速する', () => {
    const s = settle(OPEN);
    run(s, OPEN, 60, () => ({ ...idle, right: true }));
    expect(s.vx).toBeCloseTo(P.walkSpeed);
  });

  it('壁で止まり、めり込まない', () => {
    const s = settle(OPEN);
    run(s, OPEN, 600, () => ({ ...idle, right: true }));
    expect(s.x + P.width).toBeLessThanOrEqual(29 + 1e-6);
    expect(s.vx).toBe(0);
  });
});

describe('テスト部屋', () => {
  it('部屋ファイルが読み込める', async () => {
    const fs = await import('node:fs');
    const room = parseRoom(fs.readFileSync('rooms/test_room.txt', 'utf8'));
    expect(room.width).toBe(64);
    expect(room.height).toBe(18);
  });
});
