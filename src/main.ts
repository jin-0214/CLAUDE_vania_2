import Phaser from 'phaser';
import { loadWorld } from './core/rooms';
import { validateConnections } from './core/world';
import { GameScene } from './game/GameScene';
import { InputCollector } from './game/input';
import { drawMap, type MapViewState } from './game/mapview';
import { buildPanel, loadParams } from './game/tuning';

const world = loadWorld();
for (const e of validateConnections(world)) console.warn('[ワールド]', e);
const params = loadParams();
const input = new InputCollector();
input.bindTouch(document.getElementById('pad')!);
buildPanel(document.getElementById('panel')!, params);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mini = $<HTMLCanvasElement>('minimap');
const mapDlg = $('map');
const mapCanvas = $<HTMLCanvasElement>('mapcanvas');
const reveal = $<HTMLInputElement>('reveal');
const mapInfo = $('mapinfo');

const scene = new GameScene();
const mapState = (): MapViewState => ({
  world,
  visited: scene.visited,
  here: scene.getCell(),
  currentRoom: scene.room.id,
  revealAll: reveal.checked,
});
const totalCells = world.rooms.reduce((n, r) => n + r.cw * r.ch, 0);

/** ミニマップ（いる場所のまわり 5x3 セル）を描き直す */
function refreshMini(): void {
  const st = mapState();
  drawMap(mini, { ...st, revealAll: false }, { cx: st.here.cx, cy: st.here.cy, w: 5, h: 3 });
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 640,
  height: 360,
  pixelArt: true,
  backgroundColor: '#1d2027',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  banner: false,
});
game.scene.add('game', scene, true, { world, params, input, onChange: refreshMini });

// --- マップ画面 ---
let cellAt: ReturnType<typeof drawMap> | null = null;
let raf = 0;
function drawFull(): void {
  cellAt = drawMap(mapCanvas, mapState(), undefined, true);
  mapInfo.textContent = `探索 ${scene.visited.size} / ${totalCells} マス　いまの部屋: ${scene.room.id}`;
  raf = requestAnimationFrame(drawFull);
}
function setMap(open: boolean): void {
  mapDlg.hidden = !open;
  scene.paused = open;
  $('mapbtn').setAttribute('aria-pressed', String(open));
  cancelAnimationFrame(raf);
  if (open) drawFull();
}
$('mapbtn').addEventListener('click', () => setMap(mapDlg.hidden));
$('mapclose').addEventListener('click', () => setMap(false));
mapCanvas.addEventListener('click', (e) => {
  if (!reveal.checked || !cellAt) return;
  const rect = mapCanvas.getBoundingClientRect();
  const { cx, cy } = cellAt(e.clientX - rect.left, e.clientY - rect.top);
  if (scene.warp(cx, cy)) setMap(false);
});

// --- 調整パネルとショートカット ---
const panel = $('panel');
const toggle = () => {
  panel.hidden = !panel.hidden;
};
$('tune').addEventListener('click', toggle);
$('close').addEventListener('click', toggle);
$('respawn').addEventListener('click', () => scene.respawn());
const trailBtn = $('trail');
const setTrail = (on: boolean) => {
  scene.showTrail = on;
  trailBtn.setAttribute('aria-pressed', String(on));
};
trailBtn.addEventListener('click', () => setTrail(!scene.showTrail));
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.tagName === 'INPUT' && (e.target as HTMLInputElement).type === 'range') return;
  if (e.code === 'KeyT') toggle();
  if (e.code === 'KeyG') setTrail(!scene.showTrail);
  if (e.code === 'KeyR') scene.respawn();
  if (e.code === 'KeyM' || (e.code === 'Escape' && !mapDlg.hidden)) setMap(mapDlg.hidden && e.code === 'KeyM');
});
window.addEventListener('resize', refreshMini);

// 自動テスト用の窓口
declare global {
  interface Window { __cv2: unknown }
}
window.__cv2 = {
  getState: () => scene.getState(),
  room: () => scene.room.id,
  visited: () => [...scene.visited],
  warp: (cx: number, cy: number) => scene.warp(cx, cy),
  params,
};
