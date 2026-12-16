import Phaser from 'phaser';
import roomText from '../rooms/test_room.txt?raw';
import { parseRoom } from './core/room';
import { GameScene } from './game/GameScene';
import { InputCollector } from './game/input';
import { buildPanel, loadParams } from './game/tuning';

const room = parseRoom(roomText);
const params = loadParams();
const input = new InputCollector();
input.bindTouch(document.getElementById('pad')!);
buildPanel(document.getElementById('panel')!, params);

const scene = new GameScene();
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
game.scene.add('game', scene, true, { room, params, input });

// パネルとショートカット
const panel = document.getElementById('panel')!;
const toggle = () => {
  panel.hidden = !panel.hidden;
};
document.getElementById('tune')!.addEventListener('click', toggle);
document.getElementById('close')!.addEventListener('click', toggle);
document.getElementById('respawn')!.addEventListener('click', () => scene.respawn());
const trailBtn = document.getElementById('trail')!;
const setTrail = (on: boolean) => {
  scene.showTrail = on;
  trailBtn.setAttribute('aria-pressed', String(on));
};
trailBtn.addEventListener('click', () => setTrail(!scene.showTrail));
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
  if (e.code === 'KeyT') toggle();
  if (e.code === 'KeyG') setTrail(!scene.showTrail);
  if (e.code === 'KeyR') scene.respawn();
});

// 自動テスト用の窓口
declare global {
  interface Window { __cv2: unknown }
}
window.__cv2 = { getState: () => scene.getState(), params, room };
