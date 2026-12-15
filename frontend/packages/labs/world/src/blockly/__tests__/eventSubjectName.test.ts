// What a rule's event calls the actor it happens to: kept in the event's
// row, and read into its meta for the hat to name `subject actor` by.

import {describe, expect, it} from 'vitest';

import {
  readMember,
  writeMember,
  type ActorMember,
} from '../../actors/actorData';
import {importRules} from '../../actors/enhance/actorPatch';
import {EMPTY_APP_PROJECT} from '../../fixtures/scenarios';
import {projectFiles} from '../../runtime/projectFiles';
import {projectRuleMetas} from '../projectModules';

const EVENT: ActorMember = {
  id: 'event-0',
  kind: 'event',
  parts: [{kind: 'label', text: 'collects'}],
  subject: 'collector',
};

describe('an event’s subject name', () => {
  it('is kept in its row, and read back', () => {
    const row = writeMember(EVENT);
    expect(JSON.parse(row.data as string)).toEqual({subject: 'collector'});
    expect(readMember(row, 0)).toEqual(EVENT);
  });

  it('is left out of a row whose event names none', () => {
    const unnamed: ActorMember = {...EVENT};
    delete unnamed.subject;
    const row = writeMember(unnamed);
    expect(row.data).toBeUndefined();
    expect(readMember(row, 0)).toEqual(unnamed);
  });

  it('is what a handler of collects calls its subject', () => {
    const source = importRules(EMPTY_APP_PROJECT, ['Collection']);
    const collection = projectRuleMetas(projectFiles(source)).find(
      rule => rule.name === 'Collection',
    )!;
    expect(
      collection.events.find(event => event.name === 'collects')?.subjectName,
    ).toBe('collector');
    expect(
      collection.events.find(event => event.name === 'is collected by')
        ?.subjectName,
    ).toBe('collected');
  });
});
