import {getIsLevelEditMode} from '@cdo/apps/lab2/projects/utils';

describe('lab2 project utils', () => {
  let script: HTMLScriptElement | undefined;

  function setAppOptions(appOptions: object) {
    script = document.createElement('script');
    script.dataset.appoptions = JSON.stringify(appOptions);
    document.body.appendChild(script);
  }

  afterEach(() => {
    script?.remove();
    script = undefined;
  });

  describe('getIsLevelEditMode', () => {
    it('is false without app options, and for a student on a level', () => {
      expect(getIsLevelEditMode()).toBe(false);
      setAppOptions({levelId: 1});
      expect(getIsLevelEditMode()).toBe(false);
    });

    it.each(['start_sources', 'toolbox_blocks', 'widget2_sources'])(
      'is true when editing %s',
      editBlocks => {
        setAppOptions({levelId: 1, editBlocks});
        expect(getIsLevelEditMode()).toBe(true);
      }
    );

    it('is true when editing an exemplar', () => {
      setAppOptions({levelId: 1, isEditingExemplar: true});
      expect(getIsLevelEditMode()).toBe(true);
    });

    it('is false when viewing an exemplar', () => {
      setAppOptions({levelId: 1, isViewingExemplar: true});
      expect(getIsLevelEditMode()).toBe(false);
    });
  });
});
