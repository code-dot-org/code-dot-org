// A trait's reactions: handlers every wearer has, for as long as it wears
// the trait (`Trait.on`, `Actor.handlersFor`).

import {describe, expect, it} from 'vitest';

import {ActorBuilder} from '../builders/ActorBuilder';
import {RuleBuilder} from '../builders/RuleBuilder';
import {WorldBuilder} from '../builders/WorldBuilder';

const setUp = () => {
  const heard: string[] = [];
  const r = new RuleBuilder({id: 'reacts', name: 'Reacts'});
  const Listens = r.addTrait({id: 'listens', name: 'Listens'});
  const Poked = r.addEvent('poked');
  Listens.on(Poked, (_world, actor, how) => heard.push(`${actor.id}:${how}`));
  const world = new WorldBuilder({id: 'w', name: 'W'})
    .useRules([r.build()])
    .instantiate();
  const make = (id: string, wears: boolean) => {
    const actor = new ActorBuilder({id, name: id})
      .useTraits(wears ? [Listens] : [])
      .instantiate();
    world.addActor(actor);
    return actor;
  };
  return {world, heard, Listens, Poked, make};
};

describe('a trait’s reactions', () => {
  it('are heard by what wears the trait, and nothing else', () => {
    const {world, heard, Poked, make} = setUp();
    const wearer = make('wearer', true);
    const other = make('other', false);
    world.emit(Poked, wearer, 'gently');
    world.emit(Poked, other, 'gently');
    world.tick(1 / 60);
    expect(heard).toEqual(['wearer:gently']);
  });

  it('come and go with the trait', () => {
    const {world, heard, Listens, Poked, make} = setUp();
    const actor = make('late', false);
    actor.addTrait(Listens);
    world.emit(Poked, actor, 'once');
    world.tick(1 / 60);
    actor.removeTrait(Listens);
    world.emit(Poked, actor, 'twice');
    world.tick(1 / 60);
    expect(heard).toEqual(['late:once']);
  });

  it('run after the actor’s own handlers', () => {
    const {world, heard, Poked, make} = setUp();
    const actor = make('both', true);
    actor.on(Poked, () => heard.push('own'));
    world.emit(Poked, actor, 'x');
    world.tick(1 / 60);
    expect(heard).toEqual(['own', 'both:x']);
  });
});
