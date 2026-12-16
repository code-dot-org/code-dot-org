import {PromptLayers} from '@cdo/apps/p5lab/spritelab/lab2/ai/text/promptLayers';

describe('PromptLayers', () => {
  it('is empty until a block writes to it', () => {
    expect(new PromptLayers().text).toBe('');
  });

  it('orders the layers however the blocks ran', () => {
    const layers = new PromptLayers();
    layers.addConstraint('Never mention cats.');
    layers.setOutputFormat('one short sentence');
    layers.addContext('score', 7);
    layers.setPersona('a grumpy wizard');
    layers.setSystemPrompt('Answer riddles.');
    expect(layers.text).toBe(
      [
        'Answer riddles.',
        'PERSONA: a grumpy wizard',
        'CONTEXT: score 7',
        'FORMAT: one short sentence',
        'CONSTRAINT: Never mention cats.',
      ].join('\n')
    );
  });

  it('leaves out a layer no block wrote to', () => {
    const layers = new PromptLayers();
    layers.setPersona('a pirate');
    expect(layers.text).toBe('PERSONA: a pirate');
  });

  it('keeps the last persona, format and system prompt', () => {
    const layers = new PromptLayers();
    layers.setSystemPrompt('First.');
    layers.setSystemPrompt('Second.');
    layers.setPersona('a pirate');
    layers.setPersona('a wizard');
    layers.setOutputFormat('a haiku');
    layers.setOutputFormat('three words');
    expect(layers.text).toBe('Second.\nPERSONA: a wizard\nFORMAT: three words');
  });

  it('keeps a context label in place and takes its new value', () => {
    const layers = new PromptLayers();
    layers.addContext('score', 1);
    layers.addContext('lives', 3);
    layers.addContext('score', 2);
    expect(layers.text).toBe('CONTEXT: score 2\nCONTEXT: lives 3');
  });

  it('adds a constraint once, in the order the rules arrived', () => {
    const layers = new PromptLayers();
    layers.addConstraint('Be kind.');
    layers.addConstraint('Be brief.');
    layers.addConstraint('Be kind.');
    layers.addConstraint('');
    expect(layers.text).toBe('CONSTRAINT: Be kind.\nCONSTRAINT: Be brief.');
  });

  it('reads a missing value as empty text', () => {
    const layers = new PromptLayers();
    layers.setPersona(undefined);
    layers.addContext('score', null);
    expect(layers.text).toBe('CONTEXT: score');
  });
});
