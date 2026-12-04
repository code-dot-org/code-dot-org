import trashBottleImage from '@/assets/images/bottle-large.png';
import trashCanImage from '@/assets/images/can-large.png';
import seahorseImage from '@/assets/images/seahorse-large.png';
import turtleImage from '@/assets/images/turtle-large.png';

import {AppMode, Modes} from '../constants';
import I18n from '../i18n';
import type {State} from '../state';

import type {GuideEntry} from './guideTypes';

const imageStyleOverrides: Record<string, Record<string, string>> = {
  turtle: {bottom: '1%', left: '6%'},
  seahorse: {bottom: '2%', left: '14%'},
  bottle: {bottom: '1%', left: '20%'},
  can: {bottom: '2%', left: '16%'},
};

/**
 * Pond guides whose arrow points at the Pond's bottom buttons must wait for
 * those buttons, which only appear once `canSkipPond` is set.
 */
const pondButtonsShown = (state: State): boolean =>
  !!(state.fishData && state.totalPondFish !== null && state.canSkipPond);

/** Full guide sequence for the HoC (Hour of Code) experience. */
const guidesHoc: GuideEntry[] = [
  {
    id: 'fishvtrash-training-init1',
    textFn: () => {
      return I18n.t('fishvtrash-training-init1');
    },
    when: {appMode: AppMode.FishVTrash, currentMode: Modes.Training},
  },
  {
    id: 'fishvtrash-training-init2',
    textFn: () => {
      return I18n.t('fishvtrash-training-init2');
    },
    when: {appMode: AppMode.FishVTrash, currentMode: Modes.Training},
    arrow: 'BotRight',
  },
  {
    id: 'fishvtrash-training-init3',
    textFn: () => {
      return I18n.t('fishvtrash-training-init3');
    },
    when: {appMode: AppMode.FishVTrash, currentMode: Modes.Training},
  },
  {
    id: 'fishvtrash-training-init4',
    textFn: () => I18n.t('fishvtrash-training-init4'),
    when: {appMode: AppMode.FishVTrash, currentMode: Modes.Training},
    style: 'Center',
    arrow: 'LowerCenter',
  },
  {
    id: 'fishvtrash-training-pause1',
    textFn: () => I18n.t('fishvtrash-training-pause1'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 5;
      },
    },
    style: 'Info',
    image: trashBottleImage,
    imageRole: 'bottle',
    imageStyle: imageStyleOverrides.bottle,
  },
  {
    id: 'fishvtrash-training-pause2',
    textFn: () => I18n.t('fishvtrash-training-pause2'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 5;
      },
    },
  },
  {
    id: 'fishvtrash-training-pause3',
    textFn: () => I18n.t('fishvtrash-training-pause3'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 15;
      },
    },
    style: 'Info',
    image: trashCanImage,
    imageRole: 'can',
    imageStyle: imageStyleOverrides.can,
  },
  {
    id: 'fishvtrash-training-pause4',
    textFn: () => I18n.t('fishvtrash-training-pause4'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 15;
      },
    },
  },
  {
    id: 'fishvtrash-training-pause5',
    textFn: () => I18n.t('fishvtrash-training-pause5'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 30;
      },
    },
  },
  {
    id: 'fishvtrash-predicting-init1',
    textFn: () => I18n.t('fishvtrash-predicting-init1'),
    when: {appMode: AppMode.FishVTrash, currentMode: Modes.Predicting},
  },
  {
    id: 'fishvtrash-predicting-init2',
    textFn: () => I18n.t('fishvtrash-predicting-init2'),
    when: {appMode: AppMode.FishVTrash, currentMode: Modes.Predicting},
  },
  {
    id: 'fishvtrash-predicting-init3',
    textFn: () => I18n.t('fishvtrash-predicting-init3'),
    when: {appMode: AppMode.FishVTrash, currentMode: Modes.Predicting},
    noDimBackground: true,
    arrow: 'LowerRight',
  },
  {
    id: 'fishvtrash-pond-init1',
    textFn: () => I18n.t('fishvtrash-pond-init1'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Pond,
      fn: (state: State) => {
        return !!(state.fishData && state.totalPondFish !== null);
      },
    },
  },
  {
    id: 'fishvtrash-pond-recall',
    textFn: () => I18n.t('fishvtrash-pond-recall'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Pond,
      fn: (state: State) => {
        return !!(state.fishData && state.totalPondFish !== null);
      },
    },
    arrow: 'UpperRight',
  },
  {
    id: 'fishvtrash-pond-init2',
    textFn: () => I18n.t('fishvtrash-pond-init2'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Pond,
      fn: pondButtonsShown,
    },
    arrow: 'LowerLeft',
  },
  {
    id: 'fishvtrash-pond-init3',
    textFn: () => I18n.t('fishvtrash-pond-init3'),
    when: {
      appMode: AppMode.FishVTrash,
      currentMode: Modes.Pond,
      fn: pondButtonsShown,
    },
    arrow: 'LowerRight',
  },
  {
    id: 'creaturesvtrashdemo-predicting-init1',
    textFn: () => I18n.t('creaturesvtrashdemo-predicting-init1'),
    when: {appMode: AppMode.CreaturesVTrashDemo, currentMode: Modes.Predicting},
  },
  {
    id: 'creaturesvtrashdemo-predicting-init2',
    textFn: () => I18n.t('creaturesvtrashdemo-predicting-init2'),
    when: {appMode: AppMode.CreaturesVTrashDemo, currentMode: Modes.Predicting},
  },
  {
    id: 'creaturesvtrashdemo-predicting-init3',
    textFn: () => I18n.t('creaturesvtrashdemo-predicting-init3'),
    when: {appMode: AppMode.CreaturesVTrashDemo, currentMode: Modes.Predicting},
  },
  {
    id: 'creaturesvtrashdemo-predicting-init4',
    textFn: () => I18n.t('creaturesvtrashdemo-predicting-init4'),
    when: {appMode: AppMode.CreaturesVTrashDemo, currentMode: Modes.Predicting},
    noDimBackground: true,
    arrow: 'LowerRight',
  },
  {
    id: 'creaturesvtrashdemo-predicting-pause1',
    textFn: () => I18n.t('creaturesvtrashdemo-predicting-pause1'),
    when: {
      appMode: AppMode.CreaturesVTrashDemo,
      currentMode: Modes.Predicting,
      isPaused: true,
    },
  },
  {
    id: 'creaturesvtrashdemo-predicting-pause2',
    textFn: () => I18n.t('creaturesvtrashdemo-predicting-pause2'),
    when: {
      appMode: AppMode.CreaturesVTrashDemo,
      currentMode: Modes.Predicting,
      isPaused: true,
    },
  },
  {
    id: 'creaturesvtrashdemo-predicting-pause3',
    textFn: () => I18n.t('creaturesvtrashdemo-predicting-pause3'),
    when: {
      appMode: AppMode.CreaturesVTrashDemo,
      currentMode: Modes.Predicting,
      isPaused: true,
    },
  },
  {
    id: 'creaturesvtrashdemo-predicting-pause4',
    textFn: () => I18n.t('creaturesvtrashdemo-predicting-pause4'),
    when: {
      appMode: AppMode.CreaturesVTrashDemo,
      currentMode: Modes.Predicting,
      isPaused: true,
      // The arrow points at Continue, which appears a moment after the pause.
      fn: (state: State) => !!state.canSkipPredict,
    },
    noDimBackground: true,
    arrow: 'LowerRight',
  },
  {
    id: 'creaturesvtrash-training-init1',
    textFn: () => I18n.t('creaturesvtrash-training-init1'),
    when: {appMode: AppMode.CreaturesVTrash, currentMode: Modes.Training},
  },
  {
    id: 'creaturesvtrash-training-init2',
    textFn: () => I18n.t('creaturesvtrash-training-init2'),
    when: {
      appMode: AppMode.CreaturesVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 5;
      },
    },
    style: 'Info',
    image: seahorseImage,
    imageRole: 'seahorse',
    imageStyle: imageStyleOverrides.seahorse,
  },
  {
    id: 'creaturesvtrash-training-init3',
    textFn: () => I18n.t('creaturesvtrash-training-init3'),
    when: {
      appMode: AppMode.CreaturesVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 5;
      },
    },
  },
  {
    id: 'creaturesvtrash-training-init4',
    textFn: () => I18n.t('creaturesvtrash-training-init4'),
    when: {
      appMode: AppMode.CreaturesVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 15;
      },
    },
    style: 'Info',
    image: turtleImage,
    imageRole: 'turtle',
    imageStyle: imageStyleOverrides.turtle,
  },
  {
    id: 'creaturesvtrash-training-init5',
    textFn: () => I18n.t('creaturesvtrash-training-init5'),
    when: {
      appMode: AppMode.CreaturesVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 15;
      },
    },
  },
  {
    id: 'creaturesvtrash-training-init6',
    textFn: () => I18n.t('creaturesvtrash-training-init6'),
    when: {
      appMode: AppMode.CreaturesVTrash,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 30;
      },
    },
  },
  {
    id: 'creaturesvtrash-predicting-init1',
    textFn: () => I18n.t('creaturesvtrash-predicting-init1'),
    when: {appMode: AppMode.CreaturesVTrash, currentMode: Modes.Predicting},
  },
  {
    id: 'creaturesvtrash-pond-init1',
    textFn: () => I18n.t('creaturesvtrash-pond-init1'),
    when: {
      appMode: AppMode.CreaturesVTrash,
      currentMode: Modes.Pond,
      fn: (state: State) => {
        return !!(state.fishData && state.totalPondFish !== null);
      },
    },
  },
  {
    id: 'fishshort-words-init1',
    textFn: () => I18n.t('fishshort-words-init1'),
    when: {appMode: AppMode.FishShort, currentMode: Modes.Words},
  },
  {
    id: 'fishshort-words-init2',
    textFn: () => I18n.t('fishshort-words-init2'),
    when: {appMode: AppMode.FishShort, currentMode: Modes.Words},
  },
  {
    id: 'fishshort-words-training-pause1',
    textFn: () => I18n.t('fishshort-words-training-pause1'),
    when: {
      appMode: AppMode.FishShort,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 10;
      },
    },
  },
  {
    id: 'fishshort-words-training-pause2',
    textFn: () => I18n.t('fishshort-words-training-pause2'),
    when: {
      appMode: AppMode.FishShort,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 30;
      },
    },
  },
  {
    id: 'fishshort-predicting-init1',
    textFn: (state?: State) =>
      I18n.t('fishshort-predicting-init1', {
        word: state?.word?.toLowerCase(),
      }),
    when: {appMode: AppMode.FishShort, currentMode: Modes.Predicting},
  },
  {
    id: 'fishshort-predicting-init2',
    textFn: (state?: State) =>
      I18n.t('fishshort-predicting-init2', {
        word: state?.word?.toLowerCase(),
      }),
    when: {appMode: AppMode.FishShort, currentMode: Modes.Predicting},
  },
  {
    id: 'fishshort-pond-init1',
    textFn: (state?: State) =>
      I18n.t('fishshort-pond-init1', {
        n: state?.fishData.length,
        word: state?.word?.toLowerCase(),
      }),
    when: {
      appMode: AppMode.FishShort,
      currentMode: Modes.Pond,
      fn: (state: State) => {
        return !!(state.fishData && state.totalPondFish !== null);
      },
    },
  },
  {
    id: 'fishshort-pond-init2',
    textFn: () => I18n.t('fishshort-pond-init2'),
    when: {
      appMode: AppMode.FishShort,
      currentMode: Modes.Pond,
      fn: (state: State) => {
        return !!(state.fishData && state.totalPondFish !== null);
      },
    },
    arrow: 'UpperFarRight',
  },
  {
    id: 'fishlong-words-init1',
    textFn: () => I18n.t('fishlong-words-init1'),
    when: {appMode: AppMode.FishLong, currentMode: Modes.Words},
  },
  {
    id: 'fishlong-words-init2',
    textFn: () => I18n.t('fishlong-words-init2'),
    when: {appMode: AppMode.FishLong, currentMode: Modes.Words},
  },
  {
    id: 'fishlong-training-pause1',
    textFn: () => I18n.t('fishlong-training-pause1'),
    when: {
      appMode: AppMode.FishLong,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount > 5;
      },
    },
  },
  {
    id: 'fishlong-training-pause2',
    textFn: () => I18n.t('fishlong-training-pause2'),
    when: {
      appMode: AppMode.FishLong,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 30;
      },
    },
  },
  {
    id: 'fishlong-training-pause3',
    textFn: () => I18n.t('fishlong-training-pause3'),
    when: {
      appMode: AppMode.FishLong,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 50;
      },
    },
  },
  {
    id: 'fishlong-training-pause4',
    textFn: () => I18n.t('fishlong-training-pause4'),
    when: {
      appMode: AppMode.FishLong,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 100;
      },
    },
  },
  {
    id: 'fishlong-training-many',
    textFn: () => I18n.t('fishlong-training-many'),
    when: {
      appMode: AppMode.FishLong,
      currentMode: Modes.Training,
      fn: (state: State) => {
        return state.yesCount + state.noCount >= 300;
      },
    },
  },
  {
    id: 'fishlong-predicting-init1',
    textFn: (state?: State) =>
      I18n.t('fishlong-predicting-init1', {
        word: state?.word?.toLowerCase(),
      }),
    when: {appMode: AppMode.FishLong, currentMode: Modes.Predicting},
  },
  {
    id: 'fishlong-predicting-init2',
    textFn: (state?: State) =>
      I18n.t('fishlong-predicting-init2', {
        word: state?.word?.toLowerCase(),
      }),
    when: {appMode: AppMode.FishLong, currentMode: Modes.Predicting},
  },
  {
    id: 'fishlong-pond-init1',
    textFn: (state?: State) =>
      I18n.t('fishlong-pond-init1', {
        n: state?.fishData.length,
        word: state?.word?.toLowerCase(),
      }),
    when: {
      appMode: AppMode.FishLong,
      currentMode: Modes.Pond,
      fn: (state: State) => {
        return !!(state.fishData && state.totalPondFish !== null);
      },
    },
  },
  {
    id: 'fishlong-pond-init2',
    textFn: () => I18n.t('fishlong-pond-init2'),
    when: {
      appMode: AppMode.FishLong,
      currentMode: Modes.Pond,
      fn: pondButtonsShown,
    },
    arrow: 'LowerLeft',
  },
  {
    id: 'fishlong-pond-init3',
    textFn: () => I18n.t('fishlong-pond-init3'),
    when: {
      appMode: AppMode.FishLong,
      currentMode: Modes.Pond,
      fn: pondButtonsShown,
    },
    arrow: 'LowishRight',
  },
];

export default guidesHoc;
