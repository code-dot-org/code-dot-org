// The default project's `rules/solid.rule` — impenetrability, in blocks.
//
// The RESPONDING half: the Solid mark is `rules/isSolid.rule`'s, so a grid game
// has walls without this. What is here is the geometry of pushing one body out
// of another, and the step that finds the solids near each mover.

import {describe, expect, it} from 'vitest';

import {starterFile} from '../../constants';
import {resolveRuleContents} from '../../rules/ruleReference';
import {parseRuleMeta, ruleMetaToModule} from '../ruleMeta';

import {registerDefaultProjectRules} from './defaultProjectRules';

// Its `use rule`s name other rules of this project, which have to be registered
// before a module can be generated from it — the same call the editor makes.
registerDefaultProjectRules();

// Through the same resolution production uses: the starter holds a
// REFERENCE to the library's rule, not a copy of it (rules/ruleReference,
// specs/NEXT.md §2), and `projectFiles` is what resolves one everywhere
// else. What is asserted below is the rule, either way.
const source = resolveRuleContents(starterFile('solidRule').contents);
const meta = parseRuleMeta('rules/solid', source)!;
const module_ = ruleMetaToModule(meta);

describe('rules/solid.rule', () => {
  it('ships as a .rule, not a shim', () => {
    expect(starterFile('solidRule').name).toBe('solid.rule');
    expect(source).not.toContain('world-lab');
  });

  it('declares no trait: the mark it reads is Solid’s', () => {
    expect(meta.name).toBe('Solid Bodies');
    expect(meta.ability).toBe('Has Solid Bodies');
    expect(meta.traits).toEqual([]);
  });

  it('is written against Collisions and Solid, and says so', () => {
    expect(meta.requires).toEqual(['Physics', 'Collisions', 'Solid']);
    expect(module_).toContain('from "rules/collisions"');
    expect(module_).toContain('from "rules/isSolid"');
    expect(module_).not.toContain('"rules/solid"');
  });

  it('says the solid was bumped as a body arrives', () => {
    expect(source).toContain('world_emit_Solid_IsBumpedByEvent');
  });

  it('resolves one pair at a time, one axis at a time', () => {
    // The decomposition that keeps the step readable — the step loops, these do
    // the geometry for a single body against a single solid — and the split by
    // AXIS, which is what stops a jump sticking to a wall: the caller decides
    // which axis a pass resolves, rather than each pair deciding for itself.
    const [sideways, upOrDown] = meta.actions;

    expect(meta.actions).toHaveLength(2);
    expect(sideways.name).toContain('sideways');
    expect(upOrDown.name).toContain('up or down');
    for (const push of meta.actions) {
      expect(push.params.map(param => param.type)).toEqual([
        'actor',
        'actor',
        'number',
      ]);
    }
  });

  it('explains each block it defines', () => {
    // The tooltip a learner gets when they hover the block in the toolbox. A
    // member with none has a tooltip that repeats its name back at them.
    for (const member of [...meta.queries, ...meta.actions]) {
      expect(member.description, member.name).toMatch(/\w+ \w+/);
    }
  });

  it('says what a friction of 1 is worth, once, on the world', () => {
    // `friction` is the 0…1 coefficient every other tool uses, so it needs
    // something to be a fraction OF. That is a world property in gravity's own
    // units, defaulting to the same 9 — so friction 1 holds a body in an
    // ordinary world, and a heavier world raises this once instead of every
    // surface being re-tuned.
    const grip = meta.properties.find(
      property => property.id === 'grip_strength',
    );

    expect(grip?.scope).toBe('world');
    expect(grip?.type).toBe('number');
    expect(grip?.default).toBe(9);
  });

  it('takes the response as numbers on the solid, defaulting to a dead stop', () => {
    // The trampoline is bouncy and the ice is slippery — properties of the
    // SOLID, not of whatever hits it (specs/COLLISION.md), so they sit on the
    // Solid trait itself and every solid has them.
    const solid = parseRuleMeta(
      'rules/isSolid',
      resolveRuleContents(starterFile('isSolidRule').contents),
    )!;
    // Beside them, read-only, Solid Bodies' record of whom it pushed.
    const numbers = solid.properties.filter(
      property => property.ownerTraitId === 'Solid' && !property.readonly,
    );

    expect(numbers.map(property => property.id)).toEqual([
      'bounciness',
      'friction',
      'drag',
    ]);
    for (const property of numbers) {
      expect(property.type).toBe('number');
      expect(property.default).toBe(0);
      expect(property.scope).toBe('actor');
    }
  });

  it('keeps every coefficient between 0 and 1', () => {
    // Bounciness above one hands back more speed than arrived — energy from
    // nowhere, every bounce. Friction and drag above one reverse what they are
    // meant to slow. Every read goes through the clamp rather than trusting
    // whatever a learner typed into the property.
    //
    // THE MATH BLOCK, not a member of this rule's own. It declared one —
    // `⟨n⟩ kept between 0 and 1` — back when clamping was something a rule had
    // to write for itself; the general one says the same thing in the same
    // words, so the member would only be a narrower copy of it.
    expect(meta.queries.map(query => query.ref.exportName)).not.toContain(
      'KeptBetween0And1Query',
    );
    // Three coefficients on two axes, and friction is read again by the test
    // that decides whether the body is held.
    expect(
      (source.match(/math_constrain/g) ?? []).length,
    ).toBeGreaterThanOrEqual(6);
  });

  it('keeps friction and drag apart, because neither can do the other’s job', () => {
    // Friction SUBTRACTS, so it either stops a body or lets it keep gathering
    // speed — it cannot say "slide at this speed". Drag SCALES, so it settles
    // at a steady slide but can never hold anything. A wall-slide wants drag; a
    // wall-grab wants friction; ice wants neither.
    expect(source).toContain('"OP": "POWER"'); // drag scales, over the frame
    expect(source).toContain('world_query_SolidBodies_SlowedByQuery'); // friction subtracts
  });

  it('takes friction off the speed rather than scaling it', () => {
    // A scaling cannot hold a body against a constant pull: gravity ADDS a
    // fixed amount every frame and a fraction of what is there can only ever
    // balance it at some terminal speed. So friction subtracts, in gravity's
    // own units and over the frame's own length — `friction × frame`, the same
    // shape as `strength × frame`.
    const slowed = meta.queries.find(
      query => query.ref.exportName === 'SlowedByQuery',
    );

    expect(slowed?.returns).toBe('number');
    expect(slowed?.params.map(param => param.type)).toEqual([
      'number',
      'number',
    ]);
    // Once per axis.
    expect(
      (source.match(/world_query_SolidBodies_SlowedByQuery/g) ?? []).length,
    ).toBe(2);
  });

  it('puts the body back when the grip takes the whole slide', () => {
    // Velocity alone cannot pin anything: gravity adds its speed before the
    // move and friction takes it away after, so a body on a perfectly grippy
    // wall still travels one frame's worth every frame. Undoing that frame's
    // slide is what makes "grippier than gravity" mean stuck.
    expect(source).toContain('logic_ternary');
    // By the variable's NAME, not its id. An id is internal — Blockly resolves
    // by it and which string it is means nothing — and this rule is generated
    // from `scripts/rules/solid.mjs`, which derives its own.
    expect(source.match(/"name": "was"/g)?.length).toBeGreaterThan(2);
  });

  it('reads them off the solid it is pushing out of, never off the body', () => {
    // The trampoline is bouncy and the ice is slippery: both numbers belong to
    // the surface. A read that took them from the moving body would be a
    // different rule, and a different sentence.
    const readsFrom: string[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (!node || typeof node !== 'object') {
        return;
      }
      const block = node as {
        type?: string;
        inputs?: Record<string, {block?: {fields?: {VAR?: {name?: string}}}}>;
      };
      if (
        /^world_get_Solid_(Bounciness|Friction|Drag)Property$/.test(
          block.type ?? '',
        )
      ) {
        readsFrom.push(
          block.inputs?.ACTOR?.block?.fields?.VAR?.name ?? '(none)',
        );
      }
      Object.values(node as Record<string, unknown>).forEach(walk);
    };
    walk(JSON.parse(source));

    expect(readsFrom.length).toBeGreaterThanOrEqual(4);
    expect(new Set(readsFrom)).toEqual(new Set(['solid']));
  });

  it('runs after movement, before anything reacts', () => {
    const [step] = meta.steps;
    expect(step.id).toBe('resolve');
    expect(step.order.kind).toBe('phase');
    expect(step.order.phase).toBe('settle');
  });
});
