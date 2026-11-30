import _ from 'lodash';
import {combineReducers} from 'redux';
import sinon from 'sinon'; // eslint-disable-line no-restricted-imports

import * as assetPrefix from '@cdo/apps/assetManagement/assetPrefix';
import {EMPTY_IMAGE} from '@cdo/apps/p5lab/constants';
import reducer, {
  START_LOADING_FROM_SOURCE,
  DONE_LOADING_FROM_SOURCE,
  FAILED_LOADING_FROM_SOURCE,
  isLoadFromSourceSettled,
  loadAnimationFromSource,
  animationSourceUrl,
  setInitialAnimationList,
  deleteAnimation,
  cloneAnimation,
  addBlankAnimation,
  addLibraryAnimation,
  withAbsoluteSourceUrls,
  appendBlankFrame,
  appendLibraryFrames,
  appendCustomFrames,
  saveAnimation,
} from '@cdo/apps/p5lab/redux/animationList';
import animationTab from '@cdo/apps/p5lab/redux/animationTab';
import {
  getStore,
  registerReducers,
  stubRedux,
  restoreRedux,
} from '@cdo/apps/redux';
import commonReducers from '@cdo/apps/redux/commonReducers';
import pageConstantsReducer, {
  setPageConstants,
} from '@cdo/apps/redux/pageConstants';

import {expect} from '../../../util/reconfiguredChai'; // eslint-disable-line no-restricted-imports
import {createStore} from '../../../util/redux';
import {setExternalGlobals} from '../../../util/testUtils';

jest.mock('@cdo/apps/imageUtils', () => {
  const actual = jest.requireActual('@cdo/apps/imageUtils');
  return {
    ...actual,
    fetchURLAsBlob: jest.fn((...args) => actual.fetchURLAsBlob(...args)),
    dataURIToSourceSize: jest.fn((...args) =>
      actual.dataURIToSourceSize(...args)
    ),
  };
});
const imageUtils = jest.requireMock('@cdo/apps/imageUtils');

const project = require('@cdo/apps/code-studio/initApp/project');

