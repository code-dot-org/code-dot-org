// The kind of game a starter project is, and which abilities suit it
// (specs/STARTER_OPENING_PLAN.md).
//
// A kind sorts what is offered and takes nothing away: an ability that does
// not suit sits under "More abilities".

export const GAME_KINDS = ['top-down', 'side', 'turn-based'] as const;

export type GameKind = (typeof GAME_KINDS)[number];

/** What a project stores: a kind, or `any` for one that was asked and skipped. */
export type StoredGameKind = GameKind | 'any';

export const isGameKind = (value: unknown): value is GameKind =>
  (GAME_KINDS as readonly unknown[]).includes(value);

export const isStoredGameKind = (value: unknown): value is StoredGameKind =>
  value === 'any' || isGameKind(value);

export interface GameKindSpec {
  id: GameKind;
  name: string;
  points: readonly [string, string, string];
}

export const GAME_KIND_SPECS: readonly GameKindSpec[] = [
  {
    id: 'top-down',
    name: 'Top down',
    points: [
      'Move in all directions',
      'Great for mazes and large environments',
      'Perfect for fantasy settings',
    ],
  },
  {
    id: 'side',
    name: 'Side scroller',
    points: [
      'Typically involve gravity, jumping, and falling',
      'Involve careful movement and awareness',
      'Great for higher difficulty gameplay',
    ],
  },
  {
    id: 'turn-based',
    name: 'Turn-based',
    points: [
      'Gives you time to plan',
      'All about strategy and thinking ahead',
      'Wonderful for puzzles and casual play',
    ],
  },
];

/** The headings of the Add list, in the order it shows them. */
export const ABILITY_GROUPS = [
  'moving',
  'things',
  'enemies',
  'health',
  'game',
  'camera',
] as const;

export type AbilityGroup = (typeof ABILITY_GROUPS)[number];

export const ABILITY_GROUP_NAMES: Readonly<Record<AbilityGroup, string>> = {
  moving: 'Moving',
  things: 'Things to use',
  enemies: 'Enemies',
  health: 'Health',
  game: 'The game',
  camera: 'The camera',
};

const T: readonly GameKind[] = ['top-down'];
const S: readonly GameKind[] = ['side'];
const G: readonly GameKind[] = ['turn-based'];
const TS: readonly GameKind[] = ['top-down', 'side'];

export interface AbilityTag {
  group: AbilityGroup;
  suits: readonly GameKind[];
}

/** Each starter ability's heading and the kinds it suits, by its id. */
export const ABILITY_TAGS: Readonly<Record<string, AbilityTag>> = {
  'top-down-controls': {group: 'moving', suits: T},
  'grid-controls': {group: 'moving', suits: G},
  'is-solid': {group: 'things', suits: GAME_KINDS},
  'goes-to-next-scene': {group: 'game', suits: GAME_KINDS},
  'can-be-pushed': {group: 'things', suits: G},
  'grid-slides': {group: 'moving', suits: G},
  'lets-through': {group: 'things', suits: G},
  'goal-square': {group: 'things', suits: G},
  'grid-strikes': {group: 'health', suits: G},
  'climbs-with-arrows': {group: 'moving', suits: S},
  'is-a-ladder': {group: 'things', suits: S},
  'stays-inside': {group: 'moving', suits: GAME_KINDS},
  'stays-across': {group: 'moving', suits: S},
  'platformer-controls': {group: 'moving', suits: S},
  falls: {group: 'moving', suits: S},
  'holds-things-up': {group: 'moving', suits: S},
  'can-stack': {group: 'moving', suits: S},
  carries: {group: 'moving', suits: S},
  rides: {group: 'moving', suits: S},
  slippery: {group: 'moving', suits: S},
  conveys: {group: 'moving', suits: S},
  'walks-on-surfaces': {group: 'moving', suits: S},
  collects: {group: 'things', suits: GAME_KINDS},
  'can-be-touched': {group: 'things', suits: GAME_KINDS},
  'can-be-collected': {group: 'things', suits: GAME_KINDS},
  'goes-in-the-bag': {group: 'things', suits: GAME_KINDS},
  'is-a-lever': {group: 'things', suits: GAME_KINDS},
  'is-a-switch': {group: 'things', suits: GAME_KINDS},
  'is-a-switched-wall': {group: 'things', suits: GAME_KINDS},
  'works-levers': {group: 'things', suits: GAME_KINDS},
  'teleport-pad': {group: 'things', suits: GAME_KINDS},
  'uses-teleport-pads': {group: 'things', suits: GAME_KINDS},
  patrols: {group: 'enemies', suits: TS},
  'walks-a-loop': {group: 'enemies', suits: TS},
  'turns-at-walls': {group: 'enemies', suits: TS},
  'turns-at-ledges': {group: 'enemies', suits: S},
  hops: {group: 'enemies', suits: S},
  wanders: {group: 'enemies', suits: T},
  chases: {group: 'enemies', suits: T},
  'goes-home': {group: 'enemies', suits: T},
  'steps-toward': {group: 'enemies', suits: G},
  'steps-away': {group: 'enemies', suits: G},
  'grid-wanders': {group: 'enemies', suits: G},
  'grid-beat': {group: 'enemies', suits: G},
  flees: {group: 'enemies', suits: T},
  prowls: {group: 'enemies', suits: TS},
  flaps: {group: 'enemies', suits: S},
  'shoots-at': {group: 'enemies', suits: TS},
  health: {group: 'health', suits: GAME_KINDS},
  'deals-damage': {group: 'health', suits: GAME_KINDS},
  'knocked-back': {group: 'health', suits: TS},
  'leaves-behind': {group: 'health', suits: GAME_KINDS},
  'can-be-stomped': {group: 'health', suits: S},
  stomps: {group: 'health', suits: S},
  expires: {group: 'things', suits: GAME_KINDS},
  'says-things': {group: 'things', suits: GAME_KINDS},
  'game-gravity': {group: 'game', suits: S},
  'hides-button-prompts': {group: 'game', suits: GAME_KINDS},
  'camera-follows': {group: 'camera', suits: GAME_KINDS},
  'camera-eases': {group: 'camera', suits: GAME_KINDS},
  'camera-deadzone': {group: 'camera', suits: GAME_KINDS},
  'camera-confined': {group: 'camera', suits: GAME_KINDS},
  'hud-bag': {group: 'game', suits: GAME_KINDS},
  'hud-health': {group: 'game', suits: GAME_KINDS},
  'hud-score': {group: 'game', suits: GAME_KINDS},
  'won-when-collected': {group: 'game', suits: GAME_KINDS},
  'lost-when-out': {group: 'game', suits: GAME_KINDS},
};

/** Whether an ability suits a kind. One with no tag suits every kind. */
export const suitsKind = (id: string, kind: GameKind): boolean =>
  ABILITY_TAGS[id]?.suits.includes(kind) ?? true;
