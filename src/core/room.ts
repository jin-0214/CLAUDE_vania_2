/**
 * ASCII で書かれた部屋データを読み込む。
 *   ;  で始まる行はコメント
 *   #  壁・床（通れない）
 *   .  空間
 *   P  プレイヤーの開始位置（足元のタイル）
 */
export interface Room {
  width: number;
  height: number;
  /** solid[y * width + x] */
  solid: boolean[];
  /** 開始位置（タイル座標。x はタイルの左端、y はタイルの下端＝足元） */
  spawn: { x: number; y: number };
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
  if (!spawn) throw new Error('開始位置 P がありません');
  return { width, height, solid, spawn };
}

/** 部屋の外は壁として扱う。 */
export function isSolid(room: Room, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true;
  return room.solid[ty * room.width + tx];
}
