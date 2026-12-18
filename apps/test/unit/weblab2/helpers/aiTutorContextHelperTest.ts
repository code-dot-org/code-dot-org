import {MultiFileSource, ProjectFileType} from '@cdo/apps/lab2/types';
import {AiTutorWebLab2ContextHelper} from '@cdo/apps/weblab2/helpers/aiTutorContextHelper';

const script = {id: 'a', name: 'script.js', contents: 'go();', folderId: '0'};
const helpers = {
  id: 'b',
  name: 'helpers.js',
  contents: 'function go() {}',
  folderId: '0',
  type: ProjectFileType.SUPPORT,
};

async function hiddenContext(source: MultiFileSource) {
  const helper = new AiTutorWebLab2ContextHelper();
  helper.setAiTutorContext({
    source,
    longInstructions: 'Fix the loop.',
    hasEdited: true,
    hasRun: true,
  });
  return helper.getHiddenContextCallback()();
}

describe('AiTutorWebLab2ContextHelper', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('ends by naming the files the student cannot see', async () => {
    const context = await hiddenContext({
      folders: {},
      files: {a: script, b: helpers},
    });
    expect(context).toContain(
      'helpers.js is not visible to the student:\nfilename: helpers.js'
    );
    expect(context).toMatch(
      /Here are the instructions: Fix the loop\.\n\nThe student cannot see or open these files: helpers\.js\. .*built into the level\.$/
    );
  });

  it('says nothing about hidden files when every file is visible', async () => {
    const context = await hiddenContext({folders: {}, files: {a: script}});
    expect(context).not.toContain('cannot see');
    expect(context).toMatch(/Here are the instructions: Fix the loop\.$/);
  });
});
