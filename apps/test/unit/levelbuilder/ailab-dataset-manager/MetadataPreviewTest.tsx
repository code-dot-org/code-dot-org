import {render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';

import {
  buildMetadata,
  draftFromCsv,
} from '@cdo/apps/levelbuilder/ailab-dataset-manager/datasetDraft';
import MetadataPreview from '@cdo/apps/levelbuilder/ailab-dataset-manager/MetadataPreview';

const CSV_DRAFT = draftFromCsv('fitness.csv', [
  {ID: 'A1', Steps: '4000', 'Day Type': 'Rest Day'},
  {ID: 'A2', Steps: '9000', 'Day Type': 'Active Day'},
]);

const DRAFT = {
  ...CSV_DRAFT,
  id: 'fitness_app',
  description: 'Days of exercise.',
  columns: CSV_DRAFT.columns.map(column => ({
    ...column,
    description: `About ${column.id}`,
  })),
};

describe('MetadataPreview', () => {
  it('shows the metadata file the draft saves', () => {
    render(<MetadataPreview draft={DRAFT} />);

    const shown = JSON.parse(screen.getByText(/"fields":/).textContent!);
    expect(shown).toEqual(JSON.parse(JSON.stringify(buildMetadata(DRAFT))));
    expect(shown).toMatchObject({
      name: 'fitness_app',
      card: {description: 'Days of exercise.'},
      defaultLabelColumn: 'Day Type',
      defaultIdColumn: 'ID',
      fields: [
        {type: 'categorical', id: 'ID', description: 'About ID'},
        {type: 'numerical', id: 'Steps', description: 'About Steps'},
        {type: 'categorical', id: 'Day Type', description: 'About Day Type'},
      ],
    });
  });
});
