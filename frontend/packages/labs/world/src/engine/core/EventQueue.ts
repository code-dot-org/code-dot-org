// Events raised during a tick are queued, not dispatched immediately, so no
// handler mutates world state while the simulation is still running (DESIGN.md:
// "Events are queued and run after the simulation tick"). The World flushes the
// queue after all Steps have run, and an event a handler raises is heard in the
// same flush: a pick-up, the bag that keeps it and the door it opens settle in
// one frame (`MAX_ROUNDS`).

import type {Actor} from './Actor';
import type {GameEvent, WorldEventHandler} from './types';
import type {World} from './World';

/** What holds a screen's own handlers: one screen on the stack. */
export interface EventHolder {
  handlersFor(event: GameEvent): readonly WorldEventHandler[];
  /** Whether it is still on the stack; a screen taken off hears nothing. */
  readonly live: boolean;
}

interface QueuedEvent {
  event: GameEvent;
  /** Absent for a world event — there is nobody it happened to. */
  actor?: Actor;
  /** A screen's own event, heard by that screen and nothing else. */
  holder?: EventHolder;
  /**
   * What the event carries, one per value its signature names.
   *
   * A LIST, because an event's signature is a list: `define event ⟨damaged
   * by⟩ ⟨who⟩ ⟨how much⟩` is about two things, and an event that carried one
   * made its author pick which one to lose (specs/EVENT_VALUES_PLAN.md).
   * Empty for an event that carries nothing, one long for every event the
   * rule library raises today.
   */
  values: readonly unknown[];
}

/**
 * How many rounds of handlers one frame runs: plenty for a chain of things
 * causing things, and few enough that a loop of them is caught at once.
 */
export const MAX_ROUNDS = 16;

export class EventQueue {
  private pending: QueuedEvent[] = [];

  enqueue(
    event: GameEvent,
    actor: Actor | undefined,
    ...values: readonly unknown[]
  ): void {
    this.pending.push({event, actor, values});
  }

  /** Queue a screen's own event, for that screen's handlers alone. */
  enqueueTo(
    holder: EventHolder,
    event: GameEvent,
    ...values: readonly unknown[]
  ): void {
    this.pending.push({event, holder, values});
  }

  size(): number {
    return this.pending.length;
  }

  /**
   * Dispatch every queued event to whatever elected to handle it — the actor
   * it happened to, or the world when it happened to nobody in particular —
   * and then whatever those handlers raised, round after round, until nothing
   * is left: a chain of handlers finishes in the frame it began.
   *
   * BOUNDED, at `MAX_ROUNDS`. Two handlers that raise each other would
   * otherwise never let the frame end; what is still queued then waits for
   * the next tick, and the console says which events were going round.
   */
  flush(world: World): void {
    for (let round = 0; this.pending.length > 0; round++) {
      if (round === MAX_ROUNDS) {
        const going = [
          ...new Set(this.pending.map(one => one.event.name ?? one.event.id)),
        ];
        console.warn(
          `Events kept raising each other for ${MAX_ROUNDS} rounds in one frame; ` +
            `the rest wait for the next: ${going.join(', ')}.`,
        );
        return;
      }
      this.dispatch(world);
    }
  }

  /** One round: what is queued now, in order. What it raises is the next. */
  private dispatch(world: World): void {
    const batch = this.pending;
    this.pending = [];
    for (const {event, actor, holder, values} of batch) {
      world.countRun('event', event, actor, values);
      if (holder) {
        if (holder.live) {
          for (const handler of holder.handlersFor(event)) {
            handler(world, ...values);
          }
        }
        continue;
      }
      if (!actor) {
        // A world event: the world holds the handlers, and there is no subject
        // to pass. One dispatch, however many actors are in the world.
        for (const handler of world.handlersFor(event)) {
          handler(world, ...values);
        }
        continue;
      }
      // With the subject IN HAND while its handlers run, so a spawn lands in
      // its space and a query about the scene is about its scene
      // (`World.withActor`).
      for (const handler of actor.handlersFor(event)) {
        world.withActor(actor, () => handler(world, actor, ...values));
      }
      // …and a screen's code that hears it about the actor's kind.
      for (const handler of world.subjectHandlersFor(event, actor)) {
        world.withActor(actor, () => handler(world, actor, ...values));
      }
    }
  }
}
