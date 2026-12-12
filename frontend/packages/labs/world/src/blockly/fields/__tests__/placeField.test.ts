// A scene or a screen chosen with its picture, and the picker behind the field
// (specs/THUMBNAIL_CACHE_PLAN.md).

import {afterEach, beforeAll, describe, expect, it, vi} from 'vitest';

import {Blockly} from '@code-dot-org/blockly';

import {setPlacePickHandler} from '../../placePick';
import {PLACE_FIELD, PlaceField, registerPlaceField} from '../placeField';

const SCENE = 'f0000000000aa';
const CAVE = 'f0000000000bb';

beforeAll(() => {
  registerPlaceField();
  Blockly.defineBlocksWithJsonArray([
    {
      type: 'test_scene_name',
      message0: '%1',
      args0: [
        {
          type: PLACE_FIELD,
          name: 'SCENE',
          places: 'scenes',
          options: [
            ['Level Two', SCENE],
            ['The Cave', CAVE],
          ],
        },
      ],
      output: 'String',
    },
  ]);
});

afterEach(() => setPlacePickHandler(null));

const field = () => {
  const block = new Blockly.Workspace().newBlock('test_scene_name');
  block.setFieldValue(SCENE, 'SCENE');
  return block.getField('SCENE') as PlaceField & {showEditor_: () => void};
};

describe('a place field', () => {
  it('is a dropdown, holding the place’s id and saying its name', () => {
    const place = field();
    expect(place).toBeInstanceOf(Blockly.FieldDropdown);
    expect(place.getValue()).toBe(SCENE);
    expect(place.getText()).toBe('Level Two');
  });

  it('opens the picker when pressed, and takes the place chosen', async () => {
    const asked: string[] = [];
    setPlacePickHandler(async (kind, current) => {
      asked.push(`${kind}:${current}`);
      return CAVE;
    });
    const place = field();
    place.showEditor_();
    await vi.waitFor(() => expect(place.getValue()).toBe(CAVE));
    expect(asked).toEqual([`scenes:${SCENE}`]);
  });

  it('keeps what it holds when the picker is closed', async () => {
    setPlacePickHandler(async () => undefined);
    const place = field();
    place.showEditor_();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(place.getValue()).toBe(SCENE);
  });
});
