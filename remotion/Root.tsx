import React from 'react';
import { Composition } from 'remotion';
import {
  PuzzleVideoComposition,
  type PuzzleVideoCompositionProps,
} from './PuzzleVideoComposition';
import {
  RubikMosaicComposition,
  type RubikMosaicCompositionProps,
} from './RubikMosaicComposition';
import { DEFAULT_PUZZLE_CONFIG } from '../data/puzzleVideoTypes';
import { DEFAULT_RUBIK_CONFIG } from '../data/rubikMosaicTypes';

const FPS = 30;

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="RubikMosaicShow"
        component={RubikMosaicComposition as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={DEFAULT_RUBIK_CONFIG.durationSec * FPS}
        fps={FPS}
        width={1280}
        height={720}
        defaultProps={{
          imageUrl: DEFAULT_RUBIK_CONFIG.imageUrl,
          imageLabel: DEFAULT_RUBIK_CONFIG.imageLabel,
          cols: DEFAULT_RUBIK_CONFIG.cols,
          rows: DEFAULT_RUBIK_CONFIG.rows,
          cubeDim: DEFAULT_RUBIK_CONFIG.cubeDim,
          scrambleSeed: DEFAULT_RUBIK_CONFIG.scrambleSeed,
          theme: DEFAULT_RUBIK_CONFIG.theme,
          showGridNumbers: DEFAULT_RUBIK_CONFIG.showGridNumbers,
          showNotationHud: DEFAULT_RUBIK_CONFIG.showNotationHud,
          lighting: DEFAULT_RUBIK_CONFIG.lighting,
          frameThickness: DEFAULT_RUBIK_CONFIG.frameThickness,
          cubeGap: DEFAULT_RUBIK_CONFIG.cubeGap,
          solvePace: DEFAULT_RUBIK_CONFIG.solvePace,
          quantizeMode: DEFAULT_RUBIK_CONFIG.quantizeMode,
          darkMapping: DEFAULT_RUBIK_CONFIG.darkMapping,
          contrast: DEFAULT_RUBIK_CONFIG.contrast,
          imageZoom: DEFAULT_RUBIK_CONFIG.imageZoom,
          cameraTracking: DEFAULT_RUBIK_CONFIG.cameraTracking,
          musicVolume: DEFAULT_RUBIK_CONFIG.musicVolume,
          durationSec: DEFAULT_RUBIK_CONFIG.durationSec,
          orientation: DEFAULT_RUBIK_CONFIG.orientation,
        }}
        calculateMetadata={({ props }) => {
          const typed = props as unknown as RubikMosaicCompositionProps;
          const isVertical = typed.orientation === 'vertical';
          const sec = Math.max(4, Math.min(3600, Number(typed.durationSec) || DEFAULT_RUBIK_CONFIG.durationSec));
          return {
            width: isVertical ? 720 : 1280,
            height: isVertical ? 1280 : 720,
            durationInFrames: Math.max(FPS * 3, Math.round(sec * FPS)),
          };
        }}
      />
      <Composition
        id="PuzzleFrameShow"
        component={PuzzleVideoComposition as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={DEFAULT_PUZZLE_CONFIG.durationSec * FPS}
        fps={FPS}
        width={1280}
        height={720}
        defaultProps={{
          imageUrl: DEFAULT_PUZZLE_CONFIG.imageUrl,
          imageLabel: DEFAULT_PUZZLE_CONFIG.imageLabel,
          cols: DEFAULT_PUZZLE_CONFIG.cols,
          rows: DEFAULT_PUZZLE_CONFIG.rows,
          cutSeed: DEFAULT_PUZZLE_CONFIG.cutSeed,
          scatterSeed: DEFAULT_PUZZLE_CONFIG.scatterSeed,
          showGridLines: DEFAULT_PUZZLE_CONFIG.showGridLines,
          showGridNumbers: DEFAULT_PUZZLE_CONFIG.showGridNumbers,
          lighting: DEFAULT_PUZZLE_CONFIG.lighting,
          frameThickness: DEFAULT_PUZZLE_CONFIG.frameThickness,
          pieceGap: DEFAULT_PUZZLE_CONFIG.pieceGap,
          solvePace: DEFAULT_PUZZLE_CONFIG.solvePace,
          showPointerHand: DEFAULT_PUZZLE_CONFIG.showPointerHand,
          cameraTracking: DEFAULT_PUZZLE_CONFIG.cameraTracking,
          musicVolume: DEFAULT_PUZZLE_CONFIG.musicVolume,
          durationSec: DEFAULT_PUZZLE_CONFIG.durationSec,
          orientation: DEFAULT_PUZZLE_CONFIG.orientation,
        }}
        calculateMetadata={({ props }) => {
          const typed = props as unknown as PuzzleVideoCompositionProps;
          const isVertical = typed.orientation === 'vertical';
          const sec = Math.max(4, Math.min(3600, Number(typed.durationSec) || DEFAULT_PUZZLE_CONFIG.durationSec));
          return {
            width: isVertical ? 720 : 1280,
            height: isVertical ? 1280 : 720,
            durationInFrames: Math.max(FPS * 3, Math.round(sec * FPS)),
          };
        }}
      />
    </>
  );
};
