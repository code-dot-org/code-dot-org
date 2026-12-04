// Placeholder art for the Rivers and Forests themes. These flat SVGs stand in
// until reviewed illustrations exist; swap a file (same name) to replace one.
// Images must be static imports so Vite bundles them.
import otter from '@/assets/images/seaCreatures/Otter.png';
import turtle from '@/assets/images/seaCreatures/Turtle.png';
import forestBackground from '@/assets/themes/forests/background.svg';
import blueJay from '@/assets/themes/forests/blue-jay.svg';
import cardinal from '@/assets/themes/forests/cardinal.svg';
import forestClassroom from '@/assets/themes/forests/classroom.webp';
import deer from '@/assets/themes/forests/deer.svg';
import goldfinch from '@/assets/themes/forests/goldfinch.svg';
import guideCardinal from '@/assets/themes/forests/guide-cardinal.svg';
import guideDeer from '@/assets/themes/forests/guide-deer.svg';
import guideRobin from '@/assets/themes/forests/guide-robin.svg';
import mushroom from '@/assets/themes/forests/mushroom.svg';
import owl from '@/assets/themes/forests/owl.svg';
import pineTree from '@/assets/themes/forests/pine-tree.svg';
import robin from '@/assets/themes/forests/robin.svg';
import squirrel from '@/assets/themes/forests/squirrel.svg';
import riverBackground from '@/assets/themes/rivers/background.svg';
import riverClassroom from '@/assets/themes/rivers/classroom.webp';
import duck from '@/assets/themes/rivers/duck.svg';
import frog from '@/assets/themes/rivers/frog.svg';
import guideDuck from '@/assets/themes/rivers/guide-duck.svg';
import guideFrog from '@/assets/themes/rivers/guide-frog.svg';

import type {OceansTheme} from './types';

type ThemeImages = Pick<OceansTheme, 'images' | 'altText'>;

/** Forests: birds are the "yes" items; other forest life belongs but isn't a bird. */
export const forestImages: ThemeImages = {
  images: {
    background: forestBackground,
    classroom: forestClassroom,
    // The litter fact keeps the Oceans can; the bird facts get birds.
    guide: {bottle: guideCardinal, seahorse: guideDeer, turtle: guideRobin},
    yesItems: [robin, blueJay, cardinal, goldfinch, owl],
    belongsItems: [deer, squirrel, mushroom, pineTree],
  },
  altText: {
    [robin]: 'A robin.',
    [blueJay]: 'A blue jay.',
    [cardinal]: 'A cardinal.',
    [goldfinch]: 'A goldfinch.',
    [owl]: 'An owl.',
    [deer]: 'A deer.',
    [squirrel]: 'A squirrel.',
    [mushroom]: 'A mushroom.',
    [pineTree]: 'A pine tree.',
  },
};

/** Rivers: fish stay the "yes" items (generated as in Oceans). */
export const riverImages: ThemeImages = {
  images: {
    background: riverBackground,
    classroom: riverClassroom,
    // The plastic facts keep the Oceans bottle and can.
    guide: {seahorse: guideFrog, turtle: guideDuck},
    belongsItems: [frog, duck, turtle, otter],
  },
  altText: {
    [frog]: 'A frog.',
    [duck]: 'A duck.',
    [turtle]: 'A turtle.',
    [otter]: 'An otter.',
  },
};
