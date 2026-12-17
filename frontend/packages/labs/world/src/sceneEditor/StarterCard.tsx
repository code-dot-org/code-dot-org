// A starter level's card for the actor in hand: what it looks like and what
// it can do (specs/STARTER_MODE_PLAN.md). In place of the Actor Editor.
// With no actor in hand it is the game's, which has no picture.
//
// Under Can, only what the actor has, each with a way to take it back. What
// it could be given is behind Add, where each has a picture and a line
// about it (`StarterVerbDialog`).

import {Button, IconButton, Tooltip, Typography} from '@mui/material';
import {useState} from 'react';

import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import type {GameKind} from '../gameKind';
import {STARTER_VERBS} from '../starterMode';

import {ChannelSwatch} from './ChannelMenu';
import {CHANNEL_PALETTE, channelNamed, channelSaid} from './channels';
import styles from './sceneEditor.module.css';
import {StarterEffectButton, type StarterEffect} from './StarterEffectButton';
import {StarterVerbDialog} from './StarterVerbDialog';
import type {StarterVerb} from './starterVerbs';

export interface StarterCardProps {
  /** What the actor is called, or "The game". */
  name: string;
  picture?: string;
  /** Whether it is the game's: an icon, and "This game…" for "The ⟨name⟩…". */
  game?: boolean;
  /** Whether it is the camera's: an icon, and "The camera…". */
  camera?: boolean;
  /** The verbs it has and could be given; none on a level with no Can list. */
  verbs: readonly StarterVerb[];
  /** Give the actor a verb, told `answer` where the verb asks. */
  onGive: (id: string, answer?: string) => void;
  onTake: (id: string) => void;
  /** Tell a held verb somebody else. Absent leaves whom it was told as words. */
  onTell?: (id: string, answer: string) => void;
  /** Set a held verb's setting. Absent leaves its settings off the card. */
  onSet?: (setter: string, value: number) => void;
  /** Choose what it looks like. Absent leaves the way to out. */
  onPicture?: () => void;
  /** Give it another name. Absent leaves the way to out. */
  onRename?: () => void;
  /** Take the actor out of the project, with every placement of it. */
  onDelete?: () => void;
  /** Show how a held ability works; absent where none can be found. */
  onExplain?: (id: string) => void;
  /** Whether an ability has a rule to show (`onExplain`). */
  explains?: (id: string) => boolean;
  /**
   * The channel of the placement clicked, which is that placement's own and
   * not its kind's (specs/CHANNELS_PLAN.md). Absent for a kind in hand.
   */
  channel?: {current: string; onChoose: (color: string) => void};
  /**
   * What it waits for another actor to be able to do, said, and the way
   * to choose who (specs/EXPECTS_PLAN.md).
   */
  waiting?: {said: string; asks: 'Who' | 'What'; onChoose: () => void};
  /**
   * The one looping effect its kind wears, '' for none, and what could be
   * chosen (specs/SIMPLE_EFFECTS_PLAN.md). Absent leaves the line out.
   */
  effect?: StarterEffect;
  /** How much the camera magnifies (`Camera.zoom`); on its card alone. */
  zoom?: {current: number; onChoose: (zoom: number) => void};
  /** The kind of game, which sorts what could be added. */
  gameKind?: GameKind;
  isReadOnly: boolean;
}

/** What a camera's card offers for its zoom. */
export const STARTER_ZOOMS = [
  {zoom: 1, name: 'Normal'},
  {zoom: 0.5, name: 'Zoomed out'},
  {zoom: 2, name: 'Zoomed in'},
] as const;

