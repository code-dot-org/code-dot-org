// The one looping effect a kind of actor wears, and the one a scene has, in
// the simple lab (specs/SIMPLE_EFFECTS_PLAN.md). Stock effects only; choosing
// one copies it into the project, where the full lab's data already points.

import type {MultiFileSource} from '@code-dot-org/core/api';

import type {ActorEffect} from '../actors/actorData';
import {withEffects} from '../actors/editor/actorEdits';
import {editActor} from '../actors/enhance/actorPatch';
import type {EnhanceTarget} from '../actors/enhance/enhancements';
import {importStockEffect} from '../effect/importStockEffect';
import {STOCK_EFFECTS, stockEffect} from '../effect/stock';
import {fileIdAt} from '../runtime/projectFiles';

export type StarterEffectFit = 'actor' | 'scene';

export interface StarterEffectChoice {
  value: string;
  text: string;
}

/** The looping effects offered for a kind of actor, or for a scene. */
export const starterEffectChoices = (
  fit: StarterEffectFit,
): StarterEffectChoice[] =>
  STOCK_EFFECTS.filter(
    effect => !effect.document.oneShot && effect.fits?.includes(fit),
  ).map(effect => ({value: effect.id, text: effect.document.name}));

const pathOf = (id: string) => `effects/${id}`;

/** The stock effect a list of effects starts with, by id; '' for none. */
export const starterEffectOf = (
  effects: readonly ActorEffect[] | undefined,
): string => {
  const id = effects?.[0]?.effect.replace(/^effects\//, '') ?? '';
  return stockEffect(id) ? id : '';
};

/** The one effect the simple lab keeps, as the list the data holds. */
export const starterEffectList = (id: string): ActorEffect[] =>
  id ? [{effect: pathOf(id), on: true}] : [];

/** The project holding a stock effect's file, copied in if it was not. */
export function holdStockEffect(
  source: MultiFileSource,
  id: string,
): MultiFileSource {
  const stock = stockEffect(id);
  if (!stock || fileIdAt(source, `${pathOf(id)}.effect`) !== undefined) {
    return source;
  }
  return importStockEffect(source, stock).source;
}

/** The project with a kind of actor wearing one stock effect, or none. */
export const withKindEffect = (
  source: MultiFileSource,
  target: EnhanceTarget,
  id: string,
): MultiFileSource =>
  editActor(holdStockEffect(source, id), target, data =>
    withEffects(data, starterEffectList(id)),
  );
