import { defineConfig, type Plugin } from 'vitest/config'
import react from '@vitejs/plugin-react'

function realtimeSlashRedirect(): Plugin {
  const redirect = (req: { url?: string }, res: { statusCode: number; setHeader: (k: string, v: string) => void; end: () => void }, next: () => void) => {
    const url = req.url ?? ''
    if (url === '/realtime' || url.startsWith('/realtime?')) {
      res.statusCode = 302
      res.setHeader('Location', url.replace('/realtime', '/realtime/'))
      res.end()
      return
    }
    if (url === '/hunt' || url.startsWith('/hunt?')) {
      res.statusCode = 302
      res.setHeader('Location', url.replace('/hunt', '/hunt/'))
      res.end()
      return
    }
    next()
  }
  return {
    name: 'realtime-slash-redirect',
    configureServer(server) {
      server.middlewares.use(redirect as never)
    },
    configurePreviewServer(server) {
      server.middlewares.use(redirect as never)
    },
  }
}

export default defineConfig({
  base: './',
  appType: 'mpa',
  plugins: [react(), realtimeSlashRedirect()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        realtime: 'realtime/index.html',
        hunt: 'hunt/index.html',
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
  },
})
