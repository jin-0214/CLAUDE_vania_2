import { defineConfig } from 'vite';

export default defineConfig({
  // 相対パスで出力し、どこに置いても（公開ページでも）動くようにする
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
});
