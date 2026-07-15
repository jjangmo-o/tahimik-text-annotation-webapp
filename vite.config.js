import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const projectRoot = dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
// Pin `root` and `envDir` to this file's directory so .env.local is loaded no
// matter which working directory the dev/build command is launched from.
export default defineConfig({
  root: projectRoot,
  envDir: projectRoot,
  plugins: [react()],
})
