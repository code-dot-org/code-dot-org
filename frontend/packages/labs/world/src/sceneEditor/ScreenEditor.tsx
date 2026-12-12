// A screen, opened: the scene editor over the screen, which is a scene document
// with the game's values beside it on the Main Screen
// (specs/SCREEN_SCENE_PLAN.md, step 4). Its own workspace is the third view,
// as a scene's is, and holds the game's hats.

import {useMemo} from 'react';

import type {CustomEditorProps} from '@code-dot-org/codebridge';

import {useWorldSources} from '../files/useWorldSources';
import {filePath} from '../runtime/projectFiles';

import {screenDocumentFor} from './sceneDocument';
import {SceneEditor} from './SceneEditor';

export const ScreenEditor = (props: CustomEditorProps) => {
  const {currentSources} = useWorldSources();
  const path = filePath(currentSources.source, props.fileId) ?? '';
  const document = useMemo(() => screenDocumentFor(path), [path]);
  return <SceneEditor {...props} document={document} />;
};

export default ScreenEditor;
