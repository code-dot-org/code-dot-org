import P5Lab from '@cdo/apps/p5lab/P5Lab';

describe('P5Lab.measureDrawLoop', () => {
  let lab;

  beforeEach(() => {
    lab = {
      reportPerf: true,
      spriteTotalCount: 0,
      p5Wrapper: {p5: {allSprites: {length: 3}}},
    };
  });

  it('runs the callback and counts the sprites', () => {
    const callback = jest.fn();

    P5Lab.prototype.measureDrawLoop.call(lab, 'drawLoop', callback);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(lab.spriteTotalCount).toBe(3);
  });

  it('counts nothing when the callback removes p5', () => {
    const endTheRun = () => {
      lab.p5Wrapper.p5 = null;
    };

    P5Lab.prototype.measureDrawLoop.call(lab, 'drawLoop', endTheRun);

    expect(lab.spriteTotalCount).toBe(0);
  });
});
