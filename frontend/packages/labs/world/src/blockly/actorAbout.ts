// Which KIND `this actor`, `subject actor` and `object actor` are about, and
// the picture of it.
//
// Every other block that names a kind of actor shows one: a dropdown's options
// are pictures where the project has them (`moduleOptions.pictured`), because a
// kind of actor is a thing you can see and a row of names is a worse way to
// pick one. The two blocks that name an actor WITHOUT a dropdown were the
// exception, and they are the two a learner most often has to hold in their
// head — "which actor is `this actor` here?" is the question a handler asks and
// does not answer.
//
// It can be answered from where the block SITS, and only from there:
//
//   under `define actor`                     → that actor
//   in the body of `add actor ⟨Coin⟩`        → a Coin
//   in a hat whose subject is `any ⟨Crate⟩`  → a Crate
//   `subject actor` under a hat about `any ⟨Crate⟩` → a Crate
//   `object actor` under a hat filtered on ⟨Mark⟩ → a Mark
//   in a hat's `+`                           → as in that hat
//   anywhere else                            → nobody knows
//
// THE LAST ROW IS THE IMPORTANT ONE. A block that shows a picture sometimes is
// only worth having if the rule for when is legible, and this one is: you get a
// picture exactly when something above the block says which kind. In a rule's
// trait step `this actor` is whatever elected the trait — a different answer per
// project — and in the toolbox it is nothing at all, so both keep the word.
//
// A picture is not a name, so the name rides along as the image's `alt` and the
// word beside it stays: `this ⟨picture⟩`, read aloud as "this Crate". The
// dropdowns could not do that — an option is an image or text, never both — and
// a block's message has room for the pair.

import {
  Blockly,
  defineExtension,
  defineMutator,
  type Extension,
} from '@code-dot-org/blockly';

import {actorIconImage} from './actorIcons';
import {actorIcon, actorThumbnail} from './actorThumbnails';
import {editingActorModule} from './editingRule';
import {SUBJECT_FIELD, subjectPropertyOf, THIS_FIELD} from './eventSubject';
import {NAME_FIELD, NAMED} from './extensions/addActorName';
import {addOnChange, isStructuralChange} from './extensions/onChange';
import {setKindChipReading} from './fields/kindChip';
import {setChipPicture} from './fields/thisActorChip';
import {TWEEN_HEAD} from './pageHeads';
import {PLAY_TWEEN_HERE} from './tweens';
import {holdsGameCode} from './workspaceRoots';

/** How big the picture is drawn on a block, square. */
const PICTURE = 20;
/** The fields the two blocks carry: the word, and the picture beside it. */
const WORD = 'WORD';
const PICTURE_FIELD = 'PIC';

/**
 * Which field of a hat holds its KIND filter, by block type.
 *
 * Registered where the hat is built (`domainBlocks.defineEventBlock`), because
 * that is the only place that knows: a hat's filter fields are numbered across
 * its parameters, and an enum filter and a kind filter look alike from here —
 * `FILTER0` is a key on `when ⟨space⟩ is pressed` and a kind on `when ⟨any
 * Crate⟩ starts touching ⟨Mark⟩`. Reading the value and guessing which it was
 * would be right until somebody named an actor "space".
 */
const kindFilters = new Map<string, string>();

/** Say that this hat's kind filter lives in this field. */
export function registerKindFilter(blockType: string, field: string): void {
  kindFilters.set(blockType, field);
}

/** The field a hat's kind filter is in, if it has one. */
export const kindFilterField = (blockType: string): string | undefined =>
  kindFilters.get(blockType);

/**
 * What the actor an event carries is called, by hat type, when it carries
 * exactly one: the name its signature gives it (`collects ⟨collected⟩`).
 */
const objectNames = new Map<string, string>();

/** Say what the one actor this hat's event carries is called. */
export function registerObjectName(blockType: string, name: string): void {
  objectNames.set(blockType, name);
}

