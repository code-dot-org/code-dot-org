// A way to write a stock `.rule` that is not 20KB of escaped JSON.
//
// What it is for is the rules we maintain in code: the source is a module
// here, the rule is generated, and the generated file is committed so nothing
// changes at run time. A rule is written here as the data the Rule Editor
// edits (`rules/ruleData`): its uses, properties, blocks, events and steps,
// and its traits with theirs.
//
// The point is not that the source is shorter. It is that the BLOCK TYPES ARE
// DERIVED. A property's blocks are named from its rule and its export
// (`world_get_Camera_GoalProperty`), a designed block's call is named from its
// wording, and a socket is named from its parameter — and every one of those
// was a string I guessed and checked by hand while writing the camera rules.
// Guessing a block type fails loudly; guessing a SOCKET name leaves an empty
// hole and no error at all. Here, one declaration produces both sides.

const PASCAL = id =>
  id
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(part => part[0].toUpperCase() + part.slice(1))
    .join('');

/** How `parseRuleMeta` ids a member: non-alphanumerics become underscores. */
const SLUG = text => text.replaceAll(/[^A-Za-z0-9_]/g, '_');

/** How a block type names the rule it belongs to: nothing but alphanumerics. */
const RULE_SLUG = name => name.replace(/[^A-Za-z0-9]/g, '');

/**
 * A socket's contents.
 *
 * A SHADOW is the grayed-in default a block is seeded with — deleting whatever
 * is plugged in reveals it again — where a plain block is something an author
 * put there. The two serialize differently and Blockly treats them differently,
 * so `shadow()` marks one rather than leaving it to guesswork.
 */
const value = block =>
  block && block[SHADOW] ? {shadow: bare(block)} : {block};

/** The marker itself, so it cannot collide with a block's own keys. */
const SHADOW = Symbol('shadow');

/** The block without its marker — a Symbol key is not serialized anyway, but
 *  dropping it keeps what is written and what is held the same shape. */
const bare = block => {
  const rest = {...block};
  delete rest[SHADOW];
  return rest;
};

/** Mark a value as the socket's default rather than something put there. */
export const shadow = block => ({...block, [SHADOW]: true});

/** A block, with `inputs` left off entirely when it has none — as Blockly writes it. */
const withInputs = (block, inputs) =>
  Object.keys(inputs).length ? {...block, inputs} : block;

/** The variable type a parameter of this kind binds to in the workspace. */
const VARIABLE_TYPE = type =>
  // A `kind` is a String for the same reason an enum choice is: the dropdown is
  // about what may be CHOSEN, and what the body is handed is the name of the
  // kind that was. A `scene` is the same again, holding a scene file's path.
  //
  // THE FALLBACK IS A NUMBER, so a type this does not know is bound to a
  // Number variable and the body's getter refuses to connect — which is how a
  // `scene` parameter failed the moment one existed, at workspace load and not
  // at authoring time.
  type.startsWith('enum:') ||
  type === 'string' ||
  type === 'kind' ||
  type === 'scene'
    ? 'String'
    : type === 'actor'
      ? 'Actor'
      : type === 'vector' || type === 'point'
        ? 'Vector'
        : type === 'boolean'
          ? 'Boolean'
          : 'Number';

// ── Expressions ──────────────────────────────────────────────────────────────

export const n = num => ({type: 'math_number', fields: {NUM: num}});

const arith = (op, a, b) => ({
  type: 'math_arithmetic',
  fields: {OP: op},
  inputs: {A: value(a), B: value(b)},
});
export const add = (a, b) => arith('ADD', a, b);
export const minus = (a, b) => arith('MINUS', a, b);
export const times = (a, b) => arith('MULTIPLY', a, b);
export const over = (a, b) => arith('DIVIDE', a, b);
export const power = (a, b) => arith('POWER', a, b);

/**
 * `sign of ⟨n⟩` — 1 when it is zero or more, -1 when it is less.
 *
 * Three rules wrote this out by hand: a local set to 1, an `if` below zero
 * setting it to -1, and the local read a few times. It is one block now
 * (`blockly/domainBlocks.worldSign`), and zero counts as positive there for
 * the reason it has to: a factor of zero is a rule that stops working the
 * moment a value settles exactly on the line.
 */
export const signOf = a => ({
  type: 'world_sign',
  inputs: {NUM: value(a)},
});

/**
 * `⟨n⟩ kept between ⟨low⟩ and ⟨high⟩` — Blockly's clamp, in this lab's words.
 *
 * Two rules wrote this one out as well, and had independently agreed on the
 * wording, which is why the block wears it (`blockly/colorMessages`).
 */
export const keptBetween = (a, low, high) => ({
  type: 'math_constrain',
  inputs: {VALUE: value(a), LOW: value(low), HIGH: value(high)},
});

/**
 * `remainder of <a> ÷ <b>` — Blockly's own modulo block.
 *
 * Not one of `math_arithmetic`'s operators, which is why it is separate: it is
 * a block of its own with its own two sockets.
 */
export const remainder = (a, b) => ({
  type: 'math_modulo',
  inputs: {DIVIDEND: value(a), DIVISOR: value(b)},
});

const compare = (op, a, b) => ({
  type: 'logic_compare',
  fields: {OP: op},
  inputs: {A: value(a), B: value(b)},
});
export const lessThan = (a, b) => compare('LT', a, b);
export const moreThan = (a, b) => compare('GT', a, b);

export const thisCamera = () => ({type: 'world_this_camera'});
export const thisActor = () => ({type: 'world_this_actor'});
export const frameTime = () => ({type: 'world_step_delta'});
/** The world's clock in seconds — what a delay or a cooldown measures against. */
export const time = () => ({type: 'world_time'});
export const sceneSize = () => ({type: 'world_scene_size'});
export const viewSize = () => ({type: 'world_view_size'});

export const axisOf = (which, vector) => ({
  type: 'world_vector_component',
  fields: {COMPONENT: which},
  inputs: {VEC: value(vector)},
});

/** `vector x ⟨…⟩ y ⟨…⟩` — two numbers made into one value. */
export const vectorOf = (x, y) => ({
  type: 'world_vector_of',
  inputs: {X: value(x), Y: value(y)},
});

export const anyOf = list => ({
  type: 'world_any_actors',
  inputs: {LIST: value(list)},
});

