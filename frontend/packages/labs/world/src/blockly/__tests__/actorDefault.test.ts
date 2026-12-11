// The actor a socket starts on: `this actor` where there is one, `subject
// actor` under a hat about an actor in the game's code, all actors elsewhere.

import {describe, expect, it} from 'vitest';

import {subjectShadow} from '../actorInput';
import {setEditingActor} from '../editingRule';
import {markCode} from '../workspaceRoots';

/** A block under `root` in a workspace marked as `of`, about `actor`. */
const placed = ({
  of,
  actor,
  hat,
}: {
  of?: 'game' | 'rule';
  actor?: string;
  /** The hat over it: about an actor, about none, or no hat at all. */
  hat: 'actor' | 'world' | 'none';
}) => {
  const workspace = {isFlyout: false};
  markCode(workspace as never, of);
  setEditingActor(workspace as never, actor);
  const root = {
    getField: (name: string) =>
      hat === 'actor' && name === 'SUBJECT' ? {} : null,
  };
  const block = {
    workspace,
    getFieldValue: () => undefined,
    getRootBlock: () => (hat === 'none' ? block : root),
  };
  return block as never;
};

describe('the actor a socket starts on', () => {
  it('is the subject under a hat about an actor, in the game’s code', () => {
    expect(subjectShadow(placed({of: 'game', hat: 'actor'}))).toBe(
      'world_subject_actor',
    );
  });

  it('is all actors under a hat about nobody, in the game’s code', () => {
    expect(subjectShadow(placed({of: 'game', hat: 'world'}))).toBe(
      'world_all_actors',
    );
  });

  it('is this actor on a block not yet attached, being made or loaded', () => {
    expect(subjectShadow(placed({of: 'game', hat: 'none'}))).toBe(
      'world_this_actor',
    );
  });

  it('is this actor where a workspace does not say it is the game’s', () => {
    // An actor's file built headless to generate it says nothing.
    expect(subjectShadow(placed({hat: 'none'}))).toBe('world_this_actor');
  });

  it('is this actor in an actor’s own code, whatever the hat', () => {
    for (const hat of ['actor', 'world', 'none'] as const) {
      expect(subjectShadow(placed({actor: 'actors/hero', hat}))).toBe(
        'world_this_actor',
      );
    }
  });

  it('is this actor in a rule’s code', () => {
    expect(subjectShadow(placed({of: 'rule', hat: 'none'}))).toBe(
      'world_this_actor',
    );
  });
});