export const StarterCard = ({
  name,
  picture,
  game = false,
  camera = false,
  verbs,
  onGive,
  onTake,
  onTell,
  onSet,
  onPicture,
  onRename,
  onDelete,
  onExplain,
  explains,
  channel,
  waiting,
  effect,
  zoom,
  gameKind,
  isReadOnly,
}: StarterCardProps) => {
  const [adding, setAdding] = useState(false);
  const held = verbs.filter(verb => verb.has);
  const offered = verbs.filter(verb => !verb.has);
  // The game's and the camera's sentence starts in the head, saving a line.
  const lead = game ? 'This game…' : camera ? 'The camera…' : undefined;
  return (
    <section className={styles.starterCard} aria-label={name}>
      <div className={styles.starterCardHead}>
        <span className={styles.starterCardPicture}>
          {picture && <img src={picture} alt="" />}
          {game && (
            <FontAwesomeV6Icon iconName="planet-ringed" iconStyle="solid" />
          )}
          {camera && <FontAwesomeV6Icon iconName="video" iconStyle="solid" />}
        </span>
        <Typography variant="subtitle2" component="h2">
          {lead && verbs.length > 0 ? lead : name}
        </Typography>
        {onRename && !isReadOnly && (
          <Tooltip title="Rename">
            <IconButton
              size="small"
              aria-label={`Rename ${name}`}
              aria-haspopup="dialog"
              onClick={onRename}
            >
              <FontAwesomeV6Icon iconName="pen" iconStyle="solid" />
            </IconButton>
          </Tooltip>
        )}
      </div>
      {waiting && (
        <div className={styles.starterWaiting}>
          <FontAwesomeV6Icon
            iconName="triangle-exclamation"
            iconStyle="solid"
            className={styles.starterWaitingMark}
          />
          <Typography variant="body3" component="p">
            {waiting.said}.
          </Typography>
          {!isReadOnly && (
            <Button
              variant="text"
              size="small"
              aria-haspopup="dialog"
              onClick={waiting.onChoose}
              className={styles.starterWaitingChoose}
            >
              {waiting.asks === 'Who' ? 'Choose who' : 'Choose what'}
            </Button>
          )}
        </div>
      )}
      {onPicture && !isReadOnly && (
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          fullWidth
          aria-haspopup="dialog"
          startIcon={<FontAwesomeV6Icon iconName="image" iconStyle="solid" />}
          onClick={onPicture}
        >
          Change picture
        </Button>
      )}
      {channel && (
        <div className={styles.starterChannel}>
          {channelNamed(channel.current) && (
            <ChannelSwatch channel={channelNamed(channel.current)!} />
          )}
          <SimpleDropdown
            name="starter-channel"
            labelText="Channel"
            size="xs"
            disabled={isReadOnly}
            selectedValue={channel.current}
            items={[
              ...(channelNamed(channel.current)
                ? []
                : [
                    {
                      value: channel.current,
                      text: channelSaid(channel.current),
                    },
                  ]),
              ...CHANNEL_PALETTE.map(one => ({
                value: one.color,
                text: one.name,
              })),
            ]}
            onChange={event => channel.onChoose(event.target.value)}
          />
        </div>
      )}
      {zoom && (
        <div className={styles.starterChannel}>
          <SimpleDropdown
            name="starter-zoom"
            labelText="Zoom"
            size="xs"
            disabled={isReadOnly}
            selectedValue={String(zoom.current)}
            items={[
              // A zoom the full lab set stays said, not snapped to one of three.
              ...(STARTER_ZOOMS.some(one => one.zoom === zoom.current)
                ? []
                : [{value: String(zoom.current), text: `${zoom.current}×`}]),
              ...STARTER_ZOOMS.map(one => ({
                value: String(one.zoom),
                text: one.name,
              })),
            ]}
            onChange={event => zoom.onChoose(Number(event.target.value) || 1)}
          />
        </div>
      )}
      {effect && effect.choices.length > 0 && (
        <StarterEffectButton
          className={styles.starterEffect}
          effect={effect}
          label="Effect"
          name="starter-effect"
          own={picture}
          disabled={isReadOnly}
        />
      )}
      {verbs.length > 0 && (
        <>
          {!lead && (
            <Typography variant="overline1" component="h3">
              {`The ${name}…`}
            </Typography>
          )}
          {held.length > 0 ? (
            <ul
              className={styles.starterVerbs}
              aria-label={
                game
                  ? 'The game’s rules'
                  : camera
                    ? 'What the camera does'
                    : `What ${name} can do`
              }
            >
              {held.map(verb => (
                <li key={verb.id} className={styles.starterVerb}>
                  {!isReadOnly &&
                  ((onTell && verb.choices && verb.answer) ||
                    (onSet && verb.set)) ? (
                    <span className={styles.starterVerbTold}>
                      <Typography variant="body3" component="span">
                        {onTell && verb.choices && verb.answer
                          ? (STARTER_VERBS.find(one => one.id === verb.id)
                              ?.sentence ?? verb.sentence)
                          : verb.sentence}
                      </Typography>
                      {onTell && verb.choices && verb.answer && (
                        <SimpleDropdown
                          name={`starter-verb-${verb.id}-told`}
                          labelText={verb.question ?? 'Whom?'}
                          isLabelVisible={false}
                          size="xs"
                          selectedValue={verb.answer}
                          items={verb.choices.map(choice => ({
                            value: choice.value,
                            text: choice.name,
                          }))}
                          onChange={event =>
                            onTell(verb.id, event.target.value)
                          }
                        />
                      )}
                      {onSet &&
                        verb.set &&
                        (verb.settings ?? []).map(setting => (
                          // Each on a line of its own, said by its label.
                          <span
                            key={setting.setter}
                            className={styles.starterSetting}
                          >
                            <Typography
                              variant="body4"
                              component="span"
                              aria-hidden
                            >
                              {setting.label}:
                            </Typography>
                            {setting.count ? (
                              <StarterCount
                                name={`${verb.sentence}: ${setting.label}`}
                                label={setting.label}
                                value={
                                  verb.set?.[setting.setter] ??
                                  setting.count.min
                                }
                                min={setting.count.min}
                                onValue={value => onSet(setting.setter, value)}
                              />
                            ) : (
                              <SimpleDropdown
                                name={`starter-verb-${verb.id}-${setting.label}`}
                                labelText={`${verb.sentence}: ${setting.label}`}
                                isLabelVisible={false}
                                size="xs"
                                selectedValue={String(
                                  verb.set?.[setting.setter],
                                )}
                                items={setting.choices.map(choice => ({
                                  value: String(choice.value),
                                  text: choice.name,
                                }))}
                                onChange={event =>
                                  onSet(
                                    setting.setter,
                                    Number(event.target.value),
                                  )
                                }
                              />
                            )}
                          </span>
                        ))}
                    </span>
                  ) : (
                    <Typography variant="body3" component="span">
                      {verb.sentence}
                    </Typography>
                  )}
                  <span className={styles.starterVerbActions}>
                    {onExplain && explains?.(verb.id) && (
                      <Tooltip title="How does it work?">
                        <IconButton
                          size="small"
                          aria-label={`How does ${verb.sentence} work?`}
                          aria-haspopup="dialog"
                          onClick={() => onExplain(verb.id)}
                        >
                          <FontAwesomeV6Icon
                            iconName="book-open"
                            iconStyle="solid"
                          />
                        </IconButton>
                      </Tooltip>
                    )}
                    {!isReadOnly && (
                      // Kept, and why, while something needs it. The span lets
                      // a disabled button still show its tooltip.
                      <Tooltip title={verb.required ?? 'Take away'}>
                        <span>
                          <IconButton
                            size="small"
                            aria-label={`Take away ${verb.sentence}`}
                            aria-description={verb.required}
                            disabled={!!verb.required}
                            onClick={() => onTake(verb.id)}
                          >
                            <FontAwesomeV6Icon
                              iconName="xmark"
                              iconStyle="solid"
                            />
                          </IconButton>
                        </span>
                      </Tooltip>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Typography variant="body3" component="p" className={styles.note}>
              Nothing yet.
            </Typography>
          )}
          {!isReadOnly && offered.length > 0 && (
            <Button
              variant="outlined"
              color="secondary"
              size="small"
              fullWidth
              aria-haspopup="dialog"
              startIcon={
                <FontAwesomeV6Icon iconName="plus" iconStyle="solid" />
              }
              onClick={() => setAdding(true)}
            >
              {game ? 'Add a rule' : 'Add an ability'}
            </Button>
          )}
        </>
      )}
      {onDelete && !isReadOnly && (
        <Button
          variant="text"
          color="secondary"
          size="small"
          fullWidth
          aria-haspopup="dialog"
          startIcon={<FontAwesomeV6Icon iconName="trash" iconStyle="solid" />}
          onClick={onDelete}
        >
          {`Delete ${name}`}
        </Button>
      )}
      {adding && (
        <StarterVerbDialog
          title={
            game
              ? 'Add a rule to the game'
              : camera
                ? 'What can the camera do?'
                : `What can ${name} do?`
          }
          verbs={offered}
          kind={gameKind}
          onGive={(id, answer) => {
            setAdding(false);
            onGive(id, answer);
          }}
          onCancel={() => setAdding(false)}
        />
      )}
    </section>
  );
};

/**
 * A whole number moved by one, no lower than `min`: room for any amount
 * without a list of them to read.
 */
function StarterCount({
  name,
  label,
  value,
  min,
  onValue,
}: {
  /** What a screen reader calls the group: "Has health: Amount". */
  name: string;
  label: string;
  value: number;
  min: number;
  onValue: (value: number) => void;
}) {
  const button = (step: number) => (
    <Button
      variant="outlined"
      color="secondary"
      size="small"
      className={styles.starterStep}
      aria-label={`${step < 0 ? 'Less' : 'More'} ${label}`}
      disabled={step < 0 && value <= min}
      onClick={() => onValue(Math.max(min, value + step))}
    >
      {step < 0 ? '−' : '+'}
    </Button>
  );
  return (
    <span className={styles.starterCount} role="group" aria-label={name}>
      {button(-1)}
      <Typography
        variant="body3"
        component="output"
        className={styles.starterCountValue}
        aria-live="polite"
      >
        {value}
      </Typography>
      {button(1)}
    </span>
  );
}