/** `<list> in this space` — only those in the space of the thing in hand. */
export const inThisSpace = list => ({
  type: 'world_in_this_space',
  inputs: {SOURCE: value(list)},
});

/** `how many actors in <list>`. */
export const countOf = list => ({
  type: 'world_count_actors',
  inputs: {ACTOR: value(list)},
});

export const give = v => ({type: 'world_return', inputs: {VALUE: value(v)}});

/** How many characters `words` has. */
export const textLength = words => ({
  type: 'text_length',
  inputs: {VALUE: value(words)},
});

/**
 * The first `count` characters of `words`.
 *
 * Blockly's own substring block, pinned to the one shape a world has a use for
 * — from the start, to a count — so a rule says "the first n letters" rather
 * than choosing two ends and two directions every time.
 *
 * `AT1` is 1-based, which is Blockly's convention and not ours: character one
 * is the first. A count of zero gives the empty string, which is what a line
 * nobody has begun reading should look like.
 */
export const firstCharacters = (words, count) => ({
  type: 'text_getSubstring',
  fields: {WHERE1: 'FROM_START', WHERE2: 'FROM_START'},
  inputs: {STRING: value(words), AT1: value(n(1)), AT2: value(count)},
});

export const note = text => ({type: 'world_comment', fields: {TEXT: text}});

/**
 * `doc` — a paragraph of documentation, drawn as markdown.
 *
 * A `note` is one line and is shown as typed, so a sentence longer than one
 * became three notes and read as three. This is the paragraph itself: headings,
 * lists and emphasis, laid out as prose on the block (`FieldMarkdown`).
 *
 * It changes nothing about what runs — the generator writes it out as `//`
 * lines, exactly as a note is written out.
 */
export const doc = markdown => ({
  type: 'world_doc',
  fields: {DOC: markdown},
});

/** `last of <list>` — the end a stack is read from. */
export const lastOf = list => ({
  type: 'world_list_last',
  inputs: {LIST: value(list)},
});

/** `item <n> of <list>`, one-based. */
export const itemOf = (list, index) => ({
  type: 'world_list_item',
  inputs: {N: value(index), LIST: value(list)},
});

/** `an empty list` — what a list is set back to. */
export const emptyList = () => ({type: 'lists_create_empty'});

/** `no actors` — a group with nobody in it. */
export const noActors = () => ({type: 'world_no_actors'});

/** `how many in <list>`. */
export const countIn = list => ({
  type: 'lists_length',
  inputs: {VALUE: value(list)},
});

/**
 * `kind of <actor>` — which kind a thing is, as a name.
 *
 * What a rule compares a `kind` parameter against. `is a <Coin>` is the
 * question a PROJECT asks and one a rule cannot: that block's dropdown names
 * the project's own kinds, and a rule has never seen them.
 */
export const kindOf = subject => ({
  type: 'world_kind_of',
  inputs: {ACTOR: value(subject)},
});

export const yes = () => ({type: 'logic_boolean', fields: {BOOL: 'TRUE'}});
export const no = () => ({type: 'logic_boolean', fields: {BOOL: 'FALSE'}});
export const not = a => ({type: 'logic_negate', inputs: {BOOL: value(a)}});
const logic = (op, a, b) => ({
  type: 'logic_operation',
  fields: {OP: op},
  inputs: {A: value(a), B: value(b)},
});
export const both = (a, b) => logic('AND', a, b);
export const either = (a, b) => logic('OR', a, b);
export const equals = (a, b) => compare('EQ', a, b);
export const atLeast = (a, b) => compare('GTE', a, b);
export const atMost = (a, b) => compare('LTE', a, b);

/** `<test> ? <then> : <otherwise>` — a value, where `when` is a statement. */
export const pick = (test, then, otherwise) => ({
  type: 'logic_ternary',
  inputs: {IF: value(test), THEN: value(then), ELSE: value(otherwise)},
});

const single = (op, a) => ({
  type: 'math_single',
  fields: {OP: op},
  inputs: {NUM: value(a)},
});
export const absolute = a => single('ABS', a);

/**
 * `sin ⟨n⟩` and `cos ⟨n⟩`, in DEGREES — which is what every angle in this lab
 * is, so nothing has to convert (`math_trig` takes degrees too).
 */
const trig = (op, a) => ({
  type: 'math_trig',
  fields: {OP: op},
  inputs: {NUM: value(a)},
});
export const sine = a => trig('SIN', a);
export const cosine = a => trig('COS', a);

export const negated = a => single('NEG', a);
export const root = a => single('ROOT', a);

/** `<a> <plus|minus|toward…> <b>` on whole vectors. */
const vectorOp = (method, a, b) => ({
  type: 'world_vector_math',
  fields: {OP: method},
  inputs: {A: value(a), B: value(b)},
});
export const vectorPlus = (a, b) => vectorOp('ADD', a, b);
export const vectorMinus = (a, b) => vectorOp('SUBTRACT', a, b);
export const vectorTimes = (a, b) => vectorOp('MULTIPLY', a, b);
export const vectorOver = (a, b) => vectorOp('DIVIDE', a, b);

/** `length of <v>` — how long a vector is. */
export const vectorLength = v => ({
  type: 'world_vector_length',
  inputs: {VECTOR: value(v)},
});

/** `direction of <v>` — which way it points, in degrees (0 right, 90 down). */
export const vectorDirection = v => ({
  type: 'world_vector_direction',
  inputs: {VECTOR: value(v)},
});

/** `<length> in direction <degrees>°` — the inverse of the two above. */
export const vectorFromAngle = (length, degrees) => ({
  type: 'world_vector_from_angle',
  inputs: {LENGTH: value(length), DEGREES: value(degrees)},
});

export const rotated = (v, degrees) => ({
  type: 'world_vector_rotate',
  inputs: {VECTOR: value(v), DEGREES: value(degrees)},
});

export const vector = (x, y) => ({
  type: 'world_vector_of',
  inputs: {X: value(x), Y: value(y)},
});

/**
 * One choice of an enum, as a VALUE — `⟨tab ▾⟩` (specs/ENUMS.md).
 *
 * The block an enum-typed socket carries as its shadow, written out so a rule
 * can compare against one. `keyDown` below takes a key as a FIELD, which is
 * how a rule asks whether one is held; this is how a rule asks whether the key
 * it was just handed is that one.
 */
