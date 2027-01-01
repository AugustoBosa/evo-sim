import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // o site fica numa subpasta do GitHub Pages
  optimizeDeps: { entries: ['index.html'] }, // sem isso o Vite varre todo .html da pasta
});
