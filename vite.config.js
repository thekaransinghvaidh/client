import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import viteCompression from 'vite-plugin-compression'
import { fetchSSGData, renderRouteToHtml } from './scripts/ssgRenderer.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const DIST_DIR = path.join(__dirname, 'dist')

let cachedSSGData = null
let cachedAt = 0
let loadingPromise = null
let lastBrowserPath = '/'

const getSSGDataLazy = async (forceRefresh = false) => {
  const now = Date.now()
  if (!forceRefresh && cachedSSGData && (now - cachedAt < 15000)) {
    return cachedSSGData
  }
  if (!loadingPromise || forceRefresh) {
    loadingPromise = fetchSSGData().then((data) => {
      cachedSSGData = data
      cachedAt = Date.now()
      loadingPromise = null
      return data
    }).catch(() => {
      loadingPromise = null
      return cachedSSGData || { products: [], blogs: [] }
    })
  }
  return loadingPromise
}

const ssgDevHtmlPlugin = () => ({
  name: 'vite-plugin-ssg-html-source',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const url = (req.originalUrl || req.url || '/').split('?')[0]
      if (
        !url.startsWith('/@') &&
        !url.startsWith('/src/') &&
        !url.startsWith('/node_modules/') &&
        !url.startsWith('/assets/') &&
        !url.includes('.')
      ) {
        lastBrowserPath = url
      }
      next()
    })
  },
  transformIndexHtml: {
    order: 'pre',
    async handler(html, ctx) {
      try {
        let reqUrl = (ctx?.originalUrl || ctx?.path || '/').split('?')[0]
        if (reqUrl === '/index.html' || reqUrl === '') {
          reqUrl = lastBrowserPath || '/'
        }
        if (reqUrl.startsWith('/admin') || reqUrl.startsWith('/seo')) {
          return html
        }

        let data = await getSSGDataLazy()

        // If requesting a blog detail page and that slug isn't in cached blogs yet, fetch fresh data immediately
        if (
          reqUrl.startsWith('/blog/') ||
          reqUrl.startsWith('/blogs/') ||
          reqUrl.startsWith('/ayurvedic-blog/')
        ) {
          const slug = reqUrl.replace(/^\/(ayurvedic-)?blogs?\//, '').replace(/\/+$/, '')
          const hasBlog = Array.isArray(data?.blogs) && data.blogs.some((b) => b.slug === slug || String(b._id) === slug)
          if (!hasBlog) {
            data = await getSSGDataLazy(true)
          }
        } else if (reqUrl === '/blogs') {
          data = await getSSGDataLazy(true)
        }

        let rendered = renderRouteToHtml(html, reqUrl, data)

        // If dist/<route>/index.html exists from SSG build (and is not a newly added blog missing from dist), use its pretty-printed React DOM body
        const cleanRoute = reqUrl.replace(/^\/+|\/+$/g, '')
        const distFile = cleanRoute === ''
          ? path.join(DIST_DIR, 'index.html')
          : path.join(DIST_DIR, cleanRoute, 'index.html')

        if (fs.existsSync(distFile)) {
          const distHtml = fs.readFileSync(distFile, 'utf8')
          const bodyMatch = distHtml.match(/<div id="root"><!-- SSG_BODY -->([\s\S]*?)<!-- \/SSG_BODY --><\/div>/)
          if (bodyMatch && bodyMatch[1]) {
            rendered = rendered.replace(
              /<div id="root">[\s\S]*?<!-- \/SSG_BODY --><\/div>/,
              `<div id="root"><!-- SSG_BODY -->${bodyMatch[1]}<!-- /SSG_BODY --></div>`
            )
          }
        }
        return rendered
      } catch {
        return html
      }
    }
  }
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    ssgDevHtmlPlugin(),
    react(),
    viteCompression({ algorithm: 'brotliCompress', ext: '.br' }),
    viteCompression({ algorithm: 'gzip', ext: '.gz' })
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    emptyOutDir: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('framer-motion')) return 'vendor-animation';
            if (id.includes('lucide-react') || id.includes('react-icons')) return 'vendor-icons';
          }
        }
      }
    }
  }
})
