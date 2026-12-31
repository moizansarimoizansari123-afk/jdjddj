import fs from 'fs';
import { openBrowser, renderMedia, selectComposition } from '@remotion/renderer';

function emit(payload: Record<string, unknown>): void {
  process.stdout.write(`__EXPORT_MSG__${JSON.stringify(payload)}\n`);
}

interface ChunkJobConfig {
  mode: 'probe' | 'render';
  serveUrl: string;
  compId: string;
  inputProps: Record<string, unknown>;
  browserExecutable: string | null;
  startFrame?: number;
  endFrame?: number;
  scale?: number;
  outputLocation?: string;
  crf?: number;
  delayRenderTimeoutMs?: number;
}

async function main(): Promise<void> {
  const cfgPath = process.argv[2];
  if (!cfgPath || !fs.existsSync(cfgPath)) {
    throw new Error(`Missing chunk config file: ${cfgPath}`);
  }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as ChunkJobConfig;

  let browser: Awaited<ReturnType<typeof openBrowser>> | null = null;
  try {
    // Verified on Chrome 155 Linux: gl='swangle', enableMultiProcessOnLinux=true, NO --max-old-space-size cap!
    browser = await openBrowser('chrome', {
      browserExecutable: cfg.browserExecutable ?? null,
      chromiumOptions: {
        gl: 'swangle',
        disableWebSecurity: true,
        headless: true,
        enableMultiProcessOnLinux: true,
        flags: {
          'disable-dev-shm-usage': true,
          'no-sandbox': true,
          'disable-gpu-sandbox': true,
        },
      },
      logLevel: 'error',
    });

    const delayTimeout = cfg.delayRenderTimeoutMs ?? 60_000;
    const composition = await selectComposition({
      serveUrl: cfg.serveUrl,
      id: cfg.compId,
      inputProps: cfg.inputProps,
      puppeteerInstance: browser,
      timeoutInMilliseconds: delayTimeout,
      onBrowserLog: (log) => {
        if (log.type === 'error' || log.type === 'warning') {
          emit({ type: 'browserLog', level: log.type, text: log.text });
        }
      },
    });

    emit({
      type: 'meta',
      width: composition.width,
      height: composition.height,
      fps: composition.fps,
      durationInFrames: composition.durationInFrames,
    });

    if (cfg.mode === 'probe') {
      emit({ type: 'done' });
      return;
    }

    const outputLocation = cfg.outputLocation!;
    const startFrame = cfg.startFrame ?? 0;
    const endFrame = cfg.endFrame ?? startFrame;
    const scale = cfg.scale ?? 1.5;
    const crf = cfg.crf ?? 18;

    await renderMedia({
      composition,
      serveUrl: cfg.serveUrl,
      codec: 'h264',
      audioCodec: 'aac',
      audioBitrate: '192k',
      x264Preset: 'veryfast',
      hardwareAcceleration: 'disable',
      disallowParallelEncoding: true,
      disableSharedMemoryCapture: true,
      enforceAudioTrack: true,
      forSeamlessAacConcatenation: true,
      outputLocation,
      inputProps: cfg.inputProps,
      frameRange: [startFrame, endFrame],
      scale,
      muted: false,
      concurrency: 1,
      crf,
      pixelFormat: 'yuv420p',
      imageFormat: 'jpeg',
      jpegQuality: 92,
      overwrite: true,
      browserExecutable: cfg.browserExecutable ?? undefined,
      puppeteerInstance: browser,
      mediaCacheSizeInBytes: 32 * 1024 * 1024,
      offthreadVideoCacheSizeInBytes: 32 * 1024 * 1024,
      timeoutInMilliseconds: delayTimeout,
      onBrowserLog: (log) => {
        if (log.type === 'error' || log.type === 'warning') {
          emit({ type: 'browserLog', level: log.type, text: log.text });
        }
      },
      onProgress: ({ renderedFrames, encodedFrames, progress }) => {
        emit({
          type: 'progress',
          renderedFrames: typeof renderedFrames === 'number' ? renderedFrames : 0,
          encodedFrames: typeof encodedFrames === 'number' ? encodedFrames : 0,
          progress,
        });
      },
    });

    const sizeBytes = fs.existsSync(outputLocation) ? fs.statSync(outputLocation).size : 0;
    emit({ type: 'done', outputPath: outputLocation, sizeBytes });
  } finally {
    if (browser) {
      try {
        await browser.close({ silent: true });
      } catch {
        // force exit below
      }
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    emit({ type: 'error', message });
    process.exit(1);
  });
