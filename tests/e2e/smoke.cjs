// ビルド済みの dist をヘッドレスブラウザで開き、実際に操作して確かめる。
// 実行: npm run build && npm run e2e   （スクリーンショットは tests/e2e/out/）
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIST = path.resolve(__dirname, '../../dist');
const OUT = path.resolve(__dirname, 'out');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(DIST, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
      if (!p.startsWith(DIST) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    }).listen(0, () => resolve(srv));
  });
}

function check(cond, msg) {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`);
  if (!cond) process.exitCode = 1;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve();
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto(url);
  await page.waitForFunction(() => window.__cv2 && document.querySelector('canvas'));
  await page.waitForTimeout(500);
  const st = () => page.evaluate(() => ({ ...window.__cv2.getState() }));

  const s0 = await st();
  check(s0.onGround, '開始時に床に立っている');

  // 長押しジャンプの最高到達点を測る
  const floorY = s0.y;
  await page.keyboard.down('Space');
  let peak = floorY;
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(20);
    peak = Math.min(peak, (await st()).y);
  }
  await page.screenshot({ path: path.join(OUT, 'jump.png') });
  await page.keyboard.up('Space');
  const h = floorY - peak;
  const target = (await page.evaluate(() => window.__cv2.params.maxJumpHeight));
  check(Math.abs(h - target) < 0.35, `長押しジャンプの高さ ${h.toFixed(2)} タイル（設定 ${target}）`);
  await page.waitForTimeout(800);
  check((await st()).onGround, '着地した');

  // 左へ歩いて縦穴の部屋へ
  check((await page.evaluate(() => window.__cv2.room())) === 'area1_r01', '開始の部屋にいる');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowLeft');
  await page.waitForTimeout(400);
  check((await page.evaluate(() => window.__cv2.room())) === 'area1_r02', '左へ歩くと縦穴の部屋（area1_r02）に移る');
  await page.screenshot({ path: path.join(OUT, 'room2.png') });
  const visited = await page.evaluate(() => window.__cv2.visited());
  check(visited.length >= 2, `訪れたセルが記録される (${visited.join(' ')})`);

  // マップ画面
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(300);
  check(await page.isVisible('#map'), 'M キーでマップが開く');
  await page.screenshot({ path: path.join(OUT, 'map.png') });
  await page.check('#reveal');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'map_reveal.png') });
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(200);
  check(!(await page.isVisible('#map')), 'もう一度 M でマップが閉じる');

  // デバッグワープで練習部屋へ
  await page.evaluate(() => window.__cv2.warp(4, 2));
  await page.waitForTimeout(500);
  check((await page.evaluate(() => window.__cv2.room())) === 'test_room', 'ワープで練習部屋に移る');
  await page.screenshot({ path: path.join(OUT, 'test_room.png') });

  await page.click('#tune');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'panel.png') });
  check(await page.isVisible('#sliders input'), '調整パネルが開く');

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await mobile.goto(url);
  await mobile.waitForTimeout(800);
  await mobile.screenshot({ path: path.join(OUT, 'mobile.png') });
  check(await mobile.isVisible('#pad .jump'), 'スマホでタッチボタンが表示される');

  check(errors.length === 0, `ページのエラーなし ${errors.join(' / ')}`);
  await browser.close();
  srv.close();
})();
