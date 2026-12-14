import ProjectManager, {
  SettledSources,
} from '@cdo/apps/lab2/projects/ProjectManager';
import whenProjectSaved from '@cdo/apps/p5lab/spritelab/lab2/views/whenProjectSaved';

const sources = {source: 'code'};

function fakeManager(settled: SettledSources | undefined) {
  const listeners: ((settled: SettledSources) => void)[] = [];
  const manager = {
    getSettledSources: () => settled,
    addSourcesSettledListener: (listener: (s: SettledSources) => void) =>
      listeners.push(listener),
  } as unknown as ProjectManager;
  return {
    manager,
    settle: (latest: SettledSources) => listeners.forEach(l => l(latest)),
  };
}

// Whether the promise has resolved, once pending promise callbacks have run.
async function isResolved(promise: Promise<void>) {
  let resolved = false;
  void promise.then(() => (resolved = true));
  await Promise.resolve();
  await Promise.resolve();
  return resolved;
}

describe('whenProjectSaved', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('resolves at once without a project manager', async () => {
    expect(await isResolved(whenProjectSaved(undefined, 5000))).toBe(true);
  });

  it('resolves at once when nothing waits to be saved', async () => {
    const {manager} = fakeManager({saved: sources});
    expect(await isResolved(whenProjectSaved(manager, 5000))).toBe(true);
  });

  it('waits for a save that leaves nothing waiting', async () => {
    const {manager, settle} = fakeManager({saved: sources, waiting: sources});
    const saved = whenProjectSaved(manager, 5000);
    expect(await isResolved(saved)).toBe(false);
    settle({saved: sources, waiting: sources});
    expect(await isResolved(saved)).toBe(false);
    settle({saved: sources});
    expect(await isResolved(saved)).toBe(true);
  });

  it('waits while a save is in flight', async () => {
    const {manager, settle} = fakeManager(undefined);
    const saved = whenProjectSaved(manager, 5000);
    expect(await isResolved(saved)).toBe(false);
    settle({saved: sources});
    expect(await isResolved(saved)).toBe(true);
  });

  it('resolves after the timeout when no save is reported', async () => {
    const {manager} = fakeManager(undefined);
    const saved = whenProjectSaved(manager, 5000);
    jest.advanceTimersByTime(4999);
    expect(await isResolved(saved)).toBe(false);
    jest.advanceTimersByTime(1);
    expect(await isResolved(saved)).toBe(true);
  });
});
