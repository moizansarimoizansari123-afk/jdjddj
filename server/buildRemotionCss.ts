import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

export const REMOTION_CSS_OUTPUT = path.resolve(
  process.cwd(),
  'remotion-tailwind.css'
);

/**
 * Compiles Tailwind CSS v4 from index.css into a standalone static stylesheet
 * so Remotion's Webpack bundler applies every utility class during headless MP4 renders.
 */
export async function buildRemotionCss(rootDir: string = process.cwd()): Promise<string> {
  const inputCssPath = path.resolve(rootDir, 'index.css');
  const outputCssPath = path.resolve(rootDir, 'remotion-tailwind.css');

  const inputCss = fs.readFileSync(inputCssPath, 'utf8');
  const compiler = await compile(inputCss, {
    base: rootDir,
    onDependency: () => {},
  });

  const scanner = new Scanner({
    sources: [
      { base: rootDir, pattern: '*.{ts,tsx,js,jsx,html}', negated: false },
      { base: path.resolve(rootDir, 'components'), pattern: '**/*.{ts,tsx,js,jsx}', negated: false },
      { base: path.resolve(rootDir, 'data'), pattern: '**/*.{ts,tsx,js,jsx}', negated: false },
      { base: path.resolve(rootDir, 'remotion'), pattern: '**/*.{ts,tsx,js,jsx}', negated: false },
    ],
  });

  const candidates = scanner.scan();
  const compiledCss = compiler.build(candidates);

  fs.mkdirSync(path.dirname(outputCssPath), { recursive: true });
  const existing = fs.existsSync(outputCssPath) ? fs.readFileSync(outputCssPath, 'utf8') : null;
  if (existing !== compiledCss) {
    fs.writeFileSync(outputCssPath, compiledCss, 'utf8');
  }

  return outputCssPath;
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  buildRemotionCss()
    .then((outPath) => {
      const size = fs.statSync(outPath).size;
      console.log(`[buildRemotionCss] Wrote ${outPath} (${size} bytes)`);
    })
    .catch((err) => {
      console.error('[buildRemotionCss] Failed:', err);
      process.exit(1);
    });
}