export const choice = (ref, option) => ({
  type: `world_choice_${ref.replace(/[^A-Za-z0-9]+/g, '_')}`,
  fields: {VALUE: option},
});

export const keyDown = key => ({
  type: 'world_is_key_down',
  fields: {KEY: key},
});

/** `capture the <key> key` — ask the browser to leave it to the game. */
export const captureKey = key => ({
  type: 'world_capture_key',
  fields: {KEY: key},
});

/** `wheel turned` — how far the wheel moved this frame, in pixels. */
export const wheelTurned = () => ({type: 'world_wheel_turned'});

/** `use the wheel <yes|no>` — whether the page's own scroll is suppressed. */
export const useWheel = wanted => ({
  type: 'world_use_wheel',
  inputs: {VALUE: value(wanted)},
});

/** `release the <key> key` — hand it back. */
export const releaseKey = key => ({
  type: 'world_release_key',
  fields: {KEY: key},
});

/** `the game just got the keyboard` — true for the frame it arrived. */
export const keyboardArrived = () => ({type: 'world_keyboard_arrived'});

export const pixelsPerUnit = () => ({type: 'world_pixels_per_unit'});

/** Where the pointer is, as a place in the world (`World.mousePosition`). */
export const mousePosition = () => ({type: 'world_mouse_position'});

/**
 * `<subject> can be reached` — false while something modal covers it.
 *
 * Every rule that DELIVERS input asks this, and the three that do are the
 * three that had to be edited for it: the pointer's hit test, the keyboard's
 * trait walk and the tab route (specs/MODALITY_PLAN.md).
 */
export const canBeReached = subject => ({
  type: 'world_can_reach',
  inputs: {ACTOR: value(subject)},
});

/**
 * `<by> can use the action key on <on>` — for this frame, so the game can
 * show the key (`World.offerAction`). Said every frame it is true.
 */
export const offerAction = (by, on) => ({
  type: 'world_offer_action',
  inputs: {ACTOR: value(by), ON: value(on)},
});

/**
 * `<subject> shows at the pointer` — false where a Scroll View carrying it
 * has it outside its window (`World.showsAtPointer`).
 */
export const showsAtPointer = subject => ({
  type: 'world_shows_at_pointer',
  inputs: {ACTOR: value(subject)},
});

/** `<subject> has trait <Rule#Trait>`. */
/** `add <actor> to <list>` — the list is a VARIABLE, named in a field. */
export const pushActor = (list, actor) => ({
  type: 'world_push_actor',
  fields: {LIST: {...list.field, type: list.type}},
  inputs: {ACTOR: value(actor)},
});

/** `age of <subject>` — seconds since it was placed in the world. */
export const age = subject => ({
  type: 'world_actor_age',
  inputs: {ACTOR: value(subject)},
});

/** `remove actor <subject>` — gone at the end of this tick, not mid-frame. */
export const removeActor = subject => ({
  type: 'world_remove_actor',
  inputs: {ACTOR: value(subject)},
});

/** `empty <list>`. */
export const clearActors = list => ({
  type: 'world_clear_actors',
  fields: {LIST: {...list.field, type: list.type}},
});

/** `<actor> is in <list>` — membership in a set of actors. */
export const isIn = (actor, list) => ({
  type: 'world_is_in_actors',
  inputs: {ACTOR: value(actor), LIST: value(list)},
});

export const hasTrait = (subject, traitRef) => ({
  type: 'world_has_trait',
  fields: {TRAIT: traitRef},
  inputs: {ACTOR: value(subject)},
});

/** Chain statements through `next`, the way a body hangs together. */
const chain = blocks =>
  blocks
    .filter(Boolean)
    .reduceRight(
      (next, block) => ({...block, ...(next ? {next: {block: next}} : {})}),
      undefined,
    );

/**
 * `when <test> do <…>`, with any number of further tests and an optional else.
 *
 * Blockly counts the extra branches in `extraState`; getting that wrong loads a
 * block with sockets nothing is plugged into, so it is counted here rather than
 * written down.
 */
export const when = (branches, otherwise) => {
  const inputs = {};
  branches.forEach(([test, body], i) => {
    inputs[`IF${i}`] = value(test);
    inputs[`DO${i}`] = value(chain(body));
  });
  if (otherwise) {
    inputs.ELSE = value(chain(otherwise));
  }
  // Blockly's own shape for this mutator: how many extra tests, and whether
  // there is an else. Both are written when there is an else, even a zero.
  const extra = {};
  if (branches.length > 1 || otherwise) {
    extra.elseIfCount = branches.length - 1;
  }
  if (otherwise) {
    extra.hasElse = true;
  }
  return {
    type: 'controls_if',
    ...(Object.keys(extra).length ? {extraState: extra} : {}),
    inputs,
  };
};

/**
 * A local variable: the getter, the setter, and the field a loop binds it in.
 *
 * Made through `rule.local` rather than on its own, because a workspace has to
 * DECLARE its variables as well as use them — a block referring to one that is
 * not in the scene loads with an empty field.
 *
 * Blockly resolves a variable by ID and treats the name on a block as a hint,
 * so both live here — the committed `cameraConfined` had the two disagreeing,
 * which showed up nowhere because the scene won.
 */
/** The `let` block that DECLARES each flavour, by the variable type it binds. */
const LET_BLOCK = {
  Number: 'world_let_number',
  String: 'world_let_word',
  Boolean: 'world_let_boolean',
  Vector: 'world_let_vector',
  Actor: 'world_let_actor',
  List: 'world_let_list',
};

