import 'dotenv/config';
import compression from 'compression';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { db, initSchema } from './src/server/db.ts';
import { seedDatabaseIfEmpty } from './src/server/seed.ts';
import { publicRouter } from './src/server/routes-public.ts';
import { cmsRouter } from './src/server/routes-cms.ts';
import { seoRouter } from './src/server/routes-seo.ts';
import { purgeExpiredAuditLogs } from './src/server/auth.ts';
import {
  ensureUploadDir,
  getUploadedFileFromDb,
  resolveSafeUploadFilePath,
  syncDiskUploadsToDb,
} from './src/server/uploads.ts';

async function startServer() {
  initSchema();
  seedDatabaseIfEmpty();
  purgeExpiredAuditLogs();
  setInterval(() => {
    purgeExpiredAuditLogs();
  }, 60 * 60 * 1000).unref();
  ensureUploadDir();
  syncDiskUploadsToDb();

  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(compression({ threshold: 512 }));
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Serve uploaded media files from persistent disk cache with SQLite BLOB fallback
  app.get('/uploads/:filename', (req, res) => {
    const rawName = String(req.params.filename || '');
    const resolvedPath = resolveSafeUploadFilePath(rawName);
    if (!resolvedPath) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }

    const sendFromDb = () => {
      const dbFile = getUploadedFileFromDb(path.basename(resolvedPath));
      if (!dbFile) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).json({ error: 'Image not found' });
        return;
      }

      try {
        ensureUploadDir();
        fs.writeFileSync(resolvedPath, Buffer.from(dbFile.data));
      } catch {
        // Best-effort disk cache hydration
      }

      const buf = Buffer.from(dbFile.data);
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Vary', 'Origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', dbFile.mime_type || 'application/octet-stream');
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('ETag', `"uf-${dbFile.filename}"`);
      res.send(buf);
    };

    try {
      if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
        res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Vary', 'Origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.sendFile(resolvedPath, (err) => {
          if (err && !res.headersSent) {
            sendFromDb();
          }
        });
        return;
      }
    } catch {
      // Fall back to SQLite storage below
    }

    sendFromDb();
  });

  app.use('/uploads', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ error: 'Image not found' });
  });

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timezone: 'Asia/Dhaka',
      persistentVolume: fs.existsSync('/data') || Boolean((process.env.DATABASE_PATH || '').trim()),
    });
  });

  // Dynamic PWA Web App Manifest (driven by Super Admin settings)
  const serveManifest = (_req: express.Request, res: express.Response) => {
    const rows = db
      .prepare("SELECT key, value FROM settings WHERE key IN ('site_title', 'site_description', 'app_icon_url', 'site_logo')")
      .all() as { key: string; value: string }[];
    const map: Record<string, string> = {};
    for (const r of rows) map[r.key] = r.value;
    const siteTitle = map.site_title?.trim() || 'দৈনিক ফুলবাড়ীয়া সংবাদ';
    const siteDesc =
      map.site_description?.trim() ||
      'ফুলবাড়ীয়া, ময়মনসিংহ ও বাংলাদেশের সর্বশেষ নির্ভরযোগ্য বাংলা ডিজিটাল সংবাদপত্র।';
    const customIcon = map.app_icon_url?.trim() || map.site_logo?.trim() || '';
    const icons: { src: string; sizes: string; type?: string; purpose?: string }[] = [];
    if (customIcon) {
      icons.push({ src: customIcon, sizes: '192x192', purpose: 'any' });
      icons.push({ src: customIcon, sizes: '512x512', purpose: 'any' });
    }
    icons.push(
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    );
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.json({
      name: siteTitle,
      short_name: siteTitle.slice(0, 24),
      description: siteDesc,
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#F7F5F0',
      theme_color: '#B91C1C',
      lang: 'bn',
      icons,
    });
  };
  app.get('/manifest.webmanifest', serveManifest);
  app.get('/manifest.json', serveManifest);

  // Prevent browsers, CDNs, or reverse proxies from caching authenticated API state
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Vary', 'Cookie, Authorization');
    next();
  });

  // API & SEO Routes
  app.use('/api', publicRouter);
  app.use('/api', cmsRouter);
  app.use('/', seoRouter);

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = 'true';
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: disableHmr
        ? [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('/vite/dist/client/client.mjs')) {
                  return code.replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    'transport.send = async () => {}; transport.invoke = async () => ({});'
                  );
                }
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const assetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      app.use('/assets', express.static(assetsDir, { maxAge: '30d', immutable: true }));
    }
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(`${path.sep}index.html`)) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`দৈনিক ফুলবাড়ীয়া সংবাদ সার্ভার চালু হয়েছে: http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
