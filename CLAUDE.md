# CLAUDE_vania_2

ブラウザで動く探索アクション（メトロイドヴァニア）。仕様は `docs/GDD.md` を正とする。
仕様にないことを決める必要があるときは、勝手に決めずに GDD の「未決事項」に書いて確認する。

## 技術構成
- TypeScript + Phaser 4 + Vite。テストは Vitest（ロジック）と Playwright（画面）。
- 内部解像度 640x360 をカメラ 2 倍で表示（見た目は 320x180、1 タイル 16px）。

## コマンド
- `npm run dev` 開発サーバ
- `npm test` ロジックのユニットテスト
- `npm run build` 型チェック + ビルド（dist/）
- `NODE_PATH=$(npm root -g) npm run e2e` dist をヘッドレスブラウザで操作して確認。スクリーンショットは `tests/e2e/out/`

変更したら `npm test` と `npm run build`、画面に関わる変更なら e2e も実行し、スクリーンショットを見て確認する。

## 構成とルール
- `src/core/` … ゲームのルール（移動・当たり判定・部屋の読み込み）。**Phaser に依存させない**。ここはユニットテストを書く。
- `src/game/` … Phaser での描画、入力、調整パネル。
- `data/*.json` … 調整する数値はコードに直書きせず、ここに置く。単位はタイルと秒。
- `rooms/*.txt` … 部屋は ASCII で書く。`;` はコメント、`#` 壁、`.` 空間、`P` 開始位置。記号を増やしたら `src/core/room.ts` と GDD の凡例も更新する。
- コメントと UI の文言は日本語。
