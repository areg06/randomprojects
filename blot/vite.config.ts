import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { blotRoomsPlugin } from './play/blot-server.mjs';

export default defineConfig({
  base: './',
  plugins: [react(), blotRoomsPlugin()],
  test: { environment: 'node', include: ['src/**/*.test.ts'] }
});