function makeLocal(id, name, type) {
  const field = {id, name};
  return {
    id,
    name,
    type,
    field,
    get: () => ({type: `variables_get_${type}`, fields: {VAR: field}}),
    set: v => ({
      type: `variables_set_${type}`,
      fields: {VAR: field},
      inputs: {VALUE: value(v)},
    }),
    /**
     * `let <name> be <v>` — the row that MAKES the name, rather than one that
     * writes a name from somewhere else.
     *
     * Every working value in this library used to be a `set`, and a `set` does
     * not declare anything: Blockly hoists an undeclared name to module scope,
     * so a rule's scratch value was a `var` shared by every body in the file.
     * Nothing had gone wrong — a body runs to completion and nothing re-enters
     * — but it was not a thing a learner could BUILD. A getter only offers the
     * names in scope (`blockly/variableScope`), and nothing put one there, so
     * a rule read a name its own dropdown would not have offered.
     *
     * The first write becomes this and the rest stay `set`. Where the first
     * write is inside an `if` and the reads are outside it, the `let` is
     * hoisted to the top of the body with a starting value instead — a scope
     * has to cover its readers, and a declaration buried in a branch does not.
     *
     * The FIELD IS THE BARE ID, not the `{id, name}` a getter's field takes:
     * `let`'s name field is a text box over a variable and stores what it
     * points at (`blockly/fields/variableName`), where `field_variable`
     * stores a whole model.
     */
    let: v => {
      const block = LET_BLOCK[type];
      if (!block) {
        throw new Error(`no \`let\` block declares a ${type} (${name})`);
      }
      return {
        type: block,
        fields: {VAR: id},
        // NOTHING TO START FROM is a real answer, and the only one an actor has:
        // there is no literal actor to seed a socket with, so the name is made
        // holding nobody and the rows below fill it in.
        ...(v === undefined ? {} : {inputs: {VALUE: value(v)}}),
      };
    },
  };
}

/**
 * `the actors <var> in <list> where <test>` — a filtered list, as a value.
 *
 * The loop's `where` used to live on the loop. It is a value of its own now
 * (specs/ACTOR_LISTS.md), so a rule that walks only some of a list walks a list
 * that is only some of it.
 */
export const filter = (variable, {from, where}) => ({
  type: 'world_filter_actors',
  fields: {VAR: variable.field},
  inputs: {
    ...(from ? {SOURCE: value(from)} : {}),
    WHERE: value(where),
  },
});

/**
 * `all actors with trait <T>` — the filter this library writes more than every
 * other put together.
 *
 * Ten of the eighteen filtered loops here tested exactly this, and the engine
 * has answered it since before there were lists (`ActorCollection.with`). Said
 * with the general filter it costs a nesting and a second variable field
 * showing the same name; said with this the loop is SHORTER than the
 * `for each … where` it replaces.
 */
export const allWithTrait = traitRef => ({
  type: 'world_actors_with_trait',
  fields: {TRAIT: traitRef},
});

/** `the actor <var> in <list> with the <least|most> <key>`. */
export const extremeActor = (variable, {from, end = 'least', key}) => ({
  type: 'world_extreme_actor',
  fields: {VAR: variable.field, END: end},
  inputs: {
    ...(from ? {SOURCE: value(from)} : {}),
    KEY: value(key),
  },
});

/**
 * `the actors <var> in <list> ordered by <key>` — a sorted list, as a value.
 *
 * STABLE, which is the whole reason to reach for it here: actors the key
 * cannot tell apart keep the order they were added in. A `tab order` everybody
 * leaves at zero therefore reads as placement order rather than as a tie
 * nothing breaks (`core/actorValue.ordered`).
 */
export const orderedActors = (variable, {from, key, end = 'least'}) => ({
  type: 'world_ordered_actors',
  fields: {VAR: variable.field, END: end},
  inputs: {
    ...(from ? {SOURCE: value(from)} : {}),
    KEY: value(key),
  },
});

/**
 * `the actors with <trait> within <distance> of <place>` — asked of the WORLD.
 *
 * The indexed question (`core/spatialIndex`), and the one a search has to use:
 * `filter` over `all actors` measures every one of them, and a flood asking
 * four hundred times in a row cannot afford that.
 */
export const withTraitNear = (traitRef, distance, place) => ({
  type: 'world_near_place_trait',
  fields: {TRAIT: traitRef},
  inputs: {DISTANCE: value(distance), PLACE: value(place)},
});

/** `repeat <times> do <body>` — a bounded loop, since there is no `while`. */
export const repeatTimes = (times, body) => ({
  type: 'controls_repeat_ext',
  inputs: {TIMES: value(times), DO: value(chain(body))},
});

/** `for each place <var> in <list> do <body>`. */
export const forEachPlace = (variable, {from, body}) => ({
  type: 'world_for_each_place',
  fields: {VAR: variable.field},
  inputs: {LIST: value(from), DO: value(chain(body))},
});

/**
 * `make a list of <…>` — the growable literal, with its mutator set.
 *
 * Blockly counts the sockets in `extraState`; getting that wrong loads a block
 * with inputs nothing is plugged into, which is the same trap `when` documents
 * for its extra branches.
 */
export const makeList = items => ({
  type: 'lists_create_with',
  extraState: {itemCount: items.length},
  inputs: Object.fromEntries(
    items.map((item, index) => [`ADD${index}`, value(item)]),
  ),
});

/** `stop the loop` — out of the innermost one, and on with what follows it. */
export const stopLoop = () => ({
  type: 'controls_flow_statements',
  fields: {FLOW: 'BREAK'},
});

/** `add <item> to <list>` — a list VARIABLE, at the back. */
export const addToList = (item, list) => ({
  type: 'world_list_add',
  fields: {LIST: list.field},
  inputs: {ITEM: value(item)},
});

/** `take the first off <list>` — the front, removed and handed back. */
export const takeFirstOf = list => ({
  type: 'world_list_take_first',
  fields: {LIST: list.field},
});

/** `empty <list>`. */
export const emptyOut = list => ({
  type: 'world_list_empty',
  fields: {LIST: list.field},
});

/** `<list> has <item>` — a lookup, not a walk (`core/lists`). */
export const listHolds = (list, item) => ({
  type: 'world_list_has',
  inputs: {LIST: value(list), ITEM: value(item)},
});

/** `first actor in <list>`. */
export const firstActor = from => ({
  type: 'world_first_actor',
  inputs: {...(from ? {SOURCE: value(from)} : {})},
});

/** `<a> is <b>` — whether two actor values are the same actor. */
export const sameActor = (a, b) => ({
  type: 'world_same_actor',
  inputs: {A: value(a), B: value(b)},
});

/** `any actor in <list>` — one of them, picked afresh each time. */
export const anyActor = from => ({
  type: 'world_any_actor',
  inputs: {...(from ? {SOURCE: value(from)} : {})},
});

/** `for each actor <var> in <list> do <…>`. */
export const forEach = (variable, {from, body, ...rest}) => {
  // The loop took a `where` until the filter became a value of its own. A
  // leftover one would be dropped in silence and the body would run over
  // everything, so it is an error rather than a quiet change of meaning.
  const left = Object.keys(rest);
  if (left.length) {
    throw new Error(
      `forEach no longer takes ${left.join(', ')} — wrap the source in ` +
        `filter(variable, {from, where}) or allWithTrait(ref)`,
    );
  }
  return {
    type: 'world_for_each',
    fields: {VAR: variable.field},
    inputs: {
      ...(from ? {SOURCE: value(from)} : {}),
      DO: value(chain(body)),
    },
  };
};

