import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Relative paths, so it works under github.io/<repo>/ too.
export default defineConfig({ base: './', plugins: [vue()] })