/** An actor kind, as the thing that draws one needs it. */
export interface ActorAbout {
  /** The type a thumbnail is keyed by: a module path, or a world's own id. */
  type: string;
  /** What to call it — the `alt` a picture carries. */
  name: string;
}

/** As much of a block as reading its surroundings needs. */
interface Surroundings {
  type?: string;
  id?: string;
  getParent?: () => Surroundings | null;
  getFieldValue?: (name: string) => string | null;
  getInputTargetBlock?: (name: string) => Surroundings | null;
  workspace?: {
    getTopBlocks?: (ordered?: boolean) => Surroundings[];
    targetWorkspace?: {getBlockById?: (id: string) => Surroundings | null};
    getBlockById?: (id: string) => Surroundings | null;
  };
  /** The hat whose `+` this block sits in (`fromMiniToolbox`). */
  miniToolboxSourceId_?: string;
}

/**
 * Where a block in a hat's `+`, or taken out of a hat's chip and not yet put
 * down, stands: in that hat, as though it were the hat's first row, since
 * that is where it will mean what it means.
 */
const standingIn = (block: Surroundings): Surroundings | undefined => {
  const id = block.getParent?.() ? undefined : block.miniToolboxSourceId_;
  const workspace = block.workspace?.targetWorkspace ?? block.workspace;
  const hat = id && workspace?.getBlockById?.(id);
  return hat
    ? {type: block.type, getParent: () => hat, workspace: hat.workspace}
    : undefined;
};

/**
 * The actor an `.actor` FILE is about.
 *
 * The case the walk cannot reach: a handler in an actor file is a ROOT beside
 * the definition rather than a row inside it, so `this actor` in one has no
 * `define actor` above it — and it is still that actor, because the file is
 * about one. The type is the file's (the workspace was told when it opened);
 * the name is on the definition, which is the only `define actor` there.
 */
const fileActor = (block: Surroundings): ActorAbout | undefined => {
  const module = editingActorModule(block as never);
  if (!module) {
    return undefined;
  }
  const root = block.workspace
    ?.getTopBlocks?.(false)
    .find(top => top.type === 'world_actor');
  return {type: module, name: root?.getFieldValue?.('NAME') || 'actor'};
};

/** A dropdown value — a module path — as a kind. */
const kindOfValue = (
  value: string | null | undefined,
): ActorAbout | undefined =>
  value ? {type: value, name: value.split('/').pop() ?? value} : undefined;

/** The kind a handler is about: its subject, when that is `any ⟨Kind⟩`. */
const subjectOf = (hat: Surroundings): ActorAbout | undefined =>
  subjectPropertyOf(hat as never)
    ? undefined
    : kindOfValue(hat.getFieldValue?.(SUBJECT_FIELD));

/** Whether the code is the game's own, where a kind's hat binds `this actor`. */
const inGameCode = (block: Surroundings): boolean =>
  Boolean(block.workspace && holdsGameCode(block.workspace as never));

/**
 * The kind of actor a block is about, or nothing when nothing says.
 *
 * Walks up rather than asking the workspace, because the answer is a fact about
 * where the block IS: the same `this actor` dragged from one handler to the next
 * is about a different kind, and dragged into a rule is about nobody in
 * particular.
 */
