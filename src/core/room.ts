/**
 * ASCII で書かれた部屋データを読み込む。
 *   ;  で始まる行はコメント
 *   #  壁・床（通れない）
 *   .  空間
 *   P  プレイヤーの開始位置（足元のタイル）。開始の部屋にだけ置く
 *
 * 外周の壁に空いた穴は「出口」で、隣の部屋につながる（data/world.json）。
 */
export interface Room {
  width: number;
  height: number;
  /** solid[y * width + x] */
  solid: boolean[];
  /** 開始位置（タイル座標。x はタイルの左端、y はタイルの下端＝足元）。無ければ null */
  spawn: { x: number; y: number } | null;
}

export function parseRoom(text: string): Room {
  const rows = text
    .split(/\r?\n/)
    .filter((l) => l.length > 0 && !l.startsWith(';'));
  if (rows.length === 0) throw new Error('部屋データが空です');
  const width = rows[0].length;
  const height = rows.length;
  const solid: boolean[] = [];
  let spawn: Room['spawn'] | null = null;
  rows.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`${y + 1} 行目の幅が ${row.length} です（${width} であるべき）`);
    }
    [...row].forEach((ch, x) => {
      if (ch === 'P') spawn = { x, y: y + 1 };
      else if (ch !== '#' && ch !== '.') throw new Error(`不明な文字 "${ch}" (${x}, ${y})`);
      solid.push(ch === '#');
    });
  });
  return { width, height, solid, spawn };
}

/**
 * 部屋の外は、いちばん近い外周タイルと同じとみなす。
 * 外周の壁はそのまま外へ続き、出口の穴は外へ抜けられる。
 */
export function isSolid(room: Room, tx: number, ty: number): boolean {
  const x = Math.min(Math.max(tx, 0), room.width - 1);
  const y = Math.min(Math.max(ty, 0), room.height - 1);
  return room.solid[y * room.width + x];
}
