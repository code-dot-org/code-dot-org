// The effects of a project, to move between: what the Effects mode's header
// name opens, and what the mode opens on when no effect has been yet
// (specs/SHELL_PLAN.md, "Modes").

import {activateFile} from '@code-dot-org/codebridge';

import {requestFileAct} from '../files/fileActs';
import {useWorldSources} from '../files/useWorldSources';
import {fileIdAt} from '../runtime/projectFiles';

import {EffectPicker} from './EffectPicker';

export interface EffectSwitcherProps {
  /** The effect's file open now, if one is. */
  currentId?: string;
  onClose: () => void;
  isReadOnly: boolean;
}

export const EffectSwitcher = ({
  currentId,
  onClose,
  isReadOnly,
}: EffectSwitcherProps) => {
  const {currentSources, updateSources} = useWorldSources();
  return (
    <EffectPicker
      title="Effects"
      currentId={currentId}
      onPick={path => {
        const fileId = fileIdAt(currentSources.source, `${path}.effect`);
        onClose();
        if (fileId) {
          updateSources({
            ...currentSources,
            source: activateFile(currentSources.source, fileId),
          });
        }
      }}
      onNew={() => {
        onClose();
        void requestFileAct({act: 'make', folder: 'effects'});
      }}
      onImported={(path, source) => {
        const fileId = fileIdAt(source, `${path}.effect`);
        onClose();
        if (fileId) {
          updateSources({
            ...currentSources,
            source: activateFile(source, fileId),
          });
        }
      }}
      onClose={onClose}
      isReadOnly={isReadOnly}
    />
  );
};
