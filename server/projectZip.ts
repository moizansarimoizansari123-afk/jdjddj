import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const ARCHIVE_DIR = '/tmp/project_archive';
const ZIP_NAME = 'Dilemma_Studio_Project.zip';
const TMP_ZIP_PATH = path.join(ARCHIVE_DIR, ZIP_NAME);

let buildPromise: Promise<string> | null = null;

const PYTHON_ZIP_SCRIPT = `
import os, sys, zipfile

root = sys.argv[1]
out_zip = sys.argv[2]
os.makedirs(os.path.dirname(out_zip), exist_ok=True)
tmp_zip = out_zip + ".tmp"

skip_dirs = {"node_modules", "dist", ".git", ".aistudio", "__pycache__"}
skip_exts = {".zip", ".tmp"}

readme = """# Dilemma Studio — Full Project Files

## How to Run Locally (Any Computer)
1. Install Node.js 20+ (https://nodejs.org)
2. Open a terminal inside this folder and run:
   npm install
   npm run dev
3. Open your browser to: http://localhost:3000

## For Server MP4 Export
Make sure FFmpeg is installed on your machine (and Chrome/Chromium for Remotion):
- Windows: winget install Gyan.FFmpeg
- Mac: brew install ffmpeg
- Linux: sudo apt install ffmpeg

## How to Make a New Video
- Open the **Scenes** tab to edit captions, durations, scene types, verdicts, or upload new voiceovers (WAV/MP3) and custom scene images.
- Open the **Models** tab to update AI logos, colors, names, or speaking visualizer styles.
- Or duplicate/edit presets inside data/dilemmaPresets.ts and drop new audio/image files into public/assets/aistudio/.
- Click **Export MP4** in the top bar, wait for rendering, then click **Download MP4** / **Save MP4**.

## Key Project Files
- App.tsx — Studio UI (Preview, Scenes, Models, Export & Download)
- remotion/DilemmaComposition.tsx — Main video composition & animation engine
- components/DilemmaVisual.tsx — 2D cel-shaded cartoon animations & outro
- data/dilemmaTypes.ts — AI models, colors, visualizers & verdict timing
- data/dilemmaPresets.ts — Script, captions, voiceover links & timing
- data/dilemmaAudioPlan.ts — Sound effects (SFX) schedule
- server.ts — Express server & chunked download endpoints
- server/exportVideo.ts — Chunked Remotion + FFmpeg MP4 export engine
- public/assets/aistudio/ — AI logos, reference art & voiceover WAV files
- public/assets/sfx/ — All 9 synthesized sound effects (WAV)
"""

with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    zf.writestr("Dilemma_Studio/README.md", readme)
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in sorted(dirnames) if d not in skip_dirs]
        for fname in sorted(filenames):
            if any(fname.lower().endswith(ext) for ext in skip_exts):
                continue
            full = os.path.join(dirpath, fname)
            rel = os.path.relpath(full, root)
            if os.path.isfile(full):
                zf.write(full, f"Dilemma_Studio/{rel}")

os.replace(tmp_zip, out_zip)
print(os.path.getsize(out_zip))
`;

export function getExistingProjectZipPath(): string | null {
  const rootZip = path.resolve(process.cwd(), ZIP_NAME);
  if (fs.existsSync(rootZip) && fs.statSync(rootZip).size > 100_000) {
    return rootZip;
  }
  if (fs.existsSync(TMP_ZIP_PATH) && fs.statSync(TMP_ZIP_PATH).size > 100_000) {
    return TMP_ZIP_PATH;
  }
  return null;
}

export async function ensureProjectZip(force = false): Promise<string> {
  if (!force) {
    const existing = getExistingProjectZipPath();
    if (existing) return existing;
  }

  if (buildPromise) return buildPromise;

  buildPromise = (async () => {
    try {
      const rootDir = process.cwd();
      fs.mkdirSync(ARCHIVE_DIR, { recursive: true });
      await execFileAsync('python3', ['-c', PYTHON_ZIP_SCRIPT, rootDir, TMP_ZIP_PATH], {
        maxBuffer: 10 * 1024 * 1024,
      });
      const rootZip = path.resolve(rootDir, ZIP_NAME);
      try {
        fs.copyFileSync(TMP_ZIP_PATH, rootZip);
        return rootZip;
      } catch {
        return TMP_ZIP_PATH;
      }
    } finally {
      buildPromise = null;
    }
  })();

  return buildPromise;
}

export const PROJECT_ZIP_FILENAME = ZIP_NAME;
