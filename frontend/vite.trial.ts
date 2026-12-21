import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
const here = (file:string) => fileURLToPath(new URL(file, import.meta.url))
export default defineConfig({
  root: here('trial'), base: './', publicDir: false, plugins: [vue()],
  resolve: { alias: [
    {find:/^\.\.\/api$/, replacement:here('trial/store.ts')},
    {find:'../components/CalendarExport.vue',replacement:here('trial/Export.vue')}
  ]},
  build: {
    outDir: here('../dist/web'), emptyOutDir: true, target:'es2022', modulePreload:false,
    rollupOptions: {output:{entryFileNames:'trial.js',assetFileNames:'trial.[ext]'}}
  }
})