describe('animationList', function () {
  setExternalGlobals(beforeEach, afterEach);
  beforeEach(() => {
    stubRedux();
    registerReducers({pageConstants: pageConstantsReducer});
    getStore().dispatch(
      setPageConstants({
        isCurriculumLevel: true,
      })
    );
  });
  afterEach(() => {
    restoreRedux();
  });
  describe('animationSourceUrl', function () {
    const key = 'foo';

    beforeAll(() => assetPrefix.init({}));

    it(`returns the sourceUrl from props if it exists and is not an uploaded image`, function () {
      const props = {sourceUrl: 'bar'};
      expect(animationSourceUrl(key, props, '123')).to.equal('bar');
    });

    it(`returns the sourceUrl from props if it exists and contains the version`, function () {
      const props = {sourceUrl: '/v3/animations/test?version=bar'};
      expect(animationSourceUrl(key, props, '123')).to.equal(
        '/v3/animations/test?version=bar'
      );
    });

    it(`returns the sourceUrl from props if it exists in a different channel`, function () {
      const props = {sourceUrl: '/v3/animations/456/789'};
      expect(animationSourceUrl(key, props, '123')).to.equal(
        '/v3/animations/456/789'
      );
    });

    it(`returns the sourceUrl from a non-deleted, uploaded animation with the version`, function () {
      const props = {sourceUrl: '/v3/animations/123/foo', version: 'alpha'};
      expect(animationSourceUrl(key, props, '123')).to.equal(
        '/v3/animations/123/foo?version=alpha'
      );
    });

    it(`returns the sourceUrl from a deleted, uploaded animation with the version`, function () {
      const props = {sourceUrl: '/v3/animations/123/bar', version: 'beta'};
      expect(animationSourceUrl(key, props, '123')).to.equal(
        '/v3/animations/123/bar?version=beta'
      );
    });

    it(`returns the sourceUrl from a non-deleted, uploaded animation with no version specified`, function () {
      const props = {sourceUrl: '/v3/animations/123/foo'};
      expect(animationSourceUrl(key, props, '123')).to.equal(
        '/v3/animations/123/foo?version=latestVersion'
      );
    });

    it(`returns the sourceUrl from a deleted, uploaded animation with no version specified`, function () {
      const props = {sourceUrl: '/v3/animations/123/bar'};
      expect(animationSourceUrl(key, props, '123')).to.equal(
        '/v3/animations/123/bar?version=latestVersion'
      );
    });

    it(`returns the sourceUrl passed through the media proxy if it's an absolute url`, function () {
      const insecureProps = {sourceUrl: 'http://bar'};
      expect(animationSourceUrl(key, insecureProps, '123')).to.equal(
        `//${document.location.host}/media?u=http%3A%2F%2Fbar`
      );

      const secureProps = {sourceUrl: 'https://bar'};
      expect(animationSourceUrl(key, secureProps, '123')).to.equal(
        `//${document.location.host}/media?u=https%3A%2F%2Fbar`
      );
    });

    it(`constructs a sourceUrl from key, version, and project if one isn't provided`, function () {
      const props = {sourceUrl: null, version: 'test-version'};
      expect(animationSourceUrl(key, props, '123')).to.equal(
        '/v3/animations/fake_id/foo.png?version=test-version'
      );
    });

    it(`has empty version queryParam when version is falsy`, function () {
      let nullProps = {sourceUrl: null, version: null};
      expect(animationSourceUrl(key, nullProps, '123')).to.equal(
        '/v3/animations/fake_id/foo.png?version='
      );

      let undefinedProps = {sourceUrl: null, version: undefined};
      expect(animationSourceUrl(key, undefinedProps, '123')).to.equal(
        '/v3/animations/fake_id/foo.png?version='
      );

      let falseProps = {sourceUrl: null, version: false};
      expect(animationSourceUrl(key, falseProps, '123')).to.equal(
        '/v3/animations/fake_id/foo.png?version='
      );

      let zeroProps = {sourceUrl: null, version: 0};
      expect(animationSourceUrl(key, zeroProps, '123')).to.equal(
        '/v3/animations/fake_id/foo.png?version='
      );
    });
  });

  describe('loadAnimationFromSource', function () {
    const key = 'foo';
    let store;

    beforeEach(function () {
      store = createStore(combineReducers({animationList: reducer}), {
        animationList: {
          orderedKeys: [key],
          propsByKey: {
            [key]: {
              sourceUrl: 'anything (we stub this)',
            },
          },
        },
      });
    });

    describe('a file that downloads but does not decode', () => {
      const settled = async () => {
        for (let i = 0; i < 50; i++) {
          const props = store.getState().animationList.propsByKey[key];
          if (isLoadFromSourceSettled(props)) {
            return;
          }
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      };
      beforeEach(() => {
        imageUtils.fetchURLAsBlob.mockImplementationOnce((url, callback) =>
          callback(null, new Blob(['not an image']))
        );
        imageUtils.dataURIToSourceSize.mockImplementationOnce(() =>
          Promise.reject(new Error('decode'))
        );
      });

      it('is marked failed', async () => {
        store.dispatch(loadAnimationFromSource(key));
        await settled();
        const props = store.getState().animationList.propsByKey[key];
        expect(props.loadedFromSource).to.be.false;
        expect(isLoadFromSourceSettled(props)).to.be.true;
        expect(props.loadFailure).to.deep.equal({reason: 'notImage'});
      });
    });

    it('clears a failed load when a new load of the image starts', async () => {
      imageUtils.fetchURLAsBlob.mockImplementationOnce((url, callback) =>
        callback(new Error('URL a.png responded with code 404'))
      );
      store.dispatch(loadAnimationFromSource(key));
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(store.getState().animationList.propsByKey[key].loadFailed).to.be
        .true;
      // The next request stays unanswered.
      imageUtils.fetchURLAsBlob.mockImplementationOnce(() => undefined);
      store.dispatch(loadAnimationFromSource(key));
      const props = store.getState().animationList.propsByKey[key];
      expect(props.loadFailed).to.be.false;
      expect(props.loadFailure).to.be.undefined;
    });

    it('ignores the failure of a load that a newer load replaced', async () => {
      let failFirst = () => undefined;
      imageUtils.fetchURLAsBlob.mockImplementationOnce((url, callback) => {
        failFirst = () =>
          callback(new Error('URL a.png responded with code 404'));
      });
      store.dispatch(loadAnimationFromSource(key));
      // The newer request stays unanswered.
      imageUtils.fetchURLAsBlob.mockImplementationOnce(() => undefined);
      store.dispatch(loadAnimationFromSource(key));
      failFirst();
      const props = store.getState().animationList.propsByKey[key];
      expect(props.loadFailed).to.be.false;
      expect(isLoadFromSourceSettled(props)).to.be.false;
    });

    describe('a file that does not download', () => {
      const loadFailing = async error => {
        imageUtils.fetchURLAsBlob.mockImplementationOnce((url, callback) =>
          callback(error)
        );
        store.dispatch(loadAnimationFromSource(key));
        await new Promise(resolve => setTimeout(resolve, 0));
        return store.getState().animationList.propsByKey[key];
      };

      it('records the status it was answered with', async () => {
        const props = await loadFailing(
          new Error('URL /v3/assets/c/a.png responded with code 404')
        );
        expect(isLoadFromSourceSettled(props)).to.be.true;
        expect(props.loadFailure).to.deep.equal({
          reason: 'httpError',
          status: 404,
        });
      });

      it('records a request that got no answer as a network failure', async () => {
        const props = await loadFailing(
          new Error('Error 0 occurred while receiving the document.')
        );
        expect(props.loadFailure).to.deep.equal({reason: 'network'});
      });
    });

    it('sets the loadedFromSource flag', function () {
      expect(store.getState().animationList.propsByKey[key].loadedFromSource).to
        .be.undefined;
      store.dispatch({type: START_LOADING_FROM_SOURCE, key});
      expect(store.getState().animationList.propsByKey[key].loadedFromSource).to
        .be.false;
      store.dispatch({
        type: DONE_LOADING_FROM_SOURCE,
        key,
      });
      expect(store.getState().animationList.propsByKey[key].loadedFromSource).to
        .be.true;
    });

    it('marks a failed load settled, and a new load clears the mark', function () {
      const props = () => store.getState().animationList.propsByKey[key];
      store.dispatch({type: START_LOADING_FROM_SOURCE, key});
      expect(isLoadFromSourceSettled(props())).to.be.false;
      store.dispatch({type: FAILED_LOADING_FROM_SOURCE, key});
      expect(props().loadedFromSource).to.be.false;
      expect(isLoadFromSourceSettled(props())).to.be.true;
      store.dispatch({type: START_LOADING_FROM_SOURCE, key});
      expect(isLoadFromSourceSettled(props())).to.be.false;
      store.dispatch({type: DONE_LOADING_FROM_SOURCE, key});
      expect(isLoadFromSourceSettled(props())).to.be.true;
    });

    it('populates animation blob', function () {
      expect(store.getState().animationList.propsByKey[key].blob).to.be
        .undefined;
      store.dispatch({type: START_LOADING_FROM_SOURCE, key});
      expect(store.getState().animationList.propsByKey[key].blob).to.be
        .undefined;
      store.dispatch({
        type: DONE_LOADING_FROM_SOURCE,
        key,
        blob: new Blob([]),
      });
      expect(store.getState().animationList.propsByKey[key].blob).not.to.be
        .undefined;
    });

    it('populates animation dataURI', function () {
      expect(store.getState().animationList.propsByKey[key].dataURI).to.be
        .undefined;
      store.dispatch({type: START_LOADING_FROM_SOURCE, key});
      expect(store.getState().animationList.propsByKey[key].dataURI).to.be
        .undefined;
      store.dispatch({
        type: DONE_LOADING_FROM_SOURCE,
        key,
        dataURI: EMPTY_IMAGE,
      });
      expect(store.getState().animationList.propsByKey[key].dataURI).not.to.be
        .undefined;
    });

    it('populates animation sourceSize', function () {
      expect(store.getState().animationList.propsByKey[key].sourceSize).to.be
        .undefined;
      store.dispatch({type: START_LOADING_FROM_SOURCE, key});
      expect(store.getState().animationList.propsByKey[key].sourceSize).to.be
        .undefined;
      store.dispatch({
        type: DONE_LOADING_FROM_SOURCE,
        key,
        sourceSize: {x: 1, y: 1},
      });
      expect(store.getState().animationList.propsByKey[key].sourceSize).not.to
        .be.undefined;
    });
  });

  let createAnimationList = function (count, v3Sources = false) {
    let orderedKeys = [];
    let propsByKey = {};
    let baseKey = 'animation';
    for (let i = 1; i <= count; i++) {
      let key = baseKey + '_' + i;
      orderedKeys.push(key);

      propsByKey[key] = {
        name: key,
        sourceUrl: v3Sources ? 'source/v3/url' : null,
        frameSize: {x: 100, y: 100},
        frameCount: 1,
        looping: true,
        frameDelay: 4,
        version: null,
      };
    }
    return {orderedKeys: orderedKeys, propsByKey: propsByKey};
  };

  describe('action: set initial animationList', function () {
    let server, store;
    beforeEach(function () {
      project.getCurrentId.returns('123');
      server = sinon.fakeServer.create();
      server.respondWith('imageBody');
      store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
    });

    afterEach(function () {
      server.restore();
    });

    it('when animationList has 1 item, currentAnimations.ANIMATION should be the animation', function () {
      const key0 = 'animation_1';
      let animationList = createAnimationList(1);

      store.dispatch(setInitialAnimationList(animationList));
      expect(
        store.getState().animationTab.currentAnimations.ANIMATION
      ).to.equal(key0);
    });

    it('when animationList has multiple items, currentAnimations.ANIMATION should be the first animation', function () {
      const key0 = 'animation_1';
      let animationList = createAnimationList(2);

      store.dispatch(setInitialAnimationList(animationList));
      expect(
        store.getState().animationTab.currentAnimations.ANIMATION
      ).to.equal(key0);
    });

    it('when animationList has 0 items, currentAnimations.ANIMATION should be the empty string', function () {
      let animationList = {
        orderedKeys: [],
        propsByKey: {},
      };
      store.dispatch(setInitialAnimationList(animationList));
      expect(
        store.getState().animationTab.currentAnimations.ANIMATION
      ).to.equal('');
    });

    it('should not initialize with multiple animations of the same name', function () {
      let animationList = createAnimationList(3);
      animationList.propsByKey['animation_1'].name = 'cat';
      animationList.propsByKey['animation_3'].name = 'cat';
      store.dispatch(setInitialAnimationList(animationList));

      expect(
        store.getState().animationList.propsByKey['animation_1'].name
      ).to.equal('cat');
      expect(
        store.getState().animationList.propsByKey['animation_2'].name
      ).to.equal('animation_2');
      expect(
        store.getState().animationList.propsByKey['animation_3'].name
      ).to.equal('cat_1');
    });

    it('should not initialize with multiple animations of the same name with non alpha characters', function () {
      let animationList = createAnimationList(3);
      animationList.propsByKey['animation_1'].name = 'images (1).jpg_1';
      animationList.propsByKey['animation_2'].name = 'images (1).jpg_1';
      animationList.propsByKey['animation_3'].name = 'images (1).jpg_1';
      store.dispatch(setInitialAnimationList(animationList));

      expect(
        store.getState().animationList.propsByKey['animation_1'].name
      ).to.equal('images (1).jpg_1');
      expect(
        store.getState().animationList.propsByKey['animation_2'].name
      ).to.equal('images (1).jpg_1_1');
      expect(
        store.getState().animationList.propsByKey['animation_3'].name
      ).to.equal('images (1).jpg_1_2');
    });

    it('should rename a duplicate to a name no other animation has', function () {
      let animationList = createAnimationList(5);
      animationList.propsByKey['animation_1'].name = 'cat';
      animationList.propsByKey['animation_2'].name = 'cat';
      animationList.propsByKey['animation_3'].name = 'cat_1';
      animationList.propsByKey['animation_4'].name = 'cat_1_copy_1';
      animationList.propsByKey['animation_5'].name = 'cat_2';
      store.dispatch(setInitialAnimationList(animationList));

      expect(
        store.getState().animationList.propsByKey['animation_2'].name
      ).to.equal('cat_3');
      expect(
        store.getState().animationList.propsByKey['animation_5'].name
      ).to.equal('cat_2');
    });

    it('when animationList has migratable animations, check that animation is substituted', function () {
      let animationList = createAnimationList(2, true);
      let defaultSprites = createAnimationList(2);
      defaultSprites.propsByKey['animation_1'].sourceUrl = 'cat';

      store.dispatch(
        setInitialAnimationList(animationList, defaultSprites, true)
      );
      expect(
        store.getState().animationList.propsByKey['animation_1'].sourceUrl
      ).to.equal('cat');
    });
  });

  describe('action: delete animation', function () {
    let server;
    beforeEach(function () {
      project.getCurrentId.returns('');
      sinon.stub(project, 'projectChanged').returns('');

      server = sinon.fakeServer.create();
      server.respondWith('imageBody');
    });

    afterEach(function () {
      server.restore();
      project.projectChanged.restore();
    });

    it('deleting the first animation reselects the next animation in the animationList', function () {
      const key0 = 'animation_1';
      const key1 = 'animation_2';
      let animationList = createAnimationList(2);

      let store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(deleteAnimation(key0));
      expect(
        store.getState().animationTab.currentAnimations.ANIMATION
      ).to.equal(key1);
    });

    it('deleting an animation reselects the previous animation in the animationList', function () {
      const key0 = 'animation_1';
      const key1 = 'animation_2';
      let animationList = createAnimationList(2);

      let store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(deleteAnimation(key1));
      expect(
        store.getState().animationTab.currentAnimations.ANIMATION
      ).to.equal(key0);
    });

    it('deleting an animation deselects when there are no other animations in the animationList', function () {
      const key0 = 'animation_1';
      let animationList = createAnimationList(1);
      let store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(deleteAnimation(key0));
      expect(
        store.getState().animationTab.currentAnimations.ANIMATION
      ).to.equal('');
    });

    it('deleting an animation deselects when there are no other non-background animations in the spritelab animationList', function () {
      const key0 = 'animation_1';
      const key1 = 'animation_2';
      let animationList = createAnimationList(2);
      animationList.propsByKey[key1].categories = ['backgrounds'];
      let store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(deleteAnimation(key0, true));
      expect(
        store.getState().animationTab.currentAnimations.ANIMATION
      ).to.equal('');
    });

    it("deletes the animation's file when there is a project id", function () {
      project.getCurrentId.returns('123');
      const store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      store.dispatch(setInitialAnimationList(createAnimationList(1)));
      store.dispatch(deleteAnimation('animation_1'));
      const deletes = server.requests.filter(r => r.method === 'DELETE');
      expect(deletes.map(r => r.url)).to.deep.equal([
        '/v3/animations/123/animation_1.png',
      ]);
    });

    it('sends no delete without a project id', function () {
      const store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      store.dispatch(setInitialAnimationList(createAnimationList(1)));
      store.dispatch(deleteAnimation('animation_1'));
      const deletes = server.requests.filter(r => r.method === 'DELETE');
      expect(deletes).to.have.length(0);
    });
  });

  describe('action: clone animation', function () {
    let server;
    beforeEach(function () {
      project.getCurrentId.returns('');
      sinon.stub(project, 'projectChanged').returns('');

      server = sinon.fakeServer.create();
      server.respondWith('imageBody');
    });

    afterEach(function () {
      server.restore();
      project.projectChanged.restore();
    });

    it('cloning animation creates an animation with the same props, and unique name', function () {
      const key0 = 'animation_1';
      const animationList = createAnimationList(1);

      let store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(cloneAnimation(key0));

      expect(store.getState().animationList.orderedKeys.length).to.equal(2);

      const clonedAnimationKey = store.getState().animationList.orderedKeys[1];
      const clonedAnimation =
        store.getState().animationList.propsByKey[clonedAnimationKey];
      const originalAnimation = store.getState().animationList.propsByKey[key0];

      expect(clonedAnimation.name).to.not.equal(originalAnimation.name);
      expect(clonedAnimation.frameSize).to.equal(originalAnimation.frameSize);
      expect(clonedAnimation.frameCount).to.equal(originalAnimation.frameCount);
      expect(clonedAnimation.frameDelay).to.equal(originalAnimation.frameDelay);
      expect(clonedAnimation.looping).to.equal(originalAnimation.looping);
      expect(clonedAnimation.sourceUrl).to.equal(originalAnimation.sourceUrl);
      expect(clonedAnimation.version).to.equal(originalAnimation.version);
    });

    it('cloning an animation twice creates two animations with unique names', function () {
      const key0 = 'animation_1';
      const animationList = createAnimationList(1);

      let store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(cloneAnimation(key0));
      store.dispatch(cloneAnimation(key0));

      const orignalAnimation = store.getState().animationList.propsByKey[key0];
      const clonedAnimationKey2 = store.getState().animationList.orderedKeys[1];
      const clonedAnimation2 =
        store.getState().animationList.propsByKey[clonedAnimationKey2];
      const clonedAnimationKey1 = store.getState().animationList.orderedKeys[2];
      const clonedAnimation1 =
        store.getState().animationList.propsByKey[clonedAnimationKey1];

      expect(store.getState().animationList.orderedKeys.length).to.equal(3);
      expect(orignalAnimation.name).to.not.equal(clonedAnimation1.name);
      expect(orignalAnimation.name).to.not.equal(clonedAnimation2.name);
      expect(clonedAnimation1.name).to.not.equal(clonedAnimation2.name);
    });
  });

  describe('action: add blank animation', function () {
    let server, store;
    beforeEach(function () {
      project.getCurrentId.returns('');
      sinon.stub(project, 'projectChanged').returns('');

      server = sinon.fakeServer.create();
      server.respondWith('imageBody');
      store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
    });

    afterEach(function () {
      server.restore();
      project.projectChanged.restore();
    });

    it('new blank animations get name animation_1 when it is the first blank animation', function () {
      store.dispatch(addBlankAnimation('ANIMATION'));
      let blankAnimationKey = store.getState().animationList.orderedKeys[0];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey].name
      ).to.equal('animation_1');
    });

    it('first new blank background animations get name blank_background_1', function () {
      store.dispatch(addBlankAnimation('BACKGROUND'));
      let blankAnimationKey = store.getState().animationList.orderedKeys[0];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey].name
      ).to.equal('blank_background_1');
    });

    it('new blank animations get name next available number appended', function () {
      let animationList = createAnimationList(2);
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(addBlankAnimation('ANIMATION'));

      let blankAnimationKey = store.getState().animationList.orderedKeys[2];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey].name
      ).to.equal('animation_3');
    });

    it('new blank animations skip a name in use when a copy ends in the same number', function () {
      let animationList = createAnimationList(3);
      animationList.propsByKey['animation_2'].name = 'animation_1_copy_1';
      animationList.propsByKey['animation_3'].name = 'animation_2';
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(addBlankAnimation('ANIMATION'));

      let blankAnimationKey = store.getState().animationList.orderedKeys[3];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey].name
      ).to.equal('animation_3');
    });

    it('new blank animations get name next available number appended when available number is in the middle of the list', function () {
      const key1 = 'animation_2';
      let animationList = createAnimationList(3);
      store.dispatch(setInitialAnimationList(animationList));
      store.dispatch(deleteAnimation(key1));
      expect(store.getState().animationList.orderedKeys.length).to.equal(2);
      store.dispatch(addBlankAnimation('ANIMATION'));
      expect(store.getState().animationList.orderedKeys.length).to.equal(3);
      let blankAnimationKey = store.getState().animationList.orderedKeys[2];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey].name
      ).to.equal('animation_2');
    });
  });

  describe('action: add library animation', function () {
    let server, store;
    beforeEach(function () {
      project.getCurrentId.returns('');
      sinon.stub(project, 'projectChanged').returns('');
      server = sinon.fakeServer.create();
      server.respondWith('imageBody');
      store = createStore(
        combineReducers(
          _.assign({}, commonReducers, {animationTab}, {animationList: reducer})
        ),
        {}
      );
    });

    afterEach(function () {
      server.restore();
      project.projectChanged.restore();
    });

    it('new animations get name _# appended to the name in order of numbers available', function () {
      const libraryAnimProps = {
        name: 'library_animation',
        sourceUrl: 'url',
        frameSize: {x: 100, y: 100},
        frameCount: 1,
        looping: true,
        frameDelay: 4,
        version: null,
      };
      store.dispatch(addLibraryAnimation(libraryAnimProps));
      let blankAnimationKey1 = store.getState().animationList.orderedKeys[0];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey1].name
      ).to.equal('library_animation_1');

      store.dispatch(addLibraryAnimation(libraryAnimProps));
      let blankAnimationKey2 = store.getState().animationList.orderedKeys[1];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey2].name
      ).to.equal('library_animation_2');

      store.dispatch(addLibraryAnimation(libraryAnimProps));
      let blankAnimationKey3 = store.getState().animationList.orderedKeys[2];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey3].name
      ).to.equal('library_animation_3');

      store.dispatch(deleteAnimation(blankAnimationKey2));

      store.dispatch(addLibraryAnimation(libraryAnimProps));
      let blankAnimationKey4 = store.getState().animationList.orderedKeys[2];
      expect(
        store.getState().animationList.propsByKey[blankAnimationKey4].name
      ).to.equal('library_animation_2');
    });

    it('adds animation at front of list in Game Lab', function () {
      store.dispatch(addLibraryAnimation({name: 'first'}));
      store.dispatch(addLibraryAnimation({name: 'second'}));
      store.dispatch(addLibraryAnimation({name: 'third'}));
      let firstAnimation = store.getState().animationList.orderedKeys[0];
      expect(
        store.getState().animationList.propsByKey[firstAnimation].name
      ).to.equal('first_1');
    });

    it('adds animation at front of list in Sprite Lab', function () {
      store.dispatch(
        setPageConstants({
          isBlockly: true,
        })
      );

      store.dispatch(addLibraryAnimation({name: 'first'}));
      store.dispatch(addLibraryAnimation({name: 'second'}));
      store.dispatch(addLibraryAnimation({name: 'third'}));
      let firstAnimation = store.getState().animationList.orderedKeys[0];
      expect(
        store.getState().animationList.propsByKey[firstAnimation].name
      ).to.equal('third_1');
    });
  });

  describe('withAbsoluteSourceUrls', function () {
    function expectDeepEqual(a, b) {
      expect(a).to.deep.equal(
        b,
        'Expected to be deeply equal:\n' +
          '<<<<<<<<\n' +
          JSON.stringify(a, null, 2) +
          '\n' +
          '--------\n' +
          JSON.stringify(b, null, 2) +
          '\n' +
          '>>>>>>>>\n'
      );
    }

    it('generates absolute source URLs for animations with no source URL', function () {
      const serializedList = {
        orderedKeys: ['foo'],
        propsByKey: {
          foo: {
            version: 'test-version',
          },
        },
      };
      expectDeepEqual(withAbsoluteSourceUrls(serializedList, '123'), {
        orderedKeys: ['foo'],
        propsByKey: {
          foo: {
            version: 'test-version',
            sourceUrl: `${document.location.origin}/v3/animations/fake_id/foo.png?version=test-version`,
          },
        },
      });
    });

    it('converts relative source URLs to absolute URLs', function () {
      const serializedList = {
        orderedKeys: ['foo'],
        propsByKey: {
          foo: {
            sourceUrl: '/some-origin-relative-url',
          },
        },
      };
      expectDeepEqual(withAbsoluteSourceUrls(serializedList, '123'), {
        orderedKeys: ['foo'],
        propsByKey: {
          foo: {
            sourceUrl: `${document.location.origin}/some-origin-relative-url`,
          },
        },
      });
    });

    it('Does not use media proxy for curriculum.code.org absolute URLs', function () {
      const sourceUrl = 'https://curriculum.code.org/some-absolute-url';
      const serializedList = {
        orderedKeys: ['foo'],
        propsByKey: {
          foo: {
            sourceUrl,
          },
        },
      };
      expectDeepEqual(withAbsoluteSourceUrls(serializedList, '123'), {
        orderedKeys: ['foo'],
        propsByKey: {
          foo: {
            sourceUrl,
          },
        },
      });
    });

    it('Does not use media proxy for absolute URLs', function () {
      const serializedList = {
        orderedKeys: ['foo'],
        propsByKey: {
          foo: {
            sourceUrl: 'http://host.com/some-absolute-url',
          },
        },
      };
      expectDeepEqual(withAbsoluteSourceUrls(serializedList, '123'), {
        orderedKeys: ['foo'],
        propsByKey: {
          foo: {
            sourceUrl: `http://host.com/some-absolute-url`,
          },
        },
      });
    });
  });

  describe('action: add blank frame', function () {
    let server, store;
    beforeEach(function () {
      project.getCurrentId.returns('');
      sinon.stub(project, 'projectChanged').returns('');
      server = sinon.fakeServer.create();
      server.respondWith('imageBody');
      store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
    });

    afterEach(function () {
      server.restore();
      project.projectChanged.restore();
    });

    it('new blank frame gets added to pendingFrames and original animation is unchanged', function () {
      const animationList = createAnimationList(1);
      store.dispatch(setInitialAnimationList(animationList));
      const animationKey = store.getState().animationList.orderedKeys[0];
      store.dispatch(appendBlankFrame());
      expect(
        store.getState().animationList.propsByKey[animationKey].frameCount
      ).to.equal(1);
      expect(store.getState().animationList.pendingFrames.key).to.equal(
        animationKey
      );
      expect(
        store.getState().animationList.pendingFrames.props.blankFrame
      ).to.equal(true);
    });

    it('new blank pending frame uses the currentAnimations.ANIMATION key', function () {
      const animationList = createAnimationList(2);
      store.dispatch(setInitialAnimationList(animationList));
      const selectedAnimation =
        store.getState().animationTab.currentAnimations.ANIMATION;
      store.dispatch(appendBlankFrame());
      expect(store.getState().animationList.pendingFrames.key).to.equal(
        selectedAnimation
      );
    });
  });

  describe('action: append non blank frames', function () {
    let server, store, selectedAnimation, libraryAnimProps;
    beforeEach(function () {
      project.getCurrentId.returns('');
      sinon.stub(project, 'projectChanged').returns('');
      server = sinon.fakeServer.create();
      server.respondWith('imageBody');
      store = createStore(
        combineReducers({animationList: reducer, animationTab}),
        {}
      );
      const animationList = createAnimationList(2);
      store.dispatch(setInitialAnimationList(animationList));
      selectedAnimation =
        store.getState().animationTab.currentAnimations.ANIMATION;
      libraryAnimProps = {
        name: 'library_animation',
        sourceUrl: 'url',
        frameSize: {x: 100, y: 100},
        frameCount: 1,
        looping: true,
        frameDelay: 4,
        version: null,
      };
    });

    afterEach(function () {
      server.restore();
      project.projectChanged.restore();
    });

    it('append library frames adds props to pendingFrames for selectedAnimation', function () {
      store.dispatch(appendLibraryFrames(libraryAnimProps));
      expect(store.getState().animationList.pendingFrames.key).to.equal(
        selectedAnimation
      );
      expect(store.getState().animationList.pendingFrames.props).to.deep.equal(
        libraryAnimProps
      );
    });

    it('append custom frames adds props to pendingFrames for selected animation', function () {
      store.dispatch(appendCustomFrames(libraryAnimProps));
      expect(store.getState().animationList.pendingFrames.key).to.equal(
        selectedAnimation
      );
      expect(store.getState().animationList.pendingFrames.props).to.deep.equal(
        libraryAnimProps
      );
    });
  });

  describe('action: save animation', function () {
    let xhr, requests;
    beforeEach(function () {
      xhr = sinon.useFakeXMLHttpRequest();
      requests = [];
      xhr.onCreate = xhr => requests.push(xhr);
    });

    afterEach(function () {
      xhr.restore();
    });

    it('sends a save request', function () {
      const libraryAnimProps = {
        name: 'animation_1',
        sourceUrl: 'url',
        frameSize: {x: 100, y: 100},
        frameCount: 1,
        looping: true,
        frameDelay: 4,
        version: null,
      };

      saveAnimation('animation_1', libraryAnimProps);
      expect(requests.length).to.equal(1);
      expect(requests[0].method).to.equal('PUT');
      expect(requests[0].url).to.equal(
        '/v3/animations/fake_id/animation_1.png'
      );
      expect(requests[0].requestHeaders['Content-type']).to.equal(
        'image/png;charset=utf-8'
      );
    });
  });
});
