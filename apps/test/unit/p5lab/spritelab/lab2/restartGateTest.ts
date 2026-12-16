import {
  createRestartGate,
  RESTART_QUIET_MS,
} from '@cdo/apps/p5lab/spritelab/lab2/restartGate';

describe('createRestartGate', () => {
  it('restarts at once when the scene has not restarted before', () => {
    const gate = createRestartGate(1000);
    expect(gate.request(5)).toBe(true);
    expect(gate.due(6)).toBe(false);
  });

  it('restarts at once when the quiet time has passed', () => {
    const gate = createRestartGate(1000);
    gate.restarted(5000);
    expect(gate.request(6000)).toBe(true);
    expect(gate.due(6001)).toBe(false);
  });

  it('keeps an early restart until the quiet time is up', () => {
    const gate = createRestartGate(1000);
    gate.restarted(5000);
    expect(gate.request(5400)).toBe(false);
    expect(gate.due(5401)).toBe(false);
    expect(gate.due(5999)).toBe(false);
    expect(gate.due(6000)).toBe(true);
    expect(gate.due(6001)).toBe(false);
  });

  it('keeps one restart however many times it is asked for', () => {
    const gate = createRestartGate(1000);
    gate.restarted(5000);
    expect(gate.request(5100)).toBe(false);
    expect(gate.request(5200)).toBe(false);
    expect(gate.due(6000)).toBe(true);
    expect(gate.due(6016)).toBe(false);
  });

  it('starts the quiet time again with each restart', () => {
    const gate = createRestartGate(1000);
    gate.restarted(5000);
    expect(gate.request(5400)).toBe(false);
    expect(gate.due(6000)).toBe(true);
    gate.restarted(6000);
    expect(gate.request(6400)).toBe(false);
    expect(gate.due(6999)).toBe(false);
    expect(gate.due(7000)).toBe(true);
  });

  it('drops a waiting restart when a new run begins', () => {
    const gate = createRestartGate(1000);
    gate.restarted(5000);
    expect(gate.request(5400)).toBe(false);
    gate.newRun();
    expect(gate.due(6000)).toBe(false);
  });

  it('keeps the quiet time across a new run', () => {
    const gate = createRestartGate(1000);
    gate.restarted(5000);
    gate.newRun();
    expect(gate.request(5400)).toBe(false);
    expect(gate.due(6000)).toBe(true);
  });

  it('has nothing waiting once the scene restarts', () => {
    const gate = createRestartGate(1000);
    gate.restarted(5000);
    expect(gate.request(5400)).toBe(false);
    gate.restarted(5500);
    expect(gate.due(6500)).toBe(false);
  });

  it('restarts at once, with nothing left waiting, when asked again after the quiet time', () => {
    const gate = createRestartGate(1000);
    gate.restarted(5000);
    expect(gate.request(5400)).toBe(false);
    expect(gate.request(6000)).toBe(true);
    expect(gate.due(6001)).toBe(false);
  });

  it('waits a second by default', () => {
    expect(RESTART_QUIET_MS).toBe(1000);
    const gate = createRestartGate();
    gate.restarted(0);
    expect(gate.request(999)).toBe(false);
    expect(gate.due(1000)).toBe(true);
  });
});
