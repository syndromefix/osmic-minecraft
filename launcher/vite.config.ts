import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri ожидает фиксированный порт dev-сервера (см. src-tauri/tauri.conf.json → build.devUrl)
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // Не следим за папкой Rust: во время сборки cargo блокирует файлы в target/ (EBUSY на Windows)
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_'],
  build: { target: 'es2021', sourcemap: false, chunkSizeWarningLimit: 900 },
});
