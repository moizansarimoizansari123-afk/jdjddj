import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { bundle } from '@remotion/bundler';
import { buildRemotionCss } from './buildRemotionCss.ts';

function emit(payload: Record<string, unknown>): void {
  process.stdout.write(`__EXPORT_MSG__${JSON.stringify(payload)}\n`);
}

async function main(): Promise<void> {
  const cfgPath = process.argv[2];
  if (!cfgPath || !fs.existsSync(cfgPath)) {
    throw new Error(`Missing bundle config file: ${cfgPath}`);
  }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
    entryPoint: string;
    publicDir: string;
    outDir?: string;
  };

  emit({ type: 'stage', stage: 'Building styles for Remotion renderer...' });
  const cssPath = await buildRemotionCss();
  const cssHash = crypto
    .createHash('sha1')
    .update(fs.readFileSync(cssPath))
    .digest('hex')
    .slice(0, 12);

  emit({ type: 'stage', stage: 'Bundling Remotion video renderer...' });
  const serveUrl = await bundle({
    entryPoint: cfg.entryPoint,
    publicDir: cfg.publicDir,
    outDir: cfg.outDir,
    webpackOverride: (webpackConfig) => ({
      ...webpackConfig,
      devtool: false,
      optimization: {
        ...(webpackConfig.optimization ?? {}),
        minimize: false,
      },
    }),
    onProgress: (p) => {
      emit({ type: 'progress', p });
    },
  });

  // Sanity-check bundle output exists
  if (!serveUrl || !fs.existsSync(path.join(serveUrl, 'index.html'))) {
    throw new Error(`Bundle completed without index.html at ${serveUrl}`);
  }

  emit({ type: 'done', serveUrl, cssHash });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    emit({ type: 'error', message });
    process.exit(1);
  });
