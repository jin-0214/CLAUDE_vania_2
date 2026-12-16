import { describe, expect, it } from 'vitest';
import defaults from '../../data/player.json';
import type { PlayerParams } from './params';
import { createPlayer, placePlayer, stepPlayer, type InputFrame, type PlayerState } from './player';
import { loadWorld } from './rooms';
import { cellEdges, checkTransition, findSafeSpot, playerCell, validateConnections, type WorldRoom } from './world';

const P: PlayerParams = { ...defaults };
const DT = 1 / 60;
const world = loadWorld();
const byId = (id: string) => world.rooms.find((r) => r.id === id)!;

/** 入力を与えて frames だけ進め、通った部屋の id を記録する */
function play(start: WorldRoom, s: PlayerState, frames: number, input: (i: number, s: PlayerState, r: WorldRoom) => Partial<InputFrame>) {
  let cur = start;
  const visited = [cur.id];
  for (let i = 0; i < frames; i++) {
    const inp = { left: false, right: false, jumpPressed: false, jumpHeld: false, ...input(i, s, cur) };
    stepPlayer(s, inp, P, cur.room, DT);
    const next = checkTransition(world, cur, s, P);
    if (next !== cur) visited.push(next.id);
    cur = next;
  }
  return { cur, visited };
}

describe('ワールド', () => {
  it('すべての出口が隣の部屋の通れる場所につながっている', () => {
    expect(validateConnections(world)).toEqual([]);
  });

  it('開始の部屋に開始位置がある', () => {
    expect(world.start.room.spawn).not.toBeNull();
  });

  it('どのセルを選んでもワープ先が見つかる', () => {
    for (const r of world.rooms) {
      for (let cy = r.cy; cy < r.cy + r.ch; cy++) {
        for (let cx = r.cx; cx < r.cx + r.cw; cx++) {
          expect(findSafeSpot(world, r, cx, cy), `${r.id} (${cx},${cy})`).not.toBeNull();
        }
      }
    }
  });
});

describe('部屋の移動', () => {
  it('左へ歩くと縦穴の部屋に入る', () => {
    const s = createPlayer(world.start.room, P);
    const { cur } = play(world.start, s, 120, () => ({ left: true }));
    expect(cur.id).toBe('area1_r02');
    expect(s.onGround).toBe(true);
  });

  it('穴の先から右へ歩くと練習部屋に入る', () => {
    const s = placePlayer({ x: 31, y: 10 }, P);
    const { cur } = play(world.start, s, 120, () => ({ right: true }));
    expect(cur.id).toBe('test_room');
  });

  it('床の穴に落ちると下の部屋に入り、足場から跳んで戻れる', () => {
    const r01 = byId('area1_r01');
    const s = placePlayer({ x: 26, y: 10 }, P); // 穴の上
    s.onGround = false;
    const fall = play(r01, s, 120, () => ({}));
    expect(fall.cur.id).toBe('area1_r04');

    // 穴の真下の足場（r04 の (24..25, 1)）からジャンプし、左に寄せて r01 の床に乗る
    const s2 = placePlayer({ x: 24, y: 1 }, P);
    const back = play(byId('area1_r04'), s2, 120, (i) => ({ jumpPressed: i === 0, jumpHeld: true, left: i > 12 }));
    expect(back.cur.id).toBe('area1_r01');
    expect(s2.onGround).toBe(true);
  });

  it('部屋を移っても速度が引き継がれる', () => {
    const s = createPlayer(world.start.room, P);
    let vxBefore = 0;
    play(world.start, s, 120, (_i, st, r) => {
      if (r.id === 'area1_r01') vxBefore = st.vx;
      return { left: true };
    });
    expect(vxBefore).toBeCloseTo(-P.walkSpeed);
  });
});

describe('マップ', () => {
  it('セルの辺の種類を判定できる', () => {
    const r01 = byId('area1_r01');
    expect(cellEdges(world, r01, 1, 2)).toEqual({ top: 'wall', bottom: 'wall', left: 'exit', right: 'inside' });
    expect(cellEdges(world, r01, 2, 2)).toEqual({ top: 'wall', bottom: 'exit', left: 'inside', right: 'exit' });
  });

  it('プレイヤーのいるセルが分かる', () => {
    const r01 = byId('area1_r01');
    const s = createPlayer(r01.room, P);
    expect(playerCell(world, r01, s, P)).toEqual({ cx: 1, cy: 2 });
  });
});
