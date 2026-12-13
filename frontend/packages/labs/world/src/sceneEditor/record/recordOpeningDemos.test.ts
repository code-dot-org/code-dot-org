// Recording each kind's demo game into a strip PNG. A build step, not a
// test; `yarn build:demos` runs it beside the rule and actor recorders
// (`rules/demos/record/recordRuleDemos.test.ts` says why vitest does).

import {mkdirSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';

import {GAME_KINDS} from '../../gameKind';
import {drawStrip, rgb} from '../../rules/demos/record/strip';
import {OPENING_PREVIEW_SIZE, openingPreview} from '../openingPreviews';

import {playOpeningDemo} from './openingStage';

/** The scene's own color in a starter game. */
const BACKGROUND = '#002752';

describe('recording the opening demos', () => {
  it('writes a strip per kind of game', async () => {
    const {encodePng} = createRequire(import.meta.url)(
      '../../../scripts/generate-sprites.mjs',
    ) as {encodePng: (rgba: Uint8Array, w: number, h: number) => Buffer};
    const out = join(__dirname, '../../../public/demos/kinds');
    mkdirSync(out, {recursive: true});
    for (const kind of GAME_KINDS) {
      const {frames} = await playOpeningDemo(kind);
      expect(frames).toHaveLength(openingPreview(kind).frames);
      writeFileSync(
        join(out, `${kind}.png`),
        encodePng(
          drawStrip(frames, OPENING_PREVIEW_SIZE, rgb(BACKGROUND)),
          OPENING_PREVIEW_SIZE.width * frames.length,
          OPENING_PREVIEW_SIZE.height,
        ),
      );
    }
  }, 60_000);
});
