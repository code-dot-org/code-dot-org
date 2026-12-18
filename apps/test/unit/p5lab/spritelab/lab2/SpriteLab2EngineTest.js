import SpriteLab2Engine from '@cdo/apps/p5lab/spritelab/lab2/SpriteLab2Engine';

describe('SpriteLab2Engine.reportPlayerProgress_', () => {
  const VIEW = {width: 400, height: 400};

  const sprite = (image, x, y, over = {}) => ({
    position: {x, y},
    width: 40,
    height: 40,
    scale: 1,
    speed: 5,
    group: undefined,
    removed: false,
    getAnimationLabel: () => image,
    ...over,
  });

  const reportFor = sprites => {
    const engine = {
      onPlayerProgress: jest.fn(),
      library: {nativeSpriteMap: {...sprites}},
    };
    const players = sprites
      .filter(s => s.group === 'players')
      .map(s => ({sprite: s}));
    SpriteLab2Engine.prototype.reportPlayerProgress_.call(
      engine,
      players,
      VIEW
    );
    return engine.onPlayerProgress.mock.calls[0]?.[0];
  };

  it('reports the player image and the images it overlaps', () => {
    const report = reportFor([
      sprite('friend', 100, 380, {group: 'players'}),
      sprite('hero', 130, 380),
      sprite('treasure', 300, 380),
    ]);

    expect(report.image).toBe('friend');
    expect(report.touching).toEqual(['hero']);
    expect(report.x).toBe(100);
    expect(report.height).toBe(0);
  });

  it('leaves out walls, other players and removed sprites', () => {
    const report = reportFor([
      sprite('friend', 100, 380, {group: 'players'}),
      sprite('block', 100, 380, {group: 'walls'}),
      sprite('hero', 100, 380, {group: 'players2'}),
      sprite('treasure', 100, 380, {removed: true}),
    ]);

    expect(report.touching).toEqual([]);
  });

  it('reports nothing without a player', () => {
    expect(reportFor([sprite('hero', 100, 380)])).toBeUndefined();
  });
});