/** `for each newly <pressed|released> key <var> do <…>`. */
export const forEachKey = (edge, variable, body) => ({
  type: 'world_for_each_key',
  fields: {EDGE: edge, VAR: variable.field},
  inputs: {DO: value(chain(body))},
});

/** `for each character typed <var> do <…>` — what was typed this frame. */
export const forEachTyped = (variable, body) => ({
  type: 'world_for_each_typed',
  fields: {VAR: variable.field},
  inputs: {DO: value(chain(body))},
});

/** `for each newly <pressed|released> mouse button <var> do <…>`. */
export const forEachButton = (edge, variable, body) => ({
  type: 'world_for_each_button',
  fields: {EDGE: edge, VAR: variable.field},
  inputs: {DO: value(chain(body))},
});

// ── Members ──────────────────────────────────────────────────────────────────

/** A parameter of a designed block: a socket, named from the parameter. */
/**
 * A value an event or block carries. An actor one may say which trait it
 * wears, `{wears: CanBeCollected}`, so its dropdown offers only those kinds.
 */
export const param = (name, type = 'number', {wears} = {}) => ({
  kind: 'param',
  name,
  type,
  ...(wears ? {wears} : {}),
});

/**
 * A property, and the blocks that read and write it.
 *
 * `point` is two axes: its getter picks one with a dropdown and its setter takes
 * both. Everything else is a single value.
 */
/** The types whose default is an empty list, whatever anyone writes down. */
const EMPTY_BY_NATURE = new Set([
  'actor',
  'actors',
  'numbers',
  'words',
  'vectors',
  'points',
]);

function property(
  ruleName,
  traitId,
  {name, type, value: initial, readonly, simple, words, path},
) {
  const exportName = `${PASCAL(name)}Property`;
  const key = `${RULE_SLUG(ruleName)}_${exportName}`;
  // A world property belongs to the rule and has nobody to name, so its blocks
  // take no subject socket; everything else says whose it is.
  const scoped = traitId !== undefined;
  const subject = who => (scoped ? {ACTOR: value(who)} : {});
  const self = {
    name,
    type,
    traitId,
    declaration: {
      name,
      type,
      access: readonly ? 'readonly' : 'writable',
      // A vector is one value holding both axes, the same `{x, y}` its own
      // `world_vector` literal saves; a point is two numbers, the same two its
      // setter takes. An actor property and the list types have no default:
      // they start empty whatever is written down. Everything else is one
      // value, as text.
      ...(EMPTY_BY_NATURE.has(type)
        ? {}
        : type === 'vector'
          ? {value: {x: initial?.x ?? 0, y: initial?.y ?? 0}}
          : type === 'point'
            ? {value: initial?.x ?? 0, valueY: initial?.y ?? 0}
            : {value: String(initial ?? '')}),
      // Offered in a starter level's drawers, and the words a learner picks
      // its value by there and on the card (specs/STARTER_MODE_PLAN.md).
      // After the value, where reading the rule back puts them.
      ...(simple ? {simple: true} : {}),
      ...(words ? {words} : {}),
      // Drawn in the scene editor from the actor, and closed back to it when
      // the boolean it names is on.
      ...(path ? {path} : {}),
    },
    /** `get <name> of <subject>` — for everything but a point. */
    of: who => withInputs({type: `world_get_${key}`}, {...subject(who)}),
    /** `get <name> <x|y> of <subject>` — a point reports one axis. */
    axis: (which, who) =>
      withInputs(
        {type: `world_get_${key}`, fields: {COMPONENT: which}},
        {...subject(who)},
      ),
    set: (...args) => {
      const who = scoped ? args.shift() : undefined;
      return {
        type: `world_set_${key}`,
        inputs:
          type === 'point'
            ? {...subject(who), X: value(args[0]), Y: value(args[1])}
            : {...subject(who), VALUE: value(args[0])},
      };
    },
  };
  self.x = who => self.axis('x', who);
  self.y = who => self.axis('y', who);
  if (
    type === 'numbers' ||
    type === 'words' ||
    type === 'vectors' ||
    type === 'points'
  ) {
    /** `add <value> to <name> of <subject>`. */
    self.push = (...args) => {
      const who = scoped ? args.shift() : undefined;
      return {
        type: `world_push_${key}`,
        inputs: {...subject(who), ITEM: value(args[0])},
      };
    };
    /** `take the last off <name> of <subject>` — the pop of a stack. */
    self.takeLast = (...args) => {
      const who = scoped ? args.shift() : undefined;
      return withInputs({type: `world_drop_${key}`}, {...subject(who)});
    };
  }
  if (type === 'actors') {
    /** `add <actor> to <name> of <subject>` — only a LIST has these. */
    self.push = (...args) => {
      const who = scoped ? args.shift() : undefined;
      return {
        type: `world_push_${key}`,
        inputs: {...subject(who), ITEM: value(args[0])},
      };
    };
    /** `remove <actor> from <name> of <subject>`. */
    self.drop = (...args) => {
      const who = scoped ? args.shift() : undefined;
      return {
        type: `world_drop_${key}`,
        inputs: {...subject(who), ITEM: value(args[0])},
      };
    };
  }
  return self;
}

/**
 * Declare a designed block, and hand back the call that uses it.
 *
 * Reporting something makes it a QUERY and reporting nothing makes it an
 * ACTION, which is the same distinction `world_rule_block`'s RETURNS field
 * makes — and it decides the call block's type, so it is read here rather than
 * written down twice.
 */
