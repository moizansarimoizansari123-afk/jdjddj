import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderMedia, selectComposition } from '@remotion/renderer';
import { buildRemotionCss } from './buildRemotionCss.ts';
import { RUBIK_ASSETS, type RubikMosaicConfig } from '../data/rubikMosaicTypes.ts';

const execFileAsync = promisify(execFile);

const FPS = 30;
const SUB_CHUNK_FRAMES = 120;
const RUBIK_COMPOSITION_ID = 'RubikMosaicShow';
const RUBIK_BGM_DEFAULT = '/assets/aistudio/__Melodic_Lofi_Chill__Music_For_Videos__-_Alone_by_Alex_Productions____67abcecf.mp3';
const FALLBACK_BGM_DEFAULT = '/assets/puzzle/bgm_purpose.mp3';
const DELAY_RENDER_TIMEOUT_MS = 90_000;

interface CloudJobConfig {
  jobId: string;
  title?: string;
  createdAt?: string;
  bgmUrl?: string;
  imageRepoPath?: string;
  config: RubikMosaicConfig;
}

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        out[key] = next;
        i++;
      } else {
        out[key] = 'true';
      }
    }
  }
  return out;
}

function safeResolveUnder(baseDir: string, relPath: string): string | null {
  const clean = relPath.split('?')[0].replace(/^\/+/, '');
  if (!clean || clean.includes('..') || /^(https?:|data:|blob:)/i.test(clean)) return null;
  const resolved = path.resolve(baseDir, clean);
  if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) return null;
  return resolved;
}

function resolveBgmRelPath(requested?: string): string {
  const publicRoot = path.resolve(process.cwd(), 'public');
  const candidates = [
    requested?.split('?')[0],
    RUBIK_BGM_DEFAULT,
    FALLBACK_BGM_DEFAULT,
  ].filter((x): x is string => Boolean(x));

  for (const c of candidates) {
    const norm = c.startsWith('/') ? c : `/${c}`;
    const full = safeResolveUnder(publicRoot, norm);
    if (full && fs.existsSync(full) && fs.statSync(full).size > 10_000) {
      return norm;
    }
  }
  return '';
}

