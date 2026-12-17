// A Trait is applied to an Actor and determines how it interacts with the World
// (GLOSSARY.md). It is created by `RuleBuilder.addTrait`, then described in place
// — `requires`, `addProperty`, `addAction`, `addQuery` — and frozen when the
// owning rule is built. The object the builder returns and `rule.traits.<id>`
// are the same reference, so a learner can export and reuse either.

import type {Actor} from './Actor';
import type {
  ActionParam,
  ActorAction,
  EventHandler,
  GameEvent,
  Property,
  PropertyType,
  Query,
} from './types';

function frozenError(id: string): never {
  throw new Error(`Trait '${id}' is already built and cannot be modified`);
}

/** A trait's identity: two rules may each declare a trait of the same name. */
export const traitKey = (trait: Trait): string => `${trait.ruleId}#${trait.id}`;

export class Trait {
  readonly id: string;
  readonly name: string;
  /** What it does, in its author's words — the scene editor's note on it. */
  readonly description?: string;
  /** The Rule that declared this trait (property/action ownership). */
  readonly ruleId: string;
  readonly properties: Record<string, Property> = {};
  readonly actions: Record<string, ActorAction> = {};
  readonly queries: Record<string, Query> = {};
  requiredTraits: Trait[] = [];
  /** What the one wearing this does when an event happens to it. */
  private readonly reactions: Array<[GameEvent, EventHandler]> = [];
  private frozen = false;

  constructor(
    opts: {id: string; name: string; description?: string},
    ruleId: string,
  ) {
    this.id = opts.id;
    this.name = opts.name;
    if (opts.description) {
      this.description = opts.description;
    }
    this.ruleId = ruleId;
  }

  /** Declare traits this one depends on; applying it applies them too. */
  requires(traits: Trait[]): this {
    if (this.frozen) {
      frozenError(this.id);
    }
    this.requiredTraits = [...this.requiredTraits, ...traits];
    return this;
  }

  /** Add an actor-scoped property with a default value. */
  addProperty<T>(
    id: string,
    type: PropertyType,
    defaultValue: T,
    opts: {
      readonly?: boolean;
      name?: string;
      unit?: 'percent';
      path?: {loops?: string};
    } = {},
  ): Property<T> {
    if (this.frozen) {
      frozenError(this.id);
    }
    const property: Property<T> = {
      id,
      type,
      default: defaultValue,
      readonly: opts.readonly ?? false,
      name: opts.name,
      ...(opts.unit ? {unit: opts.unit} : {}),
      ...(opts.path ? {path: {...opts.path}} : {}),
      scope: 'actor',
      ownerId: this.id,
    };
    this.properties[id] = property as Property;
    return property;
  }

  /** Add an actor-scoped action (a mutator that returns nothing). */
  addAction(
    id: string,
    apply: (actor: Actor, ...args: unknown[]) => void,
    opts: {name?: string; params?: readonly ActionParam[]} = {},
  ): ActorAction {
    if (this.frozen) {
      frozenError(this.id);
    }
    const action: ActorAction = {
      id,
      name: opts.name,
      ownerId: this.id,
      params: opts.params,
      apply,
    };
    this.actions[id] = action;
    return action;
  }

  /** Add an actor-scoped query (a read that returns a value). */
  addQuery<T>(
    id: string,
    evaluate: (actor: Actor, ...args: unknown[]) => T,
    opts: {
      name?: string;
      returns?: PropertyType;
      params?: readonly ActionParam[];
    } = {},
  ): Query<T> {
    if (this.frozen) {
      frozenError(this.id);
    }
    const query: Query<T> = {
      id,
      name: opts.name,
      ownerId: this.id,
      returns: opts.returns,
      params: opts.params,
      evaluate,
    };
    this.queries[id] = query as Query;
    return query;
  }

  /** Called by `RuleBuilder.build`; no further description is allowed after. */
  /**
   * React to an event raised for whatever wears this trait: a handler every
   * wearer has, as if each had written it, for as long as it wears the trait
   * (`Actor.handlersFor`).
   */
  on(event: GameEvent, handler: EventHandler): this {
    if (this.frozen) {
      frozenError(this.id);
    }
    this.reactions.push([event, handler]);
    return this;
  }

  /** This trait's reactions to `event`, in the order they were added. */
  reactionsTo(event: GameEvent): EventHandler[] {
    return this.reactions.flatMap(([on, handler]) =>
      on === event ? [handler] : [],
    );
  }

  freeze(): void {
    this.frozen = true;
  }
}
