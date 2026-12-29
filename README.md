# Dilemma Studio — Full Project Files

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