function loadJobConfig(configPath: string): CloudJobConfig {
  const abs = path.resolve(process.cwd(), configPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Cloud job config not found: ${configPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(abs, 'utf8')) as CloudJobConfig;
  if (!parsed?.config || !parsed?.jobId) {
    throw new Error('Invalid cloud job config JSON');
  }
  return parsed;
}

function prepareLeanPublicDir(job: CloudJobConfig, bgmRel: string): { dir: string; imageUrl: string } {
  const dir = path.join(os.tmpdir(), 'remotion_cloud_public');
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  const publicSrc = path.resolve(process.cwd(), 'public');
  const copyPublicRel = (relRaw: string) => {
    const full = safeResolveUnder(publicSrc, relRaw);
    if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) return;
    const clean = relRaw.split('?')[0].replace(/^\/+/, '');
    const dst = path.join(dir, clean);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(full, dst);
  };

  copyPublicRel(RUBIK_ASSETS.marbleBg);
  copyPublicRel(RUBIK_ASSETS.woodBgLandscape);
  copyPublicRel(RUBIK_ASSETS.woodBgVertical);
  copyPublicRel(RUBIK_ASSETS.oakRailH);
  copyPublicRel(RUBIK_ASSETS.oakRailV);
  copyPublicRel(RUBIK_ASSETS.kraftBoard);
  copyPublicRel(RUBIK_ASSETS.sfxClick);
  copyPublicRel(RUBIK_ASSETS.sfxWhoosh);
  copyPublicRel(RUBIK_ASSETS.sfxPop);
  copyPublicRel(RUBIK_ASSETS.sfxLock);

  if (bgmRel) {
    copyPublicRel(bgmRel);
  }

  let effectiveImageUrl = job.config.imageUrl;
  if (job.imageRepoPath) {
    const repoImg = safeResolveUnder(process.cwd(), job.imageRepoPath);
    if (!repoImg || !fs.existsSync(repoImg)) {
      throw new Error(`Uploaded job image missing in repo: ${job.imageRepoPath}`);
    }
    const ext = path.extname(repoImg) || '.jpg';
    const dstRel = `assets/cloud_job_image${ext}`;
    const dst = path.join(dir, dstRel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(repoImg, dst);
    effectiveImageUrl = `/${dstRel}`;
  } else {
    copyPublicRel(effectiveImageUrl);
  }

  return { dir, imageUrl: effectiveImageUrl };
}

function getDurationMeta(job: CloudJobConfig): {
  totalFrames: number;
  durationSec: number;
  width: number;
  height: number;
  scale: number;
} {
  const durationSec = Math.max(4, Math.min(3600, Number(job.config.durationSec) || 120));
  const totalFrames = Math.max(FPS * 3, Math.round(durationSec * FPS));
  const isVertical = job.config.orientation === 'vertical';
  const is4K = job.config.exportQuality === '4k';
  const baseW = isVertical ? 720 : 1280;
  const baseH = isVertical ? 1280 : 720;
  const scale = is4K ? 3 : 1.5;
  return {
    totalFrames,
    durationSec: totalFrames / FPS,
    width: Math.round(baseW * scale),
    height: Math.round(baseH * scale),
    scale,
  };
}

function getShardFrameRange(totalFrames: number, index: number, totalParts: number): [number, number] | null {
  const safeParts = Math.max(1, Math.min(totalParts, totalFrames));
  if (index < 0 || index >= safeParts) return null;
  const base = Math.floor(totalFrames / safeParts);
  const rem = totalFrames % safeParts;
  const start = index * base + Math.min(index, rem);
  const size = base + (index < rem ? 1 : 0);
  const end = start + size - 1;
  return [start, end];
}

async function bundleComposition(publicDir: string): Promise<string> {
  await buildRemotionCss();
  const outDir = path.join(os.tmpdir(), 'remotion_cloud_bundle');
  if (fs.existsSync(outDir)) fs.rmSync(outDir, { recursive: true, force: true });
  const serveUrl = await bundle({
    entryPoint: path.resolve(process.cwd(), 'remotion', 'index.ts'),
    publicDir,
    outDir,
    webpackOverride: (webpackConfig) => ({
      ...webpackConfig,
      devtool: false,
      optimization: {
        ...(webpackConfig.optimization ?? {}),
        minimize: false,
      },
    }),
  });
  return serveUrl;
}

async function runSubChunk(opts: {
  serveUrl: string;
  inputProps: Record<string, unknown>;
  startFrame: number;
  endFrame: number;
  shardStart: number;
  shardTotal: number;
  shardCompletedBefore: number;
  shardStartedAtMs: number;
  partIndex: number;
  totalParts: number;
  scale: number;
  crf: number;
  outputLocation: string;
}): Promise<void> {
  const browser = await openBrowser('chrome', {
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

  const subFrames = opts.endFrame - opts.startFrame + 1;
  let lastProgressAt = Date.now();
  let lastLoggedAt = 0;

  try {
    const composition = await selectComposition({
      serveUrl: opts.serveUrl,
      id: RUBIK_COMPOSITION_ID,
      inputProps: opts.inputProps,
      puppeteerInstance: browser,
      timeoutInMilliseconds: DELAY_RENDER_TIMEOUT_MS,
    });

    await renderMedia({
      composition,
      serveUrl: opts.serveUrl,
      codec: 'h264',
      audioCodec: 'aac',
      audioBitrate: '192k',
      x264Preset: 'veryfast',
      hardwareAcceleration: 'disable',
      disallowParallelEncoding: true,
      disableSharedMemoryCapture: true,
      enforceAudioTrack: true,
      forSeamlessAacConcatenation: true,
      outputLocation: opts.outputLocation,
      inputProps: opts.inputProps,
      frameRange: [opts.startFrame, opts.endFrame],
      scale: opts.scale,
      muted: false,
      concurrency: 2,
      crf: opts.crf,
      pixelFormat: 'yuv420p',
      imageFormat: 'jpeg',
      jpegQuality: 92,
      overwrite: true,
      puppeteerInstance: browser,
      mediaCacheSizeInBytes: 64 * 1024 * 1024,
      offthreadVideoCacheSizeInBytes: 64 * 1024 * 1024,
      timeoutInMilliseconds: DELAY_RENDER_TIMEOUT_MS,
      onProgress: ({ renderedFrames, encodedFrames }) => {
        const now = Date.now();
        lastProgressAt = now;
        const doneInSub = Math.min(subFrames, typeof renderedFrames === 'number' ? renderedFrames : 0);
        const shardDone = Math.min(opts.shardTotal, opts.shardCompletedBefore + doneInSub);
        const elapsedSec = Math.max(0.5, (now - opts.shardStartedAtMs) / 1000);
        const fps = Number((shardDone / elapsedSec).toFixed(2));
        const rem = Math.max(0, opts.shardTotal - shardDone);
        const etaSec = fps > 0.01 ? Math.round(rem / fps) : 0;

        if (now - lastLoggedAt >= 12_000 || encodedFrames === subFrames || doneInSub === subFrames) {
          lastLoggedAt = now;
          console.log(
            `__CLOUD_PROGRESS__${JSON.stringify({
              part: opts.partIndex,
              totalParts: opts.totalParts,
              framesDone: shardDone,
              framesTotal: opts.shardTotal,
              fps,
              etaSec,
            })}`
          );
          console.log(
            `[CloudRender] Shard ${opts.partIndex + 1}/${opts.totalParts} | Frames ${shardDone}/${opts.shardTotal} (${rem} left) | ${fps.toFixed(2)} fps | ETA ${etaSec}s`
          );
        }
      },
    });
  } finally {
    void lastProgressAt;
    await browser.close({ silent: true }).catch(() => {});
  }
}

async function concatMp4List(files: string[], outputPath: string): Promise<void> {
  const listPath = `${outputPath}.concat.txt`;
  fs.writeFileSync(
    listPath,
    files.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`).join('\n'),
    'utf8'
  );
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-fflags',
      '+genpts',
      '-avoid_negative_ts',
      'make_zero',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-c',
      'copy',
      outputPath,
    ]);
  } finally {
    if (fs.existsSync(listPath)) fs.unlinkSync(listPath);
  }
}

async function probeMp4(filePath: string): Promise<string> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'stream=codec_type,codec_name,width,height,sample_rate,duration',
    '-of',
    'csv=p=0',
    filePath,
  ]);
  return stdout.trim();
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const mode = args.mode || 'meta';
  const configPath = args.config;
  if (!configPath) throw new Error('Missing --config <path>');

  const job = loadJobConfig(configPath);
  const meta = getDurationMeta(job);

  if (mode === 'meta') {
    const requestedParts = Math.max(1, Math.min(20, Number(args['total-parts']) || 10));
    const effectiveParts = Math.max(1, Math.min(requestedParts, Math.ceil(meta.totalFrames / 60)));
    const matrix = Array.from({ length: effectiveParts }, (_, i) => i);
    console.log(
      JSON.stringify({
        jobId: job.jobId,
        title: job.title || `Rubik ${job.config.cols}x${job.config.rows} ${job.config.orientation}`,
        totalFrames: meta.totalFrames,
        durationSec: meta.durationSec,
        width: meta.width,
        height: meta.height,
        effectiveParts,
        matrix,
      })
    );
    return;
  }

  if (mode === 'chunk') {
    const index = Number(args.index);
    const totalParts = Number(args['total-parts']);
    const outPath = path.resolve(process.cwd(), args.out || `out/part_${String(index).padStart(2, '0')}.mp4`);
    if (!Number.isInteger(index) || !Number.isInteger(totalParts) || totalParts < 1) {
      throw new Error('Invalid --index or --total-parts');
    }

    const range = getShardFrameRange(meta.totalFrames, index, totalParts);
    if (!range) {
      throw new Error(`Shard index ${index} out of range for ${totalParts} parts`);
    }
    const [shardStart, shardEnd] = range;
    const shardTotal = shardEnd - shardStart + 1;
    const shardStartedAtMs = Date.now();
    console.log(
      `[CloudRender] Shard ${index + 1}/${totalParts}: frames ${shardStart}-${shardEnd} (${shardTotal}f) ${meta.width}x${meta.height}`
    );
    console.log(
      `__CLOUD_PROGRESS__${JSON.stringify({
        part: index,
        totalParts,
        framesDone: 0,
        framesTotal: shardTotal,
        fps: 0,
        etaSec: 0,
      })}`
    );

    const bgmRel = resolveBgmRelPath(job.bgmUrl);
    console.log(`[CloudRender] Active BGM: ${bgmRel || 'NONE'}`);
    const { dir: publicDir, imageUrl } = prepareLeanPublicDir(job, bgmRel);
    console.log('[CloudRender] Bundling Remotion composition...');
    const serveUrl = await bundleComposition(publicDir);

    const inputProps = {
      ...job.config,
      imageUrl,
      bgmUrl: bgmRel,
    } as unknown as Record<string, unknown>;

    const crf = job.config.exportQuality === '4k' ? 19 : 18;
    const tmpDir = path.join(os.tmpdir(), `cloud_shard_${index}`);
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });

    const subChunks: string[] = [];
    let cursor = shardStart;
    let subIdx = 0;
    let shardCompletedBefore = 0;
    while (cursor <= shardEnd) {
      const subEnd = Math.min(shardEnd, cursor + SUB_CHUNK_FRAMES - 1);
      const subFrames = subEnd - cursor + 1;
      const subOut = path.join(tmpDir, `sub_${String(subIdx).padStart(3, '0')}.mp4`);
      console.log(`[CloudRender] Sub-chunk ${subIdx + 1}: frames ${cursor}-${subEnd} (${subFrames}f)`);
      let lastErr: unknown = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          await Promise.race([
            runSubChunk({
              serveUrl,
              inputProps,
              startFrame: cursor,
              endFrame: subEnd,
              shardStart,
              shardTotal,
              shardCompletedBefore,
              shardStartedAtMs,
              partIndex: index,
              totalParts,
              scale: meta.scale,
              crf,
              outputLocation: subOut,
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Sub-chunk timeout after 10 minutes (frames ${cursor}-${subEnd})`)), 10 * 60 * 1000)
            ),
          ]);
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          console.warn(`[CloudRender] Sub-chunk attempt ${attempt} failed:`, err);
          if (attempt < 2) await new Promise((r) => setTimeout(r, 3000));
        }
      }
      if (lastErr) throw lastErr;
      subChunks.push(subOut);
      shardCompletedBefore += subFrames;
      cursor = subEnd + 1;
      subIdx++;
    }

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    if (subChunks.length === 1) {
      fs.copyFileSync(subChunks[0], outPath);
    } else {
      await concatMp4List(subChunks, outPath);
    }
    const probe = await probeMp4(outPath);
    const totalSec = Math.max(0.5, (Date.now() - shardStartedAtMs) / 1000);
    console.log(
      `__CLOUD_PROGRESS__${JSON.stringify({
        part: index,
        totalParts,
        framesDone: shardTotal,
        framesTotal: shardTotal,
        fps: Number((shardTotal / totalSec).toFixed(2)),
        etaSec: 0,
      })}`
    );
    console.log(`[CloudRender] Shard ${index + 1}/${totalParts} DONE in ${totalSec.toFixed(1)}s -> ${outPath} | ${probe.replace(/\n/g, ' | ')}`);
    return;
  }

  if (mode === 'stitch') {
    const partsDir = path.resolve(process.cwd(), args['parts-dir'] || 'parts');
    const outputPath = path.resolve(process.cwd(), args.output || `out/rubik-${job.jobId}.mp4`);
    if (!fs.existsSync(partsDir)) throw new Error(`Parts directory not found: ${partsDir}`);

    const collectMp4s = (dir: string): string[] => {
      const results: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) results.push(...collectMp4s(full));
        else if (entry.isFile() && /^part_\d+\.mp4$/i.test(entry.name)) results.push(full);
      }
      return results;
    };

    const partFiles = collectMp4s(partsDir).sort((a, b) => {
      const na = Number(/part_(\d+)\.mp4/i.exec(path.basename(a))?.[1] ?? 0);
      const nb = Number(/part_(\d+)\.mp4/i.exec(path.basename(b))?.[1] ?? 0);
      return na - nb;
    });

    if (partFiles.length === 0) throw new Error(`No part_*.mp4 files found under ${partsDir}`);
    console.log(`[CloudRender] Stitching ${partFiles.length} parts...`);
    for (const pf of partFiles) {
      const info = await probeMp4(pf);
      if (!info.includes('video')) throw new Error(`Invalid shard MP4: ${pf}`);
    }

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const rawJoined = `${outputPath}.joined.mp4`;
    await concatMp4List(partFiles, rawJoined);

    await execFileAsync('ffmpeg', [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-fflags',
      '+genpts',
      '-i',
      rawJoined,
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-af',
      'aresample=async=1:first_pts=0',
      '-t',
      meta.durationSec.toFixed(3),
      '-movflags',
      '+faststart',
      outputPath,
    ]);
    if (fs.existsSync(rawJoined)) fs.unlinkSync(rawJoined);

    const finalProbe = await probeMp4(outputPath);
    if (!finalProbe.includes('video') || !finalProbe.includes('audio')) {
      throw new Error(`Final MP4 verification failed: ${finalProbe}`);
    }
    const mb = (fs.statSync(outputPath).size / (1024 * 1024)).toFixed(2);
    console.log(`[CloudRender] Final MP4 READY: ${outputPath} (${mb} MB) | ${finalProbe.replace(/\n/g, ' | ')}`);
    return;
  }

  throw new Error(`Unknown mode: ${mode}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[CloudRender] FAILED:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