function declareBlock(ruleSlug, into, variables, spec, scoped) {
  const {returns = 'number', description, say, body, simple} = spec;
  const params = say.filter(part => typeof part !== 'string');
  const refs = {};
  params.forEach(part => {
    const id = `${ruleSlug}_${SLUG(part.name)}`;
    const type = VARIABLE_TYPE(part.type);
    if (!variables.some(v => v.id === id)) {
      variables.push({id, name: part.name, type});
    }
    refs[part.name] = makeLocal(id, part.name, type);
  });
  const wording = say
    .filter(part => typeof part === 'string')
    .join(' ')
    .trim();
  const reports = returns && returns !== 'none';
  const exportName = `${PASCAL(wording)}${reports ? 'Query' : 'Action'}`;

  const does = chain(body(refs));
  into.push({
    member: {
      kind: 'block',
      parts: say.map(part =>
        typeof part === 'string'
          ? {kind: 'label', text: part}
          : {
              kind: 'param',
              type: part.type,
              var: `${ruleSlug}_${SLUG(part.name)}`,
              name: part.name,
              ...(part.wears ? {wears: part.wears} : {}),
            },
      ),
      ...(description ? {description} : {}),
      ...(reports ? {returns} : {}),
      ...(does ? {body: does} : {}),
      ...(simple ? {simple: true} : {}),
    },
  });

  /**
   * Calling it: sockets are named from the parameters, uppercased — EXCEPT a
   * lone argument to an action, which keeps the default `VALUE`.
   *
   * That exception is `defineActionBlock`'s (`labeled = params.length > 1`),
   * made so the built-in single-argument actions kept the sockets they always
   * had. Two places therefore have to agree about one name, and they did not:
   * Health's `take ⟨amount⟩ damage` was emitted with an `AMOUNT` socket the
   * block does not have, so the rule failed to load with "missing a(n) AMOUNT"
   * — which no test saw, because nothing in the suite ran a rule.
   *
   * A query always uses its parameter names, however many it has.
   */
  const kind = reports ? 'query' : 'do';
  const socketOf = part =>
    !reports && params.length === 1 ? 'VALUE' : part.name.toUpperCase();
  return (args = {}, subject) => ({
    type: `world_${kind}_${ruleSlug}_${exportName}`,
    inputs: {
      ...Object.fromEntries(
        params.map(part => [socketOf(part), value(args[part.name])]),
      ),
      ...(scoped && subject !== undefined ? {ACTOR: value(subject)} : {}),
    },
  });
}

/**
 * Declare an event and hand back the block that raises it.
 *
 * The emit's type is built from the event's wording, exactly as the hat's is —
 * one declaration, so raising an event a rule declares needs no string.
 */
function declareEvent(rule, ruleSlug, into, say, scope, variables, opts = {}) {
  // AS MANY VALUES AS THE SIGNATURE NAMES. This used to refuse a second value
  // that was not a set of choices, because the transport was a single
  // `eventValue` and a second name would have been a second name for the same
  // thing. The queue carries a list now and a handler reads each value by the
  // name its author gave it (specs/EVENT_VALUES_PLAN.md), so there is nothing
  // left to refuse.
  const parts = say.map(part => {
    if (typeof part === 'string') {
      return {kind: 'label', text: part};
    }
    // Its parameter is a workspace variable like any other, and two events
    // naming the same one share it — which is what `rules/input` does, its
    // trait's events carrying the same key as the world's.
    const id = `${ruleSlug}_${SLUG(part.name)}`;
    if (!variables.some(v => v.id === id)) {
      variables.push({id, name: part.name, type: VARIABLE_TYPE(part.type)});
    }
    return {
      kind: 'param',
      type: part.type,
      var: id,
      ...(part.wears ? {wears: part.wears} : {}),
    };
  });
  into.push({
    member: {
      kind: 'event',
      parts,
      ...(opts.simple ? {simple: true} : {}),
      // What a handler calls the actor it happened to; a world's has none.
      ...(scope !== 'world' && opts.subject ? {subject: opts.subject} : {}),
    },
  });
  const wording = say
    .filter(part => typeof part === 'string')
    .join(' ')
    .trim();
  const exportName = `${PASCAL(wording)}Event`;
  const params = say.filter(part => typeof part !== 'string');
  /** `emit <…>` — `for <subject>` only when the event has one. */
  return (carried = {}, subject) => ({
    type: `world_emit_${ruleSlug}_${exportName}`,
    inputs: {
      ...Object.fromEntries(
        params.map(part => [
          params.length > 1 ? part.name.toUpperCase() : 'VALUE',
          value(carried[part.name]),
        ]),
      ),
      ...(scope === 'world' ? {} : {ACTOR: value(subject)}),
    },
  });
}

// ── The rule ─────────────────────────────────────────────────────────────────

