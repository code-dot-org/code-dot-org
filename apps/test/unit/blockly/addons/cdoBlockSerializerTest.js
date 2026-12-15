import {registerCustomProcedureBlocks} from '@cdo/apps/blockly/utils/blocks/register';

import setBlocklyGlobal from '../../../util/setupBlocklyGlobal';

setBlocklyGlobal();
registerCustomProcedureBlocks();

describe('CdoBlockSerializer', () => {
  it('reloads a workspace with a top-level call after its definition', () => {
    const workspace = new Blockly.Workspace();
    const xml = `<xml>
      <block type="procedures_defnoreturn"><field name="NAME">draw</field></block>
      <block type="procedures_callnoreturn" disabled-reasons="ORPHANED">
        <mutation name="draw"></mutation>
      </block>
    </xml>`;
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), workspace);

    const state = Blockly.serialization.workspaces.save(workspace);
    Blockly.serialization.workspaces.load(state, workspace);

    expect(workspace.getTopBlocks(true).map(block => block.type)).toEqual([
      'procedures_defnoreturn',
      'procedures_callnoreturn',
    ]);
    workspace.dispose();
  });
});
