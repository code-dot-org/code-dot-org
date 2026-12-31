import reducer, {
  addMusicProject,
  resetSpriteLab2,
  setMusicProjects,
} from '@cdo/apps/p5lab/spritelab/lab2/redux/spriteLab2Redux';

describe('spriteLab2Redux music projects', () => {
  const song = (channel: string) => ({channel, name: channel});
  const start = reducer(undefined, {type: 'init'});

  it('records when the list was fetched, and forgets it on reset', () => {
    jest.spyOn(Date, 'now').mockReturnValue(5000);
    const fetched = reducer(start, setMusicProjects([song('a')]));
    jest.restoreAllMocks();
    expect(fetched.musicProjects).toEqual([song('a')]);
    expect(fetched.musicProjectsFetchedAt).toBe(5000);

    const reset = reducer(fetched, resetSpriteLab2());
    expect(reset.musicProjects).toEqual([]);
    expect(reset.musicProjectsFetchedAt).toBe(0);
  });

  it('puts an added project first without changing the fetch time', () => {
    jest.spyOn(Date, 'now').mockReturnValue(5000);
    const fetched = reducer(start, setMusicProjects([song('a')]));
    jest.restoreAllMocks();
    const added = reducer(fetched, addMusicProject(song('copy')));
    expect(added.musicProjects.map(p => p.channel)).toEqual(['copy', 'a']);
    expect(added.musicProjectsFetchedAt).toBe(5000);
  });
});
