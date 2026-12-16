import {PromptLayers} from '@cdo/apps/p5lab/spritelab/lab2/ai/text/promptLayers';

describe('PromptLayers', () => {
  it('is empty until a block writes to it', () => {
    expect(new PromptLayers().prompt).toEqual({
      instructions: '',
      facts: '',
      format: '',
    });
  });

  it('sorts the layers into instructions and facts', () => {
    const layers = new PromptLayers();
    layers.addConstraint('Never mention cats.');
    layers.setOutputFormat('one short sentence');
    layers.addContext('score', 7);
    layers.setPersona('a grumpy wizard');
    layers.setSystemPrompt('Answer riddles.');
    expect(layers.prompt).toEqual({
      instructions: [
        'Answer riddles.',
        'PERSONA: a grumpy wizard',
        'FORMAT: one short sentence',
        'CONSTRAINT: Never mention cats.',
      ].join('\n'),
      facts: 'score = 7',
      format: 'one short sentence',
    });
  });

  it('leaves out a layer no block wrote to', () => {
    const layers = new PromptLayers();
    layers.setPersona('a pirate');
    expect(layers.prompt.instructions).toBe('PERSONA: a pirate');
  });

  it('keeps the last persona, format and system prompt', () => {
    const layers = new PromptLayers();
    layers.setSystemPrompt('First.');
    layers.setSystemPrompt('Second.');
    layers.setPersona('a pirate');
    layers.setPersona('a wizard');
    layers.setOutputFormat('a haiku');
    layers.setOutputFormat('three words');
    expect(layers.prompt.instructions).toBe(
      'Second.\nPERSONA: a wizard\nFORMAT: three words'
    );
  });

  it('keeps a context label in place and takes its new value', () => {
    const layers = new PromptLayers();
    layers.addContext('score', 1);
    layers.addContext('lives', 3);
    layers.addContext('score', 2);
    expect(layers.prompt.facts).toBe('score = 2\nlives = 3');
  });

  it('adds a constraint once, in the order the rules arrived', () => {
    const layers = new PromptLayers();
    layers.addConstraint('Be kind.');
    layers.addConstraint('Be brief.');
    layers.addConstraint('Be kind.');
    layers.addConstraint('');
    expect(layers.prompt.instructions).toBe(
      'CONSTRAINT: Be kind.\nCONSTRAINT: Be brief.'
    );
  });

  it('reads a missing value as empty text', () => {
    const layers = new PromptLayers();
    layers.setPersona(undefined);
    expect(layers.prompt.instructions).toBe('');
  });

  it('leaves out a fact missing either half', () => {
    const layers = new PromptLayers();
    layers.addContext('score', 7);
    layers.addContext('lives', null);
    layers.addContext('name', '   ');
    layers.addContext('', 9);
    layers.addContext(null, null);
    expect(layers.prompt.facts).toBe('score = 7');
  });

  it('drops a fact whose value is cleared, and takes it back later', () => {
    const layers = new PromptLayers();
    layers.addContext('score', 7);
    layers.addContext('lives', 3);
    layers.addContext('score', '');
    expect(layers.prompt.facts).toBe('lives = 3');
    layers.addContext('score', 9);
    expect(layers.prompt.facts).toBe('score = 9\nlives = 3');
  });

  it('trims the spaces around a label and its value', () => {
    const layers = new PromptLayers();
    layers.addContext('  score  ', '  7  ');
    expect(layers.prompt.facts).toBe('score = 7');
  });
});
