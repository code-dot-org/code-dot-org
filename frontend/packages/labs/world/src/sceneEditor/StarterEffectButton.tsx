// The one looping effect of a kind of actor or of a scene, as a button that
// says it and opens the chooser with previews (specs/SIMPLE_EFFECTS_PLAN.md).

import {Button, Typography} from '@mui/material';
import {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';

import {ImportEffectDialog} from '../effect/ImportEffectDialog';
import {stockEffect, type StockEffect} from '../effect/stock';
import {effectLockedSays} from '../quests/catalogue';

import type {StarterEffectChoice} from './starterEffects';

export interface StarterEffect {
  /** The stock effect worn, by id; '' for none. */
  current: string;
  choices: readonly StarterEffectChoice[];
  /** Whether a choice is held here; one that is not is shown locked. */
  earned: (id: string) => boolean;
  onChoose: (id: string) => void;
}

export interface StarterEffectButtonProps {
  effect: StarterEffect;
  /** What the effect is of, for the button's name: "Effect", "Scene effect". */
  label: string;
  /** The form name scripts find the button by. */
  name: string;
  /** The picture each effect is shown on, where there is one. */
  own?: string;
  disabled?: boolean;
  className?: string;
}

export const StarterEffectButton = ({
  effect,
  label,
  name,
  own,
  disabled,
  className,
}: StarterEffectButtonProps) => {
  const [choosing, setChoosing] = useState(false);
  const effects = useMemo(
    () =>
      effect.choices.flatMap(one => stockEffect(one.value) ?? ([] as never[])),
    [effect.choices],
  );
  const locked = new Map(
    effects
      .filter(one => !effect.earned(one.id))
      .map(one => [one.id, effectLockedSays(one.id)]),
  );
  const said = stockEffect(effect.current)?.document.name ?? 'None';
  const choose = (id: string) => {
    setChoosing(false);
    if (id !== effect.current) {
      effect.onChoose(id);
    }
  };
  return (
    <div className={className}>
      <Typography variant="body4" component="span" aria-hidden>
        Effect
      </Typography>
      <Button
        name={name}
        variant="outlined"
        color="secondary"
        size="small"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label={`${label}: ${said}`}
        onClick={() => setChoosing(true)}
      >
        {said}
      </Button>
      {choosing &&
        // On the body: the scene's bar is transformed, which would hold a fixed
        // dialog to the bar's own width.
        createPortal(
          <ImportEffectDialog
            title="Choose an effect"
            description="Point at one to see it."
            primaryLabel="Choose"
            plain
            own={own}
            effects={effects}
            currentId={effect.current}
            locked={locked}
            none={{name: 'None', says: 'No effect.'}}
            onNone={() => choose('')}
            onImport={(chosen: StockEffect) => choose(chosen.id)}
            onCancel={() => setChoosing(false)}
          />,
          document.body,
        )}
    </div>
  );
};