export function defineRule({name, ability, header, purpose}) {
  const ruleSlug = RULE_SLUG(name);
  // What the rule declares, in the order it was written: `{use}`,
  // `{property}`, `{member}` or `{step}`. The order decides which binding of
  // a reused variable keeps its id (`ownBindings`).
  const declared = [];
  const traits = [];
  const variables = [];

  const rule = {
    name,
    ability,
    header,

    /**
     * A variable this rule's bodies use — a loop's subject, a working value.
     *
     * Declared here so it reaches the workspace's variable map. Blockly resolves
     * one by ID and treats the name on a block as a hint, so a variable used
     * without being declared loads with nothing in its field.
     */
    local(varName, type = 'Actor') {
      const id = `${ruleSlug}_${SLUG(varName)}`;
      // Deduped: a working variable and a designed block's parameter may share
      // a name, and they are then the same variable — which is what the
      // workspace means by one ID.
      if (!variables.some(v => v.id === id)) {
        variables.push({id, name: varName, type});
      }
      return makeLocal(id, varName, type);
    },

    /** `use rule <other>` — by NAME, which is how every reference works. */
    uses(other) {
      declared.push({use: other});
      return rule;
    },

    /**
     * A block this rule adds, and the call that uses it.
     *
     * `say` is its wording: strings are labels, `param()`s are sockets. The
     * name it is filed under is the labels joined, which is also what the call
     * block's type is built from — so declaring it here is what makes calling
     * it possible without writing that string down twice.
     */
    block: spec => declareBlock(ruleSlug, declared, variables, spec, false),

    /**
     * An event, and the block that raises it.
     *
     * Declared on the RULE it is the world's — raised once, handled with no
     * actor. Declared under a trait it is that subject's.
     */
    event(say, opts) {
      return declareEvent(
        rule,
        ruleSlug,
        declared,
        say,
        'world',
        variables,
        opts,
      );
    },

    /**
     * A property of the RULE — the world's, not any subject's.
     *
     * Its blocks take no `of <…>` socket: there is nobody to name, which is
     * what world-scoped means. Gravity's direction and strength are these.
     */
    property(spec) {
      const made = property(name, undefined, spec);
      declared.push({property: made.declaration});
      return made;
    },
    number: (propName, initial, opts) =>
      rule.property({name: propName, type: 'number', value: initial, ...opts}),
    // A number said as a DIRECTION: the same value, with a dial in the socket
    // that sets it and on the `with default` slot that declares it.
    angle: (propName, initial, opts) =>
      rule.property({name: propName, type: 'angle', value: initial, ...opts}),
    point: (propName, initial, opts) =>
      rule.property({name: propName, type: 'point', value: initial, ...opts}),
    vector: (propName, initial, opts) =>
      rule.property({name: propName, type: 'vector', value: initial, ...opts}),
    boolean: (propName, initial, opts) =>
      rule.property({name: propName, type: 'boolean', value: initial, ...opts}),

    /**
     * Work the RULE does each frame, once with `(world, delta)` rather than
     * per subject.
     *
     * Where work goes that fits no single actor: reading the keyboard, walking
     * every pair of bodies. A step that IS about one subject belongs under the
     * trait that elects it (`trait.step`), which walks them for you.
     */
    step(stepName, phase, body) {
      const does = chain(body);
      declared.push({
        step: {name: stepName, phase, ...(does ? {body: does} : {})},
      });
      return rule;
    },

    /** A trait, and the members that belong to whatever elects it. */
    trait(traitName, subject = 'actor') {
      const traitId = SLUG(traitName);
      const members = [];
      /** What it is for, in one line: the tooltip wherever it is chosen. */
      let description = '';
      const self = {
        /** Say what this trait is for — its description. */
        describe(text) {
          description = text;
          return self;
        },
        /** What this trait needs, as `<Rule>#<Export>Trait`. */
        uses(dep) {
          members.push({use: dep});
          return self;
        },
        /**
         * A trait some OTHER actor should wear for this one to be of use:
         * a hint the editor asks about, never a requirement
         * (specs/EXPECTS_PLAN.md). `phrase` is what that other actor does
         * for this one, as the editor asks it: 'can collect this item'
         * makes "Who can collect this item?". `asks` is 'What' where the
         * other is a thing, not a doer.
         */
        expects(other, phrase, asks) {
          members.push({expect: other});
          if (phrase) {
            members.push({
              asked: [
                other,
                {phrase, ...(asks === 'What' ? {what: true} : {})},
              ],
            });
          }
          return self;
        },
        property(spec) {
          const made = property(name, traitId, spec);
          members.push({property: made.declaration});
          return made;
        },
        number: (propName, initial, opts) =>
          self.property({
            name: propName,
            type: 'number',
            value: initial,
            ...opts,
          }),
        angle: (propName, initial, opts) =>
          self.property({
            name: propName,
            type: 'angle',
            value: initial,
            ...opts,
          }),
        point: (propName, initial, opts) =>
          self.property({
            name: propName,
            type: 'point',
            value: initial,
            ...opts,
          }),
        vector: (propName, initial, opts) =>
          self.property({
            name: propName,
            type: 'vector',
            value: initial,
            ...opts,
          }),
        boolean: (propName, initial, opts) =>
          self.property({
            name: propName,
            type: 'boolean',
            value: initial,
            ...opts,
          }),
        /** Words. */
        string: (propName, initial, opts) =>
          self.property({
            name: propName,
            type: 'string',
            value: initial,
            ...opts,
          }),
        /** A color, `#rrggbb`. Held as a string and asked about as its own
         *  kind: its socket takes a swatch and the scene editor's inspector
         *  shows a picker (engine/core/types). */
        color: (propName, initial, opts) =>
          self.property({
            name: propName,
            type: 'color',
            value: initial,
            ...opts,
          }),
        actors: (propName, opts) =>
          self.property({name: propName, type: 'actors', value: '', ...opts}),
        /**
         * A list of plain values — numbers, words or places (specs/LISTS.md).
         *
         * Unlike `actors`, one of these is SNAPSHOTTED: it is plain data, so a
         * hot reload carries it and patches it live. Its blocks are the ones a
         * stack wants — `add … to`, `take the last off` — because that is what
         * asked for them.
         */
        numbers: (propName, opts) =>
          self.property({name: propName, type: 'numbers', value: '', ...opts}),
        words: (propName, opts) =>
          self.property({name: propName, type: 'words', value: '', ...opts}),
        vectors: (propName, opts) =>
          self.property({name: propName, type: 'vectors', value: '', ...opts}),
        points: (propName, opts) =>
          self.property({name: propName, type: 'points', value: '', ...opts}),
        /**
         * ONE actor, not a list — a camera's actor to follow. The difference
         * is what gets generated around it: a list also has `add`/`remove`,
         * and offering those for one actor would let a learner name a second
         * that nothing reads.
         */
        actor: (propName, opts) =>
          self.property({name: propName, type: 'actor', value: '', ...opts}),
        /** A block this trait adds, asked OF whatever elected it. */
        block: spec => declareBlock(ruleSlug, members, variables, spec, true),
        /**
         * An event about whatever elected this trait; `{subject}` is what a
         * handler calls that one (`collector`).
         */
        event(say, opts) {
          return declareEvent(
            rule,
            ruleSlug,
            members,
            say,
            'actor',
            variables,
            opts,
          );
        },
        /**
         * What the one wearing this does when an event happens to it: `hat`
         * is the event's hat block type and `body` what is done. Heard by
         * every wearer, in the frame it happens (`Trait.on`). What the event
         * carries is read as `object actor` and `event value`: a hat binds
         * its values to variables only where it shows them as chips, and a
         * rule's code is generated without.
         */
        reacts(hat, body) {
          const does = chain(body);
          members.push({
            reaction: {type: hat, ...(does ? {next: {block: does}} : {})},
          });
          return self;
        },
        /** Runs once a frame for each subject that has this trait. */
        step(stepName, phase, body) {
          const does = chain(body);
          members.push({
            step: {name: stepName, phase, ...(does ? {body: does} : {})},
          });
          return self;
        },
      };
      traits.push({
        name: traitName,
        subject,
        description: () => description,
        members,
      });
      return self;
    },

    /** What another rule names this one's trait by. */
    traitRef: traitName => `${name}#${PASCAL(traitName)}Trait`,

    /** The rule's data (`rules/ruleData`), as the Rule Editor would save it. */
    data() {
      // Copied, so a row reused in two bodies becomes two blocks, each with a
      // binding of its own (`ownBindings`).
      const definitions = JSON.parse(
        JSON.stringify([declared, ...traits.map(trait => trait.members)]),
      );
      ownBindings(
        definitions.flat().flatMap(one => {
          const body = (one.member ?? one.step)?.body ?? one.reaction;
          return body ? [body] : [];
        }),
        variables,
      );
      // Numbered as the Rule Editor numbers a member it is given: by kind and
      // place, the rule's first and then each trait's.
      let made = 0;
      const listed = entries => {
        const of = key =>
          entries.filter(one => key in one).map(one => one[key]);
        const uses = of('use');
        const expects = of('expect');
        const asked = of('asked');
        const properties = of('property');
        const members = of('member').map(({kind, ...rest}) => ({
          id: `${kind}-${made++}`,
          kind,
          ...rest,
        }));
        const steps = of('step');
        const reactions = of('reaction');
        return {
          ...(uses.length ? {uses} : {}),
          ...(expects.length ? {expects} : {}),
          ...(asked.length ? {expectsAsked: Object.fromEntries(asked)} : {}),
          ...(properties.length ? {properties} : {}),
          ...(members.length ? {members} : {}),
          ...(steps.length ? {steps} : {}),
          ...(reactions.length ? {reactions} : {}),
        };
      };
      const [own, ...theirs] = definitions;
      const rule = {
        type: 'rule',
        name,
        ability: ability || name,
        ...(purpose ? {description: purpose} : {}),
        ...listed(own),
      };
      const declaredTraits = traits.map((trait, at) => ({
        name: trait.name,
        ...(trait.subject === 'actor' ? {} : {subject: trait.subject}),
        ...(trait.description() ? {description: trait.description()} : {}),
        ...listed(theirs[at]),
      }));
      return {
        ...rule,
        ...(declaredTraits.length ? {traits: declaredTraits} : {}),
        ...(variables.length ? {variables} : {}),
      };
    },
  };
  return rule;
}