export function actorAbout(
  block: Surroundings,
  which: 'this' | 'subject' | 'object',
): ActorAbout | undefined {
  const inHat = standingIn(block);
  if (inHat) {
    return actorAbout(inHat, which);
  }
  let child = block;
  for (
    let at = block.getParent?.();
    at;
    child = at, at = at.getParent?.() ?? null
  ) {
    const type = at.type ?? '';
    // `add actor ⟨Coin⟩ do:` binds the actor it places for the length of its
    // body, so `this actor` in there is a Coin. Two conditions, both of them
    // the generator's (extensions/addActorName):
    //
    //   the block is IN THE BODY, not chained after it — `add actor` twice in a
    //   row makes the second a `getParent` child of the first, and it places
    //   its own kind rather than living in anybody's scope;
    //
    //   and the block did not take a name. `as ⟨placed⟩` exists precisely so
    //   that a body can still say `this actor` and mean the actor whose file it
    //   is, so a picture of the placed kind there would be a lie.
    if (type === 'world_add_actor' && which === 'this') {
      if (
        child.id !== undefined &&
        at.getInputTargetBlock?.('DO')?.id === child.id &&
        at.getFieldValue?.(NAME_FIELD) !== NAMED
      ) {
        return kindOfValue(at.getFieldValue?.('ACTOR'));
      }
      continue;
    }
    if (type.startsWith('world_on_')) {
      if (which === 'subject') {
        return subjectOf(at);
      }
      if (which === 'this') {
        // A world's hat names a kind, and in the game's own code `this actor`
        // is that kind's actor. In a map's or a placement's code it is the
        // placement, whatever the hat is about (specs/PROPERTY_SUBJECTS_PLAN.md).
        // An actor file's hat is `this actor`, and then the answer is the
        // file's own.
        const subject = at.getFieldValue?.(SUBJECT_FIELD);
        if (subject) {
          return inGameCode(block) ? subjectOf(at) : undefined;
        }
        return fileActor(block);
      }
      const field = kindFilterField(type);
      return field ? kindOfValue(at.getFieldValue?.(field)) : undefined;
    }
    if (type === 'world_actor') {
      // An `.actor` file's root: the file, which the workspace was told about
      // when it opened (`editingRule`).
      if (which !== 'this') {
        return undefined; // an actor file's handlers carry their own filter
      }
      return fileActor(block);
    }
    // A TWEEN IS A FUNCTION OF THE ACTOR IT IS PLAYED ON, not of the actor
    // whose file it sits in — the generator says so in as many words, and
    // `play tween ⟨…⟩ on ⟨who⟩` is what supplies the argument. So `this actor`
    // in here is the tween's subject and nobody knowable at edit time.
    //
    // Drawing the containing actor's picture on it was an outright lie, and
    // the Pad is where it read as one: its tweens fade whatever steps on it,
    // played on `object actor` from the pad's own handlers, and every `this
    // actor` inside them wore a picture of the pad.
    if (type === TWEEN_HEAD || type === PLAY_TWEEN_HERE) {
      return undefined;
    }
  }
  // Nothing above it, which in an actor file is most of the file: a row under
  // `define actor` has the definition above it, and a handler beside one has
  // nothing at all.
  return which === 'this' ? fileActor(block) : undefined;
}

/** The name of the one actor the event above this block carries, if named. */
export const objectNameOf = (block: Surroundings): string | undefined => {
  const from = standingIn(block) ?? block;
  for (let at = from.getParent?.(); at; at = at.getParent?.() ?? null) {
    if (at.type?.startsWith('world_on_')) {
      return objectNames.get(at.type);
    }
  }
  return undefined;
};

/** What a kind is drawn as: its elected symbol, else its picture, else nothing. */
export const actorPicture = (type: string): string | undefined =>
  actorIconImage(actorIcon(type) ?? '') ?? actorThumbnail(type);

/** Put the picture on the block, or take it off, as its surroundings say. */
function drawActor(block: Blockly.Block): void {
  const which =
    block.type === 'world_object_actor'
      ? 'object'
      : block.type === 'world_subject_actor'
        ? 'subject'
        : 'this';
  const input = block.inputList?.[0];
  if (!input) {
    return;
  }
  const about = actorAbout(block as never, which);
  const src = about && actorPicture(about.type);
  const word = input.fieldRow.find(field => field.name === WORD);
  const shown = input.fieldRow.find(field => field.name === PICTURE_FIELD);
  // Under a hat whose event names the one actor it carries, that name.
  const named = which === 'object' ? objectNameOf(block as never) : undefined;
  if (!src || !about) {
    if (shown) {
      input.removeField(PICTURE_FIELD);
    }
    word?.setValue(named ?? `${which} actor`);
    return;
  }
  word?.setValue(named ?? which);
  if (shown) {
    shown.setValue(src);
    (shown as Blockly.FieldImage).setAlt?.(about.name);
    return;
  }
  input.appendField(
    new Blockly.FieldImage(src, PICTURE, PICTURE, about.name),
    PICTURE_FIELD,
  );
}

