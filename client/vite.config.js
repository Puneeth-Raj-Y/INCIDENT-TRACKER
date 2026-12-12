import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite + React. Dev server defaults to http://localhost:5173.
export default defineConfig({
  plugins: [react()],
});
