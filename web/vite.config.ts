import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function getBasePath(command: 'build' | 'serve'): string {
  const isGithubActionsBuild = process.env.GITHUB_ACTIONS === 'true' && command === 'build'

  if (!isGithubActionsBuild) {
    return '/'
  }

  const repository = process.env.GITHUB_REPOSITORY
  const repoName = repository?.split('/')[1]

  if (!repoName) {
    return '/'
  }

  return `/${repoName}/`
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base: getBasePath(command),
  plugins: [react()],
  server: {
    proxy: {
      '/chat': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
}))