/**
 * Keep that picture right: on creation, and whenever the block's surroundings
 * change.
 *
 * The same three things every context-reading extension here watches for — the
 * block being moved, the hat's dropdown being changed, and a thumbnail arriving
 * after the editor drew (`refreshActorPictures`, which the editor calls beside
 * `redrawLiveDropdowns` for exactly that).
 */
export const actorPictureExtension: Extension = defineExtension(
  'world_actor_picture',
  {
    extension() {
      const block = this as unknown as Blockly.Block;
      drawActor(block);
      // …and again once the load that made it has finished. A block is created
      // before it is connected to anything, and a SHADOW is created and never
      // announced — so the first draw of one asks an empty room what it is
      // about. Deferring by a tick is what `rgbaPreview` does with its own
      // ordering problem, and it is the same problem: the answer exists a
      // moment after the question is first askable.
      setTimeout(() => {
        if (!block.isDisposed?.()) {
          drawActor(block);
        }
      }, 0);
      addOnChange(block, function (this: Blockly.Block, event) {
        if (isStructuralChange(this, event)) {
          drawActor(this);
        }
      });
    },
  },
);

/**
 * Which hat's `+` the block was made in. `addMiniToolbox` stamps every block
 * it offers with `miniToolboxSourceId`; nothing of it is saved, so a block
 * dragged out forgets the hat and reads where it was dropped instead.
 */
export const fromMiniToolbox = defineMutator('world_from_mini_toolbox', {
  saveExtraState(): null {
    return null;
  },
  loadExtraState(state: {miniToolboxSourceId?: string} | null): void {
    (this as Surroundings).miniToolboxSourceId_ = state?.miniToolboxSourceId;
    drawActor(this);
  },
});

// A hat's `this actor` (`fields/thisActorChip`) is the file's actor: a hat
// stands in no other.
setChipPicture(hat => {
  const about = fileActor(hat as never);
  const src = about && actorPicture(about.type);
  return about && src ? {src, name: about.name} : undefined;
});

// A hat's chips (`fields/kindChip`): `this` and the file's actor, `any` and a
// kind, a property by its name alone; and `some` before what the event
// carries.
setKindChipReading(
  (hat, role) => {
    if (role === 'object') {
      return {word: 'some', takes: 'world_object_actor'};
    }
    if (subjectPropertyOf(hat)) {
      return {word: '', takes: 'world_subject_actor'};
    }
    if (hat.getFieldValue(SUBJECT_FIELD) || inGameCode(hat as never)) {
      return {
        word: 'any',
        takes: hat.getFieldValue(SUBJECT_FIELD)
          ? 'world_subject_actor'
          : 'world_this_actor',
      };
    }
    const about = fileActor(hat as never);
    const src = about && actorPicture(about.type);
    // Without a picture the choice's own words, `this actor`, say it.
    return about && src
      ? {
          word: 'this',
          picture: {src, name: about.name},
          takes: 'world_this_actor',
        }
      : {word: '', takes: 'world_this_actor'};
  },
  (block, hat) => {
    (block as Surroundings).miniToolboxSourceId_ = hat.id;
    drawActor(block);
  },
);

/** Redraw every actor picture on a workspace — see the extension. */
export function refreshActorPictures(workspace: Blockly.Workspace): void {
  for (const block of workspace.getAllBlocks(false)) {
    block.getField(THIS_FIELD)?.forceRerender();
    block.getField(SUBJECT_FIELD)?.forceRerender();
    const filter = kindFilterField(block.type);
    if (filter) {
      block.getField(filter)?.forceRerender();
    }
    if (
      block.type === 'world_this_actor' ||
      block.type === 'world_subject_actor' ||
      block.type === 'world_object_actor'
    ) {
      drawActor(block);
    }
  }
}
