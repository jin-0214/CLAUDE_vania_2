import defaults from '../../data/player.json';
import type { PlayerParams } from '../core/params';

const KEY = 'cv2.params.v1';

interface Spec { key: keyof PlayerParams; label: string; min: number; max: number; step: number; unit: string }

/** 調整パネルに出す項目（企画書 2.2 の表と同じ並び）。 */
export const SPECS: Spec[] = [
  { key: 'walkSpeed', label: '歩行速度', min: 2, max: 14, step: 0.5, unit: 'タイル/秒' },
  { key: 'groundAccel', label: '地上の加速', min: 10, max: 200, step: 5, unit: '' },
  { key: 'groundDecel', label: '地上の減速', min: 10, max: 200, step: 5, unit: '' },
  { key: 'airAccel', label: '空中の加速', min: 5, max: 200, step: 5, unit: '' },
  { key: 'airDecel', label: '空中の減速', min: 0, max: 200, step: 5, unit: '' },
  { key: 'maxJumpHeight', label: '最大ジャンプ高', min: 1, max: 8, step: 0.25, unit: 'タイル' },
  { key: 'minJumpHeight', label: '最小ジャンプ高', min: 0.5, max: 5, step: 0.25, unit: 'タイル' },
  { key: 'timeToApex', label: '頂点までの時間', min: 0.15, max: 0.8, step: 0.01, unit: '秒' },
  { key: 'fallGravityMultiplier', label: '落下時の重力倍率', min: 1, max: 4, step: 0.1, unit: '倍' },
  { key: 'maxFallSpeed', label: '落下速度上限', min: 6, max: 40, step: 1, unit: 'タイル/秒' },
  { key: 'coyoteTime', label: 'コヨーテタイム', min: 0, max: 0.3, step: 0.01, unit: '秒' },
  { key: 'jumpBuffer', label: 'ジャンプ先行入力', min: 0, max: 0.3, step: 0.01, unit: '秒' },
];

export function loadParams(): PlayerParams {
  const p: PlayerParams = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved && typeof saved === 'object') {
      for (const s of SPECS) if (typeof saved[s.key] === 'number') p[s.key] = saved[s.key];
    }
  } catch { /* 保存できない環境では既定値のまま */ }
  return p;
}

function save(p: PlayerParams): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* 無視 */ }
}

/** スライダーを作り、変更をその場で params に反映する。 */
export function buildPanel(root: HTMLElement, params: PlayerParams): void {
  const list = root.querySelector<HTMLElement>('#sliders')!;
  const fmt = (v: number) => String(Math.round(v * 100) / 100);
  list.innerHTML = SPECS.map((s) => `
    <label class="row">
      <span class="name">${s.label}</span>
      <input type="range" id="p-${s.key}" min="${s.min}" max="${s.max}" step="${s.step}">
      <output id="o-${s.key}"></output><span class="unit">${s.unit}</span>
    </label>`).join('');

  const sync = () => {
    for (const s of SPECS) {
      root.querySelector<HTMLInputElement>(`#p-${s.key}`)!.value = String(params[s.key]);
      root.querySelector<HTMLOutputElement>(`#o-${s.key}`)!.textContent = fmt(params[s.key]);
    }
  };
  for (const s of SPECS) {
    root.querySelector<HTMLInputElement>(`#p-${s.key}`)!.addEventListener('input', (e) => {
      params[s.key] = Number((e.target as HTMLInputElement).value);
      root.querySelector<HTMLOutputElement>(`#o-${s.key}`)!.textContent = fmt(params[s.key]);
      save(params);
    });
  }
  root.querySelector('#reset')!.addEventListener('click', () => {
    Object.assign(params, defaults);
    save(params);
    sync();
  });
  const copyBtn = root.querySelector<HTMLButtonElement>('#copy')!;
  copyBtn.addEventListener('click', async () => {
    const json = JSON.stringify(params, null, 2);
    const out = root.querySelector<HTMLTextAreaElement>('#json')!;
    out.value = json;
    out.hidden = false;
    try {
      await navigator.clipboard.writeText(json);
      copyBtn.textContent = 'コピーしました';
    } catch {
      out.select();
      copyBtn.textContent = '下の欄からコピーしてください';
    }
    setTimeout(() => (copyBtn.textContent = '数値をJSONでコピー'), 2000);
  });
  sync();
}
