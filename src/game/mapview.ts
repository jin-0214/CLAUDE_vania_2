import { cellEdges, cellKey, type World } from '../core/world';

export interface MapViewState {
  world: World;
  visited: Set<string>;
  /** プレイヤーのいるセル */
  here: { cx: number; cy: number };
  currentRoom: string;
  /** 訪れていないセルも薄く表示する（デバッグ） */
  revealAll: boolean;
}

const COL = {
  bg: '#0f1115',
  room: '#2f4f7a',
  roomHere: '#3f6aa3',
  unvisited: '#1e2430',
  wall: '#d7dde8',
  wallDim: '#4a5262',
  here: '#ffd35c',
};

/**
 * マップを canvas に描く。
 * view を渡すとその範囲（セル単位）だけを描く（ミニマップ）。省略すると全体。
 * 戻り値は、画面座標からセルを求める関数（クリックでワープするため）。
 */
export function drawMap(
  canvas: HTMLCanvasElement,
  st: MapViewState,
  view?: { cx: number; cy: number; w: number; h: number },
  blink = false,
): (px: number, py: number) => { cx: number; cy: number } {
  const { world } = st;
  const dpr = window.devicePixelRatio || 1;
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COL.bg;
  ctx.fillRect(0, 0, cw, ch);

  // 表示範囲（セル）
  let minX: number, minY: number, spanX: number, spanY: number;
  if (view) {
    minX = view.cx - (view.w - 1) / 2;
    minY = view.cy - (view.h - 1) / 2;
    spanX = view.w;
    spanY = view.h;
  } else {
    minX = Math.min(...world.rooms.map((r) => r.cx)) - 0.5;
    minY = Math.min(...world.rooms.map((r) => r.cy)) - 0.5;
    spanX = Math.max(...world.rooms.map((r) => r.cx + r.cw)) + 0.5 - minX;
    spanY = Math.max(...world.rooms.map((r) => r.cy + r.ch)) + 0.5 - minY;
  }
  // セルは横長（20x12 タイル）の比率で描く
  const aspect = world.cellW / world.cellH;
  const cellH = Math.min(cw / (spanX * aspect), ch / spanY);
  const cellW = cellH * aspect;
  const offX = (cw - cellW * spanX) / 2 - minX * cellW;
  const offY = (ch - cellH * spanY) / 2 - minY * cellH;
  const lw = Math.max(1.5, cellH / 14);

  for (const r of world.rooms) {
    for (let cy = r.cy; cy < r.cy + r.ch; cy++) {
      for (let cx = r.cx; cx < r.cx + r.cw; cx++) {
        const seen = st.visited.has(cellKey(cx, cy));
        if (!seen && !st.revealAll) continue;
        const x = offX + cx * cellW;
        const y = offY + cy * cellH;
        ctx.fillStyle = !seen ? COL.unvisited : r.id === st.currentRoom ? COL.roomHere : COL.room;
        ctx.fillRect(x, y, cellW + 0.5, cellH + 0.5);

        // 外壁は線、出口は線を途切れさせる
        const e = cellEdges(world, r, cx, cy);
        ctx.strokeStyle = seen ? COL.wall : COL.wallDim;
        ctx.lineWidth = lw;
        const seg = (x1: number, y1: number, x2: number, y2: number, kind: string) => {
          if (kind === 'inside') return;
          ctx.beginPath();
          if (kind === 'wall') {
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
          } else {
            // 中央 40% を空ける
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
            ctx.moveTo(x1, y1);
            ctx.lineTo(x1 + (mx - x1) * 0.6, y1 + (my - y1) * 0.6);
            ctx.moveTo(x2 + (mx - x2) * 0.6, y2 + (my - y2) * 0.6);
            ctx.lineTo(x2, y2);
          }
          ctx.stroke();
        };
        seg(x, y, x + cellW, y, e.top);
        seg(x, y + cellH, x + cellW, y + cellH, e.bottom);
        seg(x, y, x, y + cellH, e.left);
        seg(x + cellW, y, x + cellW, y + cellH, e.right);
      }
    }
  }

  // 現在地
  if (!blink || Math.floor(performance.now() / 400) % 2 === 0) {
    const r = Math.max(3, cellH * 0.18);
    ctx.fillStyle = COL.here;
    ctx.beginPath();
    ctx.arc(offX + (st.here.cx + 0.5) * cellW, offY + (st.here.cy + 0.5) * cellH, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return (px, py) => ({ cx: Math.floor((px - offX) / cellW), cy: Math.floor((py - offY) / cellH) });
}
