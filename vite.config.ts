import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Navigation uses hashes. Missing JSON snapshots must return a real 404.
  appType: 'mpa',
  // Both dependencies are imported only inside the graph worker. Discover them
  // before Vite serves that worker so the first graph can load ELK directly.
  optimizeDeps: { include: ['d3-force', 'elkjs/lib/elk.bundled.js'] },
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1800 },
});
