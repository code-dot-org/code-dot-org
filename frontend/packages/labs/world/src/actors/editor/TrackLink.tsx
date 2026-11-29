// What stands under a field of the Actor Editor's panel for the animations
// that move its property (specs/ANIMATION_EDITOR_PLAN.md, step 10).
//
// The panel's field is what the actor starts with; an animation's track is
// what it is while the animation plays. Each animation that moves the
// property is named here and opens on its track, and, while an animation is
// being edited, the field offers to add the property to it. Outside the
// Actor Editor nothing is provided and nothing is drawn.

import {Button, Typography} from '@mui/material';
import {createContext, useContext} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {MAIN_ANIMATION} from '../actorData';

import styles from './actorEditor.module.css';

export interface TrackLinks {
  /** The animations with a track for the property, by name. */
  movers: (property: string) => string[];
  /** The animation being edited, where a track may be added to it. */
  addTo?: string;
  /** Whether the property is one `addTo` may be given a track for. */
  canAdd: (property: string) => boolean;
  onAdd: (property: string) => void;
  /** Open the animation on the property's track. */
  onShow: (animation: string, property: string) => void;
}

const Links = createContext<TrackLinks | null>(null);

export const TrackLinksProvider = Links.Provider;

export interface TrackLinkProps {
  /** The track's key in a timeline: `trait:…`, `effect:…`. */
  property: string;
  /** What the property is called where it stands alone: `Glow: strength`. */
  label: string;
  /** Main's value is the field's own, as its picture is: nothing to warn of. */
  mainIsOwn?: boolean;
}

export const TrackLink = ({property, label, mainIsOwn}: TrackLinkProps) => {
  const links = useContext(Links);
  if (!links) {
    return null;
  }
  const movers = links.movers(property);
  const adds =
    links.addTo !== undefined &&
    !movers.includes(links.addTo) &&
    links.canAdd(property);
  if (!movers.length && !adds) {
    return null;
  }
  return (
    <div className={styles.trackLink}>
      {movers.map(name => (
        <Button
          key={name}
          variant="text"
          size="extraSmall"
          aria-label={`Show ${label} in the ${name} animation`}
          onClick={() => links.onShow(name, property)}
        >
          {name} moves this
        </Button>
      ))}
      {movers.includes(MAIN_ANIMATION) && !mainIsOwn && (
        <Typography variant="body4" component="p" className={styles.note}>
          {MAIN_ANIMATION} plays from the start, and its value replaces this
          one.
        </Typography>
      )}
      {adds && (
        <Button
          variant="text"
          size="extraSmall"
          aria-label={`Animate ${label} in ${links.addTo}`}
          startIcon={<FontAwesomeV6Icon iconName="diamond" iconStyle="solid" />}
          onClick={() => links.onAdd(property)}
        >
          Animate in {links.addTo}
        </Button>
      )}
    </div>
  );
};
