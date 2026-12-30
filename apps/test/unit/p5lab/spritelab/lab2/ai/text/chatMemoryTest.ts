import {
  ChatMemory,
  MAX_REMEMBERED_EXCHANGES,
} from '@cdo/apps/p5lab/spritelab/lab2/ai/text/chatMemory';

describe('ChatMemory', () => {
  it('remembers nothing until it is turned on', () => {
    const memory = new ChatMemory();
    memory.storeMessages('who are you?', 'a wizard');
    expect(memory.history).toEqual([]);
  });

  it('keeps a question with its answer', () => {
    const memory = new ChatMemory();
    memory.setMemoryLimit(1);
    memory.storeMessages('who are you?', 'a wizard');
    expect(memory.history).toEqual([
      {role: 'user', content: 'who are you?'},
      {role: 'assistant', content: 'a wizard'},
    ]);
  });

  it('drops the oldest exchange past the limit', () => {
    const memory = new ChatMemory();
    memory.setMemoryLimit(1);
    memory.storeMessages('first?', 'one');
    memory.storeMessages('second?', 'two');
    expect(memory.history).toEqual([
      {role: 'user', content: 'second?'},
      {role: 'assistant', content: 'two'},
    ]);
  });

  it('keeps as many exchanges as the limit allows', () => {
    const memory = new ChatMemory();
    memory.setMemoryLimit(2);
    memory.storeMessages('first?', 'one');
    memory.storeMessages('second?', 'two');
    expect(memory.history).toHaveLength(4);
  });

  it('forgets everything when cleared, and keeps remembering after', () => {
    const memory = new ChatMemory();
    memory.setMemoryLimit(2);
    memory.storeMessages('first?', 'one');
    memory.clearHistory();
    expect(memory.history).toEqual([]);
    memory.storeMessages('second?', 'two');
    expect(memory.history).toHaveLength(2);
  });

  it('forgets everything when turned off with 0', () => {
    const memory = new ChatMemory();
    memory.setMemoryLimit(2);
    memory.storeMessages('first?', 'one');
    memory.setMemoryLimit(0);
    expect(memory.history).toEqual([]);
  });

  it('caps the limit, rounds it, and treats nonsense as off', () => {
    const memory = new ChatMemory();
    memory.setMemoryLimit(100);
    for (let i = 0; i < 10; i++) {
      memory.storeMessages(`question ${i}`, `answer ${i}`);
    }
    expect(memory.history).toHaveLength(MAX_REMEMBERED_EXCHANGES * 2);

    memory.setMemoryLimit(1.4);
    expect(memory.history).toHaveLength(2);

    memory.setMemoryLimit('lots');
    expect(memory.history).toEqual([]);
  });

  it('hands out a copy of the history', () => {
    const memory = new ChatMemory();
    memory.setMemoryLimit(1);
    memory.storeMessages('who are you?', 'a wizard');
    memory.history.pop();
    expect(memory.history).toHaveLength(2);
  });
});
