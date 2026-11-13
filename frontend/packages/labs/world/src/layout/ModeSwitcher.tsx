// The first control of a mode's header: which of the lab's modes is open,
// as a menu that moves between them (specs/SHELL_PLAN.md, "Modes").
//
// A mode comes back as it was left: Screens to the screen last open, else
// the Main Screen; any other to its page last open, else its picker, since
// no map, actor, rule or effect is the one a learner must mean.
//
// Before it, Back: to the page last left, as it was; disabled with none.

import {
  Button,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
} from '@mui/material';
import {useState} from 'react';

import {activateFile, useCodebridgeConfig} from '@code-dot-org/codebridge';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {ActorSwitcher} from '../actors/switch/ActorSwitcher';
import {EffectSwitcher} from '../effect/EffectSwitcher';
import {entryFileOf} from '../mainWorld';
import {MapSwitcher} from '../mapEditor/PlaceSwitcher';
import {RuleSwitcher} from '../rules/switch/RuleSwitcher';
import {fileIdAt} from '../runtime/projectFiles';

import styles from './modeSwitcher.module.css';
import type {Mode} from './trail';
import {useTrail} from './TrailContext';

const MODES: ReadonlyArray<{mode: Mode; name: string; icon: string}> = [
  {mode: 'screens', name: 'Screens', icon: 'display'},
  {mode: 'maps', name: 'Maps', icon: 'table-cells'},
  {mode: 'actors', name: 'Actors', icon: 'user'},
  {mode: 'rules', name: 'Rules', icon: 'scroll'},
  {mode: 'effects', name: 'Effects', icon: 'wand-sparkles'},
];

/** Each mode's picker, but Screens', which is never needed: it has the entry. */
const PICKERS = {
  maps: MapSwitcher,
  actors: ActorSwitcher,
  rules: RuleSwitcher,
  effects: EffectSwitcher,
} as const;

export interface ModeSwitcherProps {
  isReadOnly: boolean;
}

export const ModeSwitcher = ({isReadOnly}: ModeSwitcherProps) => {
  const trail = useTrail();
  const {currentSources, updateSources} = useSources<MultiFileSource>();
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null);
  const config = useCodebridgeConfig();
  const [picking, setPicking] = useState<Mode | null>(null);
  const mode = trail?.mode ?? 'screens';
  const behind = trail?.behind && currentSources.source.files[trail.behind];
  const backTo = behind ? (config.fileLabel?.(behind) ?? behind.name) : '';
  const here = MODES.find(each => each.mode === mode) ?? MODES[0];

  const choose = (wanted: Mode) => {
    setMenuAt(null);
    if (wanted === mode) {
      return;
    }
    const source = currentSources.source;
    const target =
      trail?.lastTop?.(wanted) ??
      (wanted === 'screens' ? fileIdAt(source, entryFileOf()) : undefined);
    if (target) {
      updateSources({...currentSources, source: activateFile(source, target)});
    } else {
      setPicking(wanted);
    }
  };
  const Picker = picking && picking !== 'screens' ? PICKERS[picking] : null;

  return (
    <>
      <Tooltip title={behind ? `Back to ${backTo}` : 'Back'}>
        {/* A disabled button gets no pointer events, so the tooltip holds on this. */}
        <span className={styles.back}>
          <IconButton
            size="small"
            aria-label={behind ? `Back to ${backTo}` : 'Back'}
            disabled={!behind || !trail?.back}
            onClick={trail?.back}
          >
            <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
          </IconButton>
        </span>
      </Tooltip>
      <Button
        variant="text"
        size="small"
        className={styles.mode}
        startIcon={<FontAwesomeV6Icon iconName={here.icon} iconStyle="solid" />}
        endIcon={<FontAwesomeV6Icon iconName="caret-down" iconStyle="solid" />}
        aria-haspopup="menu"
        aria-label={`Mode: ${here.name}`}
        onClick={event => setMenuAt(event.currentTarget)}
      >
        {here.name}
      </Button>
      <Menu
        open={Boolean(menuAt)}
        anchorEl={menuAt}
        onClose={() => setMenuAt(null)}
      >
        {MODES.map(each => (
          <MenuItem
            key={each.mode}
            selected={each.mode === mode}
            onClick={() => choose(each.mode)}
          >
            <ListItemIcon>
              <FontAwesomeV6Icon iconName={each.icon} iconStyle="solid" />
            </ListItemIcon>
            <ListItemText>{each.name}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
      {Picker && (
        <Picker onClose={() => setPicking(null)} isReadOnly={isReadOnly} />
      )}
    </>
  );
};