// ── Bindings ─────────────────────────────────────────────────────────────────

/**
 * What each binding block binds, and where: `blockly/variableScope`'s table,
 * restated because a script cannot import it. `repositoryBindings.test`
 * fails if the two drift.
 */
const NEXT = 'next';
const LET_OVER = {fields: ['VAR'], over: [NEXT]};
const LOOP_OVER = {fields: ['VAR'], over: ['DO']};
export const BINDING_BLOCKS = {
  world_let_number: LET_OVER,
  world_let_angle: LET_OVER,
  world_let_word: LET_OVER,
  world_let_boolean: LET_OVER,
  world_let_vector: LET_OVER,
  world_let_position: LET_OVER,
  world_let_actor: LET_OVER,
  world_let_list: LET_OVER,
  world_for_each: LOOP_OVER,
  world_for_each_number: LOOP_OVER,
  world_for_each_word: LOOP_OVER,
  world_for_each_place: LOOP_OVER,
  world_for_each_key: LOOP_OVER,
  world_for_each_typed: LOOP_OVER,
  world_for_each_button: LOOP_OVER,
  world_count_with: LOOP_OVER,
  world_filter_actors: {fields: ['VAR'], over: ['WHERE']},
  world_ordered_actors: {fields: ['VAR'], over: ['KEY']},
  world_extreme_actor: {fields: ['VAR'], over: ['KEY']},
  world_add_actor: {fields: ['VAR'], over: ['DO']},
  world_create_actor: {fields: ['CREATED'], over: ['DO']},
};

/**
 * Each binding with a variable of its own (specs/VARIABLE_OWNERSHIP_PLAN.md).
 *
 * `rule.local` makes one variable per name, and a rule binds the same name in
 * several bodies. The first binding keeps the id; each later one gets a new
 * id, declared in `variables`, and the readers in its scope follow. A `let`
 * under a binding of its own id joins it and keeps it.
 */
function ownBindings(bodies, variables) {
  const owned = new Set();
  const fresh = id => {
    let n = 2;
    while (variables.some(v => v.id === `${id}_${n}`)) {
      n += 1;
    }
    const base = variables.find(v => v.id === id);
    variables.push({...base, id: `${id}_${n}`});
    return `${id}_${n}`;
  };
  // A `let` stores the bare id (its field is a text box over a variable);
  // every other field stores `{id, name}`.
  const idOf = value => (typeof value === 'string' ? value : value && value.id);
  const withId = (value, id) =>
    typeof value === 'string' ? id : {...value, id};
  const read = (value, scope) =>
    scope.has(idOf(value)) ? withId(value, scope.get(idOf(value))) : value;
  const walk = (node, scope) => {
    const binder = BINDING_BLOCKS[node.type];
    let here = scope;
    for (const [name, value] of Object.entries(node.fields ?? {})) {
      const id = idOf(value);
      if (!binder?.fields.includes(name) || !id) {
        node.fields[name] = read(value, scope);
        continue;
      }
      const joins = node.type.startsWith('world_let_') && scope.has(id);
      const mine = joins ? scope.get(id) : owned.has(id) ? fresh(id) : id;
      owned.add(id);
      node.fields[name] = withId(value, mine);
      here = new Map(here).set(id, mine);
    }
    for (const [name, input] of Object.entries(node.inputs ?? {})) {
      const inside = binder?.over.includes(name) ? here : scope;
      for (const child of [input?.block, input?.shadow]) {
        if (child) {
          walk(child, inside);
        }
      }
    }
    const after = binder?.over.includes(NEXT) ? here : scope;
    for (const child of [node.next?.block, node.next?.shadow]) {
      if (child) {
        walk(child, after);
      }
    }
  };
  for (const body of bodies) {
    walk(body, new Map());
  }
}

// ── Output ───────────────────────────────────────────────────────────────────

/** JSON.stringify, then escape non-ASCII — how these files store a rule. */
const store = obj =>
  `${JSON.stringify(obj, null, 2).replace(
    /[-￿]/g,
    c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )}\n`;

const asLiteral = json =>
  `'${json.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

/** The `.ts` file that holds one stock rule, as data. */
export function moduleFor(rule, constName) {
  const data = rule.data();
  return `${rule.header}

/** The \`rules/${constName}.rule\` rule. GENERATED — edit scripts/rules/${constName}.mjs. */
export const ${constName}Rule =
  ${asLiteral(store(data))};
`;
}
