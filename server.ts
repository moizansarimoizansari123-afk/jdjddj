import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  buildMasterAudio,
  cancelVideoExportJob,
  getExportState,
  getReadyMp4Path,
  startVideoExportJob,
} from './server/exportVideo.ts';
import {
  cancelCloudExportRun,
  cleanupOldCloudRuns,
  getCloudExportStatus,
  startCloudExportJob,
} from './server/githubCloudExport.ts';
import {
  PROJECT_ZIP_FILENAME,
  ensureProjectZip,
} from './server/projectZip.ts';

const execFileAsync = promisify(execFile);

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';
function sanitizeDilemmaAssetSrc(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed) && trimmed.length <= 8_000_000) {
    return trimmed;
  }
  if (
    /^\/?(assets|media)\/[a-zA-Z0-9._\-\/]+\.(png|jpe?g|webp|gif|wav|mp3|m4a|ogg)$/i.test(trimmed) &&
    !trimmed.includes('..')
  ) {
    return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  }
  return undefined;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  const bgmTargetPath = path.resolve(process.cwd(), 'public', 'assets', 'puzzle', 'bgm_purpose.mp3');
  const rubikBgmRelPath = '/assets/aistudio/__Melodic_Lofi_Chill__Music_For_Videos__-_Alone_by_Alex_Productions____67abcecf.mp3';
  const rubikBgmDiskPath = path.resolve(process.cwd(), 'public', rubikBgmRelPath.slice(1));

  app.get('/api/puzzle/bgm-status', (req, res) => {
    try {
      const isRubik = req.query.mode === 'rubik';
      if (isRubik && fs.existsSync(rubikBgmDiskPath)) {
        const stat = fs.statSync(rubikBgmDiskPath);
        if (stat.isFile() && stat.size > 10_000) {
          res.json({
            available: true,
            url: `${rubikBgmRelPath}?v=${Math.floor(stat.mtimeMs)}`,
            sizeBytes: stat.size,
          });
          return;
        }
      }
      const exists = fs.existsSync(bgmTargetPath) && fs.statSync(bgmTargetPath).size > 10_000;
      res.json({
        available: exists,
        url: exists ? `/assets/puzzle/bgm_purpose.mp3?v=${Math.floor(fs.statSync(bgmTargetPath).mtimeMs)}` : '',
        sizeBytes: exists ? fs.statSync(bgmTargetPath).size : 0,
      });
    } catch {
      res.json({ available: false, url: '', sizeBytes: 0 });
    }
  });

  app.post('/api/puzzle/upload-bgm', async (req, res) => {
    try {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = /^data:audio\/[a-zA-Z0-9.+-]+;base64,(.+)$/s.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Invalid audio file data' });
        return;
      }
      const rawBuf = Buffer.from(match[1], 'base64');
      if (rawBuf.length < 10_000 || rawBuf.length > 20_000_000) {
        res.status(400).json({ error: 'Audio file must be between 10 KB and 20 MB' });
        return;
      }
      fs.mkdirSync(path.dirname(bgmTargetPath), { recursive: true });
      const tmpIn = path.join('/tmp', `puzzle_bgm_in_${Date.now()}.audio`);
      const tmpOut = path.join('/tmp', `puzzle_bgm_out_${Date.now()}.mp3`);
      fs.writeFileSync(tmpIn, rawBuf);
      try {
        await execFileAsync('ffmpeg', [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          tmpIn,
          '-af',
          'silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=11',
          '-ar',
          '48000',
          '-ac',
          '2',
          '-b:a',
          '192k',
          tmpOut,
        ]);
        fs.copyFileSync(tmpOut, bgmTargetPath);
      } finally {
        if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
        if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
      }
      const stat = fs.statSync(bgmTargetPath);
      res.json({
        available: true,
        url: `/assets/puzzle/bgm_purpose.mp3?v=${Math.floor(stat.mtimeMs)}`,
        sizeBytes: stat.size,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process uploaded music',
      });
    }
  });

  // Serve raw MP4 videos with capped <= 4 MB 206 Partial Content chunks so browser <video>
  // seeking and streaming stay reliably under Cloud Run's 32 MB single-response proxy cap.
  app.use('/media/raw/:filename', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }

    const rawDir = path.resolve(process.cwd(), 'public', 'media', 'raw');
    const safeName = path.basename(req.params.filename);
    const filePath = path.join(rawDir, safeName);
    if (!fs.existsSync(filePath)) {
      res.status(404).send('Media file not found');
      return;
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const ext = path.extname(safeName).toLowerCase();
    const contentType = ext === '.mp4' ? 'video/mp4' : 'application/octet-stream';
    const MAX_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB max per HTTP 206 response

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(totalSize));
      res.status(200).end();
      return;
    }

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Math.max(0, Math.min(totalSize - 1, parseInt(parts[0], 10) || 0));
      const requestedEnd = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
      const cappedEnd = Math.min(
        totalSize - 1,
        start + MAX_CHUNK_BYTES - 1,
        Number.isFinite(requestedEnd) ? requestedEnd : totalSize - 1
      );
      const end = Math.max(start, cappedEnd);
      const chunkLength = end - start + 1;

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkLength));

      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', (err) => {
        console.error('[Server] Raw video stream error:', err);
        if (!res.headersSent) res.status(500).end();
        else res.destroy();
      });
      stream.pipe(res);
      return;
    }

    if (totalSize > MAX_CHUNK_BYTES) {
      const end = MAX_CHUNK_BYTES - 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes 0-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(MAX_CHUNK_BYTES));
      fs.createReadStream(filePath, { start: 0, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    res.sendFile(filePath);
  });

  app.post('/api/export/start', async (req, res) => {
    try {
      const force = Boolean(req.body?.force);
      const orientation = req.body?.orientation === 'vertical' ? 'vertical' : 'landscape';
      const safeImageUrl = sanitizeDilemmaAssetSrc(req.body?.imageUrl);
      const cols = Number.isFinite(Number(req.body?.cols))
        ? Math.max(2, Math.min(30, Math.round(Number(req.body.cols))))
        : 15;
      const rows = Number.isFinite(Number(req.body?.rows))
        ? Math.max(2, Math.min(30, Math.round(Number(req.body.rows))))
        : 20;
      const cutSeed = Number.isFinite(Number(req.body?.cutSeed))
        ? Math.floor(Number(req.body.cutSeed))
        : 104729;
      const scatterSeed = Number.isFinite(Number(req.body?.scatterSeed))
        ? Math.floor(Number(req.body.scatterSeed))
        : 583917;
      const showGridLines = req.body?.showGridLines !== false;
      const showGridNumbers = req.body?.showGridNumbers !== false;
      const lighting =
        req.body?.lighting === 'golden-hour' || req.body?.lighting === 'soft-daylight'
          ? req.body.lighting
          : 'warm-studio';
      const frameThickness = Number.isFinite(Number(req.body?.frameThickness))
        ? Math.max(16, Math.min(40, Math.round(Number(req.body.frameThickness))))
        : 24;
      const pieceGap = Number.isFinite(Number(req.body?.pieceGap))
        ? Math.max(0, Math.min(5, Number(req.body.pieceGap)))
        : 3.2;
      const solvePace =
        req.body?.solvePace === 'calm' || req.body?.solvePace === 'brisk'
          ? req.body.solvePace
          : 'natural';
      const showPointerHand = req.body?.showPointerHand !== false;
      const cameraTracking = req.body?.cameraTracking === true;
      const exportQuality = req.body?.exportQuality === '1080p' ? '1080p' : '4k';
      const musicVolume = Number.isFinite(Number(req.body?.musicVolume))
        ? Math.max(0, Math.min(1, Number(req.body.musicVolume)))
        : 0.22;
      const durationSec = Number.isFinite(Number(req.body?.durationSec))
        ? Math.max(4, Math.min(3600, Number(req.body.durationSec)))
        : 1700;

      const composition = req.body?.composition === 'rubik' ? 'rubik' : 'puzzle';
      const cubeDim = Number(req.body?.cubeDim) === 3 ? 3 : 6;
      const scrambleSeed = Number.isFinite(Number(req.body?.scrambleSeed))
        ? Math.floor(Number(req.body.scrambleSeed))
        : 583917;
      const theme = req.body?.theme === 'warm-oak' ? 'warm-oak' : 'black-marble';
      const showNotationHud = req.body?.showNotationHud === true;
      const cubeGap = Number.isFinite(Number(req.body?.cubeGap))
        ? Math.max(0, Math.min(16, Number(req.body.cubeGap)))
        : 7;
      const quantizeMode = req.body?.quantizeMode === 'dither' ? 'dither' : 'nearest';
      const darkMapping = req.body?.darkMapping === 'black' ? 'black' : 'blue';
      const contrast = Number.isFinite(Number(req.body?.contrast))
        ? Math.max(0.75, Math.min(1.65, Number(req.body.contrast)))
        : 1.14;
      const imageZoom = Number.isFinite(Number(req.body?.imageZoom))
        ? Math.max(1.0, Math.min(1.6, Number(req.body.imageZoom)))
        : 1.0;

      const rawBgmUrl = typeof req.body?.bgmUrl === 'string' ? req.body.bgmUrl.split('?')[0] : '';
      const safeBgmUrl = sanitizeDilemmaAssetSrc(rawBgmUrl);

      console.log(`[Server] POST /api/export/start (${composition})`, {
        orientation,
        theme,
        cubeDim,
        cols,
        rows,
        lighting,
        frameThickness,
        solvePace,
        exportQuality,
        musicVolume,
        bgmUrl: safeBgmUrl ?? '(default)',
        durationSec,
        hasCustomImage: Boolean(safeImageUrl?.startsWith('data:')),
        force,
      });

      const state = await startVideoExportJob({
        composition,
        imageUrl: safeImageUrl,
        imageLabel: typeof req.body?.imageLabel === 'string' ? req.body.imageLabel.slice(0, 60) : undefined,
        cols,
        rows,
        cubeDim,
        cutSeed,
        scatterSeed,
        scrambleSeed,
        theme,
        showGridLines,
        showGridNumbers,
        showNotationHud,
        lighting,
        frameThickness,
        pieceGap,
        cubeGap,
        solvePace,
        quantizeMode,
        darkMapping,
        contrast,
        imageZoom,
        showPointerHand,
        cameraTracking,
        exportQuality,
        musicVolume,
        bgmUrl: safeBgmUrl,
        durationSec,
        orientation,
        force,
      });
      res.json(state);
    } catch (err) {
      console.error('[Server] /api/export/start error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to start export',
      });
    }
  });

  app.post('/api/export/cancel', (_req, res) => {
    res.json(cancelVideoExportJob());
  });

  app.get('/api/export/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getExportState());
  });

  // Single-connection Server-Sent Events stream for live export progress
  // Prevents aggressive client polling from hitting Cloud Run / proxy HTTP 429 rate limits.
  app.get('/api/export/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    let lastPayload = '';
    let lastHeartbeat = Date.now();

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(timer);
    };

    const sendState = (force = false) => {
      if (closed || res.writableEnded) return false;
      const state = getExportState();
      const payload = JSON.stringify(state);
      if (force || payload !== lastPayload) {
        lastPayload = payload;
        lastHeartbeat = Date.now();
        res.write(`data: ${payload}\n\n`);
      } else if (Date.now() - lastHeartbeat >= 20_000) {
        lastHeartbeat = Date.now();
        res.write(': keepalive\n\n');
      }
      if (state.status !== 'rendering') {
        cleanup();
        res.end();
        return false;
      }
      return true;
    };

    const timer = setInterval(() => {
      try {
        sendState(false);
      } catch {
        cleanup();
      }
    }, 2_500);

    req.on('close', cleanup);
    res.on('close', cleanup);
    req.on('error', cleanup);

    try {
      sendState(true);
    } catch {
      cleanup();
    }
  });

  // ---- GitHub Actions Parallel Cloud Render (10 free runners on public repo) ----
  app.get('/api/cloud-export/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const force = req.query.force === '1';
      const status = await getCloudExportStatus(force);
      res.json(status);
    } catch (err) {
      res.status(502).json({
        configured: false,
        repo: '',
        branch: 'main',
        missing: [],
        message: err instanceof Error ? err.message : 'Failed to check GitHub Cloud Render status',
        runs: [],
      });
    }
  });

  app.post('/api/cloud-export/start', async (req, res) => {
    try {
      const engine =
        req.body?.engine === 'blender-long'
          ? 'blender-long'
          : req.body?.engine === 'blender-shorts'
            ? 'blender-shorts'
            : 'remotion';
      const isBlender = engine === 'blender-shorts' || engine === 'blender-long';
      const blenderMode =
        req.body?.blenderMode === 'test5s' || req.body?.blenderMode === 'full'
          ? req.body.blenderMode
          : 'still';
      const orientation =
        engine === 'blender-long'
          ? 'landscape'
          : engine === 'blender-shorts'
            ? 'vertical'
            : req.body?.orientation === 'vertical'
              ? 'vertical'
              : 'landscape';
      const safeImageUrl = sanitizeDilemmaAssetSrc(req.body?.imageUrl);
      if (!safeImageUrl) {
        res.status(400).json({ error: 'Invalid image source for cloud render' });
        return;
      }
      const cols = Number.isFinite(Number(req.body?.cols))
        ? Math.max(2, Math.min(30, Math.round(Number(req.body.cols))))
        : 10;
      const rows = Number.isFinite(Number(req.body?.rows))
        ? Math.max(2, Math.min(30, Math.round(Number(req.body.rows))))
        : 10;
      const cubeDim = Number(req.body?.cubeDim) === 3 ? 3 : 6;
      const scrambleSeed = Number.isFinite(Number(req.body?.scrambleSeed))
        ? Math.floor(Number(req.body.scrambleSeed))
        : 583917;
      const theme = req.body?.theme === 'warm-oak' ? 'warm-oak' : 'black-marble';
      const lighting =
        req.body?.lighting === 'golden-hour' || req.body?.lighting === 'soft-daylight'
          ? req.body.lighting
          : 'warm-studio';
      const frameThickness = Number.isFinite(Number(req.body?.frameThickness))
        ? Math.max(16, Math.min(40, Math.round(Number(req.body.frameThickness))))
        : 30;
      const cubeGap = Number.isFinite(Number(req.body?.cubeGap))
        ? Math.max(0, Math.min(16, Number(req.body.cubeGap)))
        : 7;
      const solvePace =
        req.body?.solvePace === 'calm' || req.body?.solvePace === 'brisk'
          ? req.body.solvePace
          : 'natural';
      const quantizeMode = req.body?.quantizeMode === 'dither' ? 'dither' : 'nearest';
      const darkMapping = req.body?.darkMapping === 'black' ? 'black' : 'blue';
      const contrast = Number.isFinite(Number(req.body?.contrast))
        ? Math.max(0.75, Math.min(1.65, Number(req.body.contrast)))
        : 1.14;
      const imageZoom = Number.isFinite(Number(req.body?.imageZoom))
        ? Math.max(1.0, Math.min(1.6, Number(req.body.imageZoom)))
        : 1.0;
      const exportQuality = req.body?.exportQuality === '4k' ? '4k' : '1080p';
      const musicVolume = Number.isFinite(Number(req.body?.musicVolume))
        ? Math.max(0, Math.min(1, Number(req.body.musicVolume)))
        : 0.22;
      const durationSec = Number.isFinite(Number(req.body?.durationSec))
        ? Math.max(4, Math.min(3600, Number(req.body.durationSec)))
        : 120;
      const rawBgmUrl = typeof req.body?.bgmUrl === 'string' ? req.body.bgmUrl.split('?')[0] : '';
      const safeBgmUrl = sanitizeDilemmaAssetSrc(rawBgmUrl);
      const parts = Number.isFinite(Number(req.body?.parts))
        ? Math.max(1, Math.min(10, Math.round(Number(req.body.parts))))
        : 10;

      const result = await startCloudExportJob({
        parts,
        bgmUrl: safeBgmUrl,
        engine,
        blenderMode: isBlender ? blenderMode : undefined,
        config: {
          imageUrl: safeImageUrl,
          imageLabel: typeof req.body?.imageLabel === 'string' ? req.body.imageLabel.slice(0, 60) : 'Custom Mosaic',
          cols,
          rows,
          cubeDim,
          scrambleSeed,
          theme,
          showGridNumbers: req.body?.showGridNumbers !== false,
          showNotationHud: req.body?.showNotationHud === true,
          lighting,
          frameThickness,
          cubeGap,
          solvePace,
          quantizeMode,
          darkMapping,
          contrast,
          imageZoom,
          cameraTracking: req.body?.cameraTracking === true,
          exportQuality,
          musicVolume,
          durationSec,
          orientation,
        },
      });
      console.log('[Server] Dispatched GitHub Cloud Render:', result);
      res.json(result);
    } catch (err) {
      console.error('[Server] /api/cloud-export/start error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to start cloud render',
      });
    }
  });

  app.post('/api/cloud-export/cancel', async (req, res) => {
    try {
      const runId = Number(req.body?.runId);
      await cancelCloudExportRun(runId);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to cancel cloud render',
      });
    }
  });

  app.post('/api/cloud-export/cleanup', async (_req, res) => {
    try {
      const result = await cleanupOldCloudRuns({ deleteReleases: true });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to clear old cloud renders',
      });
    }
  });

  app.get('/api/export/chunk', (req, res) => {
    const targetPath = getReadyMp4Path();
    if (!targetPath) {
      res.status(404).json({ error: 'Exported video is not ready yet' });
      return;
    }

    const stat = fs.statSync(targetPath);
    if (stat.size < 10000) {
      res.status(400).json({ error: 'Exported MP4 file is incomplete' });
      return;
    }

    const rawStart = Number(req.query.start ?? 0);
    const DEFAULT_CHUNK = 4 * 1024 * 1024;
    const rawEnd = Number(req.query.end ?? Math.min(stat.size - 1, rawStart + DEFAULT_CHUNK - 1));
    const start = Math.max(0, Math.min(stat.size - 1, Math.floor(Number.isFinite(rawStart) ? rawStart : 0)));
    const maxChunkEnd = start + DEFAULT_CHUNK - 1;
    const end = Math.max(start, Math.min(stat.size - 1, maxChunkEnd, Math.floor(Number.isFinite(rawEnd) ? rawEnd : start)));
    const chunkLength = end - start + 1;

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(chunkLength));
    res.setHeader('X-Total-Size', String(stat.size));
    res.setHeader('Access-Control-Expose-Headers', 'X-Total-Size, Content-Length');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const stream = fs.createReadStream(targetPath, { start, end });
    req.on('close', () => {
      if (!res.writableEnded) stream.destroy();
    });
    stream.on('error', (err) => {
      console.error('[Server] Chunk read error:', err);
      if (!res.headersSent) res.status(500).json({ error: 'Failed to read video chunk' });
      else res.destroy();
    });
    stream.pipe(res);
  });

  app.get('/api/export/download', (req, res) => {
    const targetPath = getReadyMp4Path();
    if (!targetPath) {
      res.status(404).json({ error: 'Exported video is not ready yet' });
      return;
    }
    const stat = fs.statSync(targetPath);
    if (stat.size < 10000) {
      res.status(400).json({ error: 'Exported MP4 file is incomplete' });
      return;
    }

    const range = req.headers.range;
    const downloadName =
      getExportState().orientation === 'vertical'
        ? 'Puzzle_Frame_Shorts_9x16.mp4'
        : 'Puzzle_Frame_Landscape_16x9.mp4';
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('Cache-Control', 'no-store');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Math.max(0, parseInt(parts[0], 10) || 0);
      const requestedEnd = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const end = Math.min(stat.size - 1, Number.isFinite(requestedEnd) ? requestedEnd : stat.size - 1);
      const chunksize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(chunksize));
      fs.createReadStream(targetPath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(stat.size));
    res.sendFile(targetPath);
  });

  app.get('/api/export/audio', async (req, res) => {
    try {
      const muteAudio = req.query.muteAudio === 'true';
      const rawVol = Number(req.query.volume);
      const volume = Number.isFinite(rawVol) ? Math.min(1, Math.max(0, rawVol)) : 1;

      const outDir = '/tmp/studio_export';
      fs.mkdirSync(outDir, { recursive: true });
      const mp3Path = path.join(outDir, 'Raw_Timeline_Audio.mp3');

      await buildMasterAudio(mp3Path, { muteAudio, volume });
      res.download(mp3Path, 'Raw_Timeline_Audio.mp3');
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to extract audio',
      });
    }
  });

  app.get('/api/project/zip-info', async (req, res) => {
    try {
      const force = req.query.force === 'true';
      const zipPath = await ensureProjectZip(force);
      const stat = fs.statSync(zipPath);
      res.json({
        ready: true,
        fileName: PROJECT_ZIP_FILENAME,
        fileSizeBytes: stat.size,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build project ZIP',
      });
    }
  });

  app.get('/api/project/zip-chunk', async (req, res) => {
    try {
      const zipPath = await ensureProjectZip(false);
      const stat = fs.statSync(zipPath);
      const rawStart = Number(req.query.start ?? 0);
      const DEFAULT_CHUNK = 4 * 1024 * 1024;
      const rawEnd = Number(req.query.end ?? Math.min(stat.size - 1, rawStart + DEFAULT_CHUNK - 1));
      const start = Math.max(0, Math.min(stat.size - 1, Math.floor(Number.isFinite(rawStart) ? rawStart : 0)));
      const maxChunkEnd = start + DEFAULT_CHUNK - 1;
      const end = Math.max(start, Math.min(stat.size - 1, maxChunkEnd, Math.floor(Number.isFinite(rawEnd) ? rawEnd : start)));
      const chunkLength = end - start + 1;

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(chunkLength));
      res.setHeader('X-Total-Size', String(stat.size));
      res.setHeader('Access-Control-Expose-Headers', 'X-Total-Size, Content-Length');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const stream = fs.createReadStream(zipPath, { start, end });
      req.on('close', () => {
        if (!res.writableEnded) stream.destroy();
      });
      stream.on('error', (err) => {
        console.error('[Server] ZIP chunk read error:', err);
        if (!res.headersSent) res.status(500).json({ error: 'Failed to read ZIP chunk' });
        else res.destroy();
      });
      stream.pipe(res);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to stream project ZIP chunk',
      });
    }
  });

  app.get('/api/project/zip', async (_req, res) => {
    try {
      const zipPath = await ensureProjectZip(false);
      res.download(zipPath, PROJECT_ZIP_FILENAME);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to download project ZIP',
      });
    }
  });

  const publicDir = path.resolve(process.cwd(), 'public');
  const FALLBACK_AVATARS: Record<string, { label: string; bg: string; fg: string }> = {
    'image_533b4e91.png': { label: 'G', bg: '#059669', fg: '#ffffff' },
    'image_258dccb7.png': { label: 'C', bg: '#d97706', fg: '#ffffff' },
    'image_95978e84.png': { label: 'Ge', bg: '#7c3aed', fg: '#ffffff' },
    'image_96b8f7af.png': { label: 'D', bg: '#2563eb', fg: '#ffffff' },
    'image_04efdb1a.png': { label: 'X', bg: '#111827', fg: '#ffffff' },
    'image_2abcb77b.png': { label: 'M', bg: '#a21caf', fg: '#ffffff' },
    'image_f5c8b7e1.png': { label: 'Co', bg: '#0284c7', fg: '#ffffff' },
    'image_5963da06.png': { label: 'P', bg: '#0f766e', fg: '#ffffff' },
    'image_168a9975.png': { label: 'AI', bg: '#00a884', fg: '#ffffff' },
    'image_c747cd0f.png': { label: 'AI+', bg: '#008c18', fg: '#ffffff' },
  };

  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir));
  }

  app.get('/assets/aistudio/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const fullPath = path.join(publicDir, 'assets', 'aistudio', safeName);
    if (fs.existsSync(fullPath)) {
      res.sendFile(fullPath);
      return;
    }
    const avatar = FALLBACK_AVATARS[safeName] ?? { label: 'AI', bg: '#3f3f46', fg: '#ffffff' };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="24" fill="${avatar.bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="${avatar.fg}" font-family="system-ui,sans-serif" font-size="${avatar.label.length > 2 ? 36 : 48}" font-weight="800">${avatar.label}</text></svg>`;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(svg);
  });

  app.use(['/assets', '/media'], (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const relPath = path.normalize(req.path).replace(/^(\.\.(\/|\\|$))+/, '');
    const inPublic = path.join(publicDir, req.baseUrl, relPath);
    const inDist = path.join(process.cwd(), 'dist', req.baseUrl, relPath);
    const existsInPublic = inPublic.startsWith(publicDir) && fs.existsSync(inPublic);
    const existsInDist = isProduction && inDist.startsWith(path.resolve(process.cwd(), 'dist')) && fs.existsSync(inDist);
    if (!existsInPublic && !existsInDist) {
      res.status(404).end();
      return;
    }
    next();
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Video Studio Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
