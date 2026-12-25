import {CHARACTER_STRIP_BASE_FRAME} from '@cdo/apps/p5lab/spritelab/lab2/characterAnimations';
import {
  imageSpokenName,
  listProjectImages,
  objectImageNames,
} from '@cdo/apps/p5lab/spritelab/lab2/views/images/projectImages';
import {
  promptText,
  sentenceFor,
} from '@cdo/apps/p5lab/spritelab/lab2/views/sentence/sentences';

const thumbs: Record<string, string> = {};
jest.mock('@cdo/apps/p5lab/spritelab/lab2/imageTrim', () => ({
  getImageThumbnail: (name: string) => thumbs[name],
}));

describe('listProjectImages', () => {
  it('lists each image with its kind, subject, picture and thumbnail', () => {
    thumbs['Sprite 1'] = 'data:thumb';
    const images = listProjectImages({
      orderedKeys: ['a', 'b', 'c', 'd'],
      propsByKey: {
        a: {name: 'Sprite 1', categories: [], sourceUrl: 'a.png'},
        b: {
          name: 'Key',
          categories: [],
          dataURI: 'data:b',
          generation: {
            prompt: 'a key',
            imageType: 'sprite',
            subject: 'object',
            style: 'pixel',
            seed: 1,
          },
        },
        c: {name: 'Grass', categories: ['blocks'], sourceUrl: 'c.png'},
        d: undefined,
      },
    });
    expect(images.map(image => image.key)).toEqual(['a', 'b', 'c']);
    const [sprite, key, block] = images;
    expect(sprite).toMatchObject({
      imageType: 'sprite',
      thumb: 'data:thumb',
      src: 'a.png',
      pixelated: false,
    });
    // The thumbnail falls back to the picture itself.
    expect(key).toMatchObject({
      imageType: 'sprite',
      subject: 'object',
      thumb: 'data:b',
    });
    expect(block).toMatchObject({imageType: 'block', subject: undefined});
  });

  it('reads the subject stored on the image before the generation record', () => {
    const [image] = listProjectImages({
      orderedKeys: ['a'],
      propsByKey: {
        a: {
          name: 'Sprite 1',
          categories: [],
          subject: 'object',
          generation: {
            prompt: 'x',
            imageType: 'sprite',
            subject: 'character',
            style: 'pixel',
            seed: 1,
          },
        },
      },
    });
    expect(image.subject).toBe('object');
  });

  it('marks pixel art and carries a character set as a sheet', () => {
    const poses = {'stand-right': {start: 0, count: 2, frameDelay: 6}};
    const [image] = listProjectImages({
      orderedKeys: ['a'],
      propsByKey: {
        a: {
          name: 'Hero',
          categories: [],
          sourceUrl: 'hero.png',
          pixelGridSize: 1,
          frameSize: {x: 32, y: 32},
          poses,
        },
      },
    });
    expect(image.pixelated).toBe(true);
    expect(image.sheet).toEqual({
      src: 'hero.png',
      frameSize: {x: 32, y: 32},
      poses,
    });
  });

  it('names an image with no name', () => {
    const [image] = listProjectImages({
      orderedKeys: ['a'],
      propsByKey: {a: {categories: []}},
    });
    expect(image.name).toBe('image');
  });

  describe('tileFrame', () => {
    const poses = {'stand-right': {start: 0, count: 2, frameDelay: 8}};
    const sheet = {
      categories: [],
      sourceUrl: 'set.png',
      frameCount: 5,
      frameSize: {x: 30, y: 30},
    };

    it('gives a sheet with no thumbnail yet the frame to cut', () => {
      const [set, strip] = listProjectImages({
        orderedKeys: ['a', 'b'],
        propsByKey: {
          a: {...sheet, name: 'Set', poses},
          b: {...sheet, name: 'Strip'},
        },
      });
      expect(set.tileFrame).toEqual({
        src: 'set.png',
        frameSize: {x: 30, y: 30},
        index: CHARACTER_STRIP_BASE_FRAME,
      });
      expect(strip.tileFrame?.index).toBe(0);
    });

    afterEach(() => {
      delete thumbs['Ready'];
    });

    it('leaves it out once the thumbnail exists, and for a single frame', () => {
      thumbs['Ready'] = 'data:ready';
      const [ready, single] = listProjectImages({
        orderedKeys: ['a', 'b'],
        propsByKey: {
          a: {...sheet, name: 'Ready', poses},
          b: {
            name: 'Single',
            categories: [],
            sourceUrl: 's.png',
            frameCount: 1,
          },
        },
      });
      expect(ready.tileFrame).toBeUndefined();
      expect(single.tileFrame).toBeUndefined();
    });
  });
});

describe('imageSpokenName', () => {
  it('reads the words a sentence-built image was made from', () => {
    const sentence = sentenceFor('sprite', 'character');
    const choices = {adjective: 'spooky', creature: 'cat'};
    expect(
      imageSpokenName({
        name: 'Sprite 3',
        generation: {
          prompt: promptText(sentence, choices, {
            useModelFacingTextVariant: true,
          }),
          imageType: 'sprite',
          subject: 'character',
          sentenceId: sentence.id,
          choices,
        } as never,
      })
    ).toBe(`${promptText(sentence, choices).replace(/\.$/, '')} (Sprite 3)`);
  });

  it('tells apart images made from the same words', () => {
    const generation = {prompt: 'A cat', imageType: 'sprite'} as never;
    expect(imageSpokenName({name: 'Sprite 1', generation})).toBe(
      'A cat (Sprite 1)'
    );
    expect(imageSpokenName({name: 'Sprite 2', generation})).toBe(
      'A cat (Sprite 2)'
    );
  });

  it('reads a typed prompt', () => {
    expect(
      imageSpokenName({
        name: 'Sprite 4',
        generation: {
          prompt: 'a dragon made of cheese.',
          imageType: 'sprite',
        } as never,
      })
    ).toBe('a dragon made of cheese (Sprite 4)');
  });

  it('falls back to the name for a typed change to the previous picture', () => {
    expect(
      imageSpokenName({
        name: 'Sprite 5',
        generation: {
          prompt: 'make it blue',
          imageType: 'sprite',
          editedPrevious: true,
        } as never,
      })
    ).toBe('Sprite 5');
  });

  it('falls back to the name, then a generic word', () => {
    expect(imageSpokenName({name: 'Stone'})).toBe('Stone');
    expect(imageSpokenName({})).toBe('image');
  });
});

describe('objectImageNames', () => {
  it('names the sprites saved as objects, and no other image', () => {
    const names = objectImageNames({
      orderedKeys: ['a', 'b', 'c', 'd'],
      propsByKey: {
        a: {name: 'Gem', categories: [], subject: 'object'},
        b: {name: 'Hero', categories: [], subject: 'character'},
        c: {name: 'Sprite 3', categories: []},
        d: {name: 'Grass', categories: ['blocks']},
      },
    });
    expect([...names]).toEqual(['Gem']);
  });
});
