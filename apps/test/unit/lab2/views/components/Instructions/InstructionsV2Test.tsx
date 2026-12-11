import {ThemeProvider} from '@code-dot-org/component-library/common/contexts';
import {render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import {LevelProperties, ObjectivesChecklist} from '@cdo/apps/lab2/types';
import Instructions from '@cdo/apps/lab2/views/components/Instructions/InstructionsV2';

jest.mock('@cdo/apps/lab2/views/components/TextToSpeech', () => ({
  __esModule: true,
  default: ({ttsOverride}: {ttsOverride?: string}) => (
    <div>Reads: {ttsOverride ?? 'the panel'}</div>
  ),
}));
jest.mock(
  '@cdo/apps/lab2/views/components/Instructions/MainInstructionsContent',
  () => ({
    __esModule: true,
    default: ({instructionsText}: {instructionsText: string}) => (
      <div>{instructionsText}</div>
    ),
  })
);
jest.mock(
  '@cdo/apps/lab2/views/components/Instructions/PredictQuestion',
  () => ({__esModule: true, default: () => null})
);

const LEVEL_PROPERTIES = {
  id: 1,
  name: 'level',
  appName: 'music',
  longInstructions: 'Drag a block.',
  offerBrowserTts: true,
  ttsLongInstructionsOverride: 'Drag one block.',
} as LevelProperties;

function renderInstructions(
  props: {dynamicInstructions?: string; objectives?: ObjectivesChecklist} = {}
) {
  render(
    <ThemeProvider>
      <Instructions
        levelProperties={LEVEL_PROPERTIES}
        isRunning={false}
        hasRun={false}
        hasEdited={false}
        hideNavigation
        {...props}
      />
    </ThemeProvider>
  );
}

describe('Instructions read-aloud', () => {
  it('reads the override in place of the long instructions', () => {
    renderInstructions();
    expect(screen.getByText('Reads: Drag one block.')).toBeInTheDocument();
  });

  it('reads dynamic instructions as shown', () => {
    renderInstructions({dynamicInstructions: 'Now add a loop.'});
    expect(screen.getByText('Reads: the panel')).toBeInTheDocument();
  });

  it('reads the instructions as shown when a checklist follows them', () => {
    renderInstructions({
      objectives: {
        items: [{text: 'Add a block.', done: false}],
        allDone: false,
      },
    });
    expect(screen.getByText('Reads: the panel')).toBeInTheDocument();
  });
});
