// What an actor looks like in words: size, turn and facing.

import {describe, expect, it} from 'vitest';

import {
  ActorBuilder,
  face,
  faceLike,
  facingOf,
  grow,
  makeSize,
  makeSizeLike,
  PositionProperty,
  RotationProperty,
  ScaleProperty,
  sizeOfLook,
  turnBy,
  turnLike,
  turnOf,
  turnToward,
  Vector,
  WorldBuilder,
} from '../index';

function makeActors() {
  const builder = new WorldBuilder({id: 'w', name: 'W'});
  const make = (id: string) =>
    builder.addActor(
      new ActorBuilder({id, name: id}).set(PositionProperty, new Vector(0, 0)),
    );
  return {a: make('a'), b: make('b')};
}

const scaleOf = (actor: ReturnType<typeof makeActors>['a']) => {
  const scale = actor.local(ScaleProperty);
  return {x: scale.x, y: scale.y};
};

describe('an actor’s size', () => {
  it('is set by a word, keeping which way it faces', () => {
    const {a} = makeActors();
    face(a, 'left');
    makeSize(a, 'large');
    expect(scaleOf(a)).toEqual({x: -2, y: 2});
    expect(sizeOfLook(a)).toBe('large');
  });

  it('grows and shrinks by a quarter', () => {
    const {a} = makeActors();
    grow(a);
    expect(scaleOf(a)).toEqual({x: 1.25, y: 1.25});
    grow(a, false);
    expect(scaleOf(a).x).toBeCloseTo(1);
  });

  it('is large at large or bigger, small at small or smaller, and medium between', () => {
    const {a} = makeActors();
    expect(sizeOfLook(a)).toBe('medium');
    grow(a);
    expect(sizeOfLook(a)).toBe('medium');
    makeSize(a, 'large');
    grow(a);
    expect(sizeOfLook(a)).toBe('large');
    makeSize(a, 'small');
    expect(sizeOfLook(a)).toBe('small');
    grow(a, false);
    expect(sizeOfLook(a)).toBe('small');
  });

  it('is copied from another, keeping its own facing', () => {
    const {a, b} = makeActors();
    face(a, 'left');
    makeSize(b, 'small');
    makeSizeLike(a, b);
    expect(scaleOf(a)).toEqual({x: -0.5, y: 0.5});
  });
});

describe('which way an actor faces', () => {
  it('is right as drawn and left mirrored, at the size it was', () => {
    const {a} = makeActors();
    makeSize(a, 'large');
    expect(facingOf(a)).toBe('right');
    face(a, 'left');
    expect(facingOf(a)).toBe('left');
    expect(scaleOf(a)).toEqual({x: -2, y: 2});
  });

  it('is copied from another', () => {
    const {a, b} = makeActors();
    face(b, 'left');
    faceLike(a, b);
    expect(facingOf(a)).toBe('left');
  });
});

describe('which way an actor is turned', () => {
  it('points a way, whatever way it pointed', () => {
    const {a} = makeActors();
    a.setLocal(RotationProperty, 33);
    turnToward(a, 'up');
    expect(a.local(RotationProperty)).toBe(270);
    expect(turnOf(a)).toBe('up');
  });

  it('is read to the nearest quarter turn, either way round', () => {
    const {a} = makeActors();
    turnBy(a, 'left');
    expect(turnOf(a)).toBe('up');
    turnBy(a, 'left');
    expect(turnOf(a)).toBe('left');
    a.setLocal(RotationProperty, 100);
    expect(turnOf(a)).toBe('down');
  });

  it('is copied from another', () => {
    const {a, b} = makeActors();
    turnToward(b, 'down');
    turnLike(a, b);
    expect(turnOf(a)).toBe('down');
  });
});
