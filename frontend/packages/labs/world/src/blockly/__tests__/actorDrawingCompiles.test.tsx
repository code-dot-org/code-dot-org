// An actor's drawing, compiled from its data
// (specs/DRAWING_PAGE_PLAN.md, step 1).

import {render} from '@testing-library/react';
import {createRef} from 'react';
import {describe, expect, it} from 'vitest';

import type {ActorData} from '../../actors/actorData';
import BlocklyGenerator, {
  type BlocklyGeneratorHandle,
} from '../BlocklyGenerator';

const widthOfMe = {
  shadow: {type: 'math_number', fields: {NUM: 32}},
  block: {
    type: 'world_get_Boxed_WidthProperty',
    inputs: {ACTOR: {block: {type: 'world_this_actor'}}},
  },
};
const eight = {shadow: {type: 'math_number', fields: {NUM: 8}}};
const pen = {
  type: 'world_pen_fill',
  inputs: {
    COLOR: {shadow: {type: 'colour_picker', fields: {COLOUR: '#ff0000'}}},
  },
};

const generate = async (data: ActorData): Promise<string> => {
  const ref = createRef<BlocklyGeneratorHandle>();
  render(<BlocklyGenerator ref={ref} />);
  await new Promise(resolve => setTimeout(resolve, 50));
  return ref.current!.generate(JSON.stringify(data), 'actors/stamp.actor');
};

describe('an actor’s drawing, as data', () => {
  it('compiles to the drawing, closing over the actor', async () => {
    const js = await generate({
      type: 'actor',
      name: 'Stamp',
      drawing: {width: widthOfMe, height: eight, body: pen},
    });

    // `actor` is the closure's own in each: `this actor` compiles to it.
    expect(js).toContain(
      'actor.defineDrawing((actor, world) => actor.get(WorldLab.WidthProperty), ' +
        '(actor, world) => 8, (actor, pen, world) => {\n' +
        "  pen.fill('#ff0000');\n});\n",
    );
  });

  it('draws with nothing below the head', async () => {
    const js = await generate({
      type: 'actor',
      name: 'Stamp',
      drawing: {width: eight, height: eight},
    });

    expect(js).toContain(
      'actor.defineDrawing((actor, world) => 8, (actor, world) => 8, ' +
        '(actor, pen, world) => {\n});',
    );
  });
});
