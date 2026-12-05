// An actor's, map's or screen's picture, kept beside it
// (specs/THUMBNAIL_CACHE_PLAN.md).

import {describe, expect, it} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {DEFAULT_PROJECT} from '../../constants';
import {FILE_IDS} from '../../runtime/fileIds';
import {
  projectFiles,
  projectImageNames,
  refAt,
} from '../../runtime/projectFiles';
import {projectSignature} from '../../runtime/projectSignature';
import {fingerprintOf} from '../fingerprint';
import {
  droppedPictures,
  followPictures,
  keptPicture,
  keptPictureUrls,
  pictureAssetName,
  withPicture,
} from '../pictureFiles';

const project = (): MultiFileSource =>
  ({
    folders: {m: {id: 'm', name: 'maps', parentId: '0'}},
    files: {
      '1': {
        id: '1',
        name: 'main.map',
        language: 'map',
        contents: '{}',
        folderId: 'm',
      },
    },
    openFiles: [],
  }) as never;

const KEPT = {url: '/v3/assets/c/picture-1.png?v=abc', fingerprint: 'abc'};

describe('a kept picture', () => {
  it('is an uploaded image beside its owner, read back with what it shows', () => {
    const pictured = withPicture(project(), '1', KEPT);
    expect(keptPicture(pictured, '1')).toEqual(KEPT);
    const record = Object.values(pictured.files).find(
      one => one.name === 'main.picture',
    );
    expect(record).toMatchObject({
      folderId: 'm',
      url: KEPT.url,
      mimeType: 'image/png',
      contents: 'abc',
    });
    expect(keptPictureUrls(pictured)).toEqual({'1': KEPT.url});
  });

  it('is stored under a name made from its owner’s id', () => {
    expect(pictureAssetName('f0123456789ab')).toBe('picture-f0123456789ab.png');
  });

  it('is the same project when the picture has not changed', () => {
    const pictured = withPicture(project(), '1', KEPT);
    expect(withPicture(pictured, '1', KEPT)).toBe(pictured);
  });

  it('is no part of the program, nor any list of images', () => {
    const pictured = withPicture(project(), '1', KEPT);
    const files = projectFiles(pictured);
    expect(Object.keys(files).filter(key => key !== FILE_IDS)).toEqual([
      'maps/main.map',
    ]);
    expect(files[FILE_IDS]).toBe(projectFiles(project())[FILE_IDS]);
    expect(projectImageNames(pictured)).toEqual([]);
    // …so keeping one does not restart the game.
    expect(projectSignature(pictured)).toBe(projectSignature(project()));
  });

  it('goes where its owner goes, and with it', () => {
    const pictured = withPicture(project(), '1', KEPT);
    const renamed = followPictures(
      {
        ...pictured,
        files: {
          ...pictured.files,
          '1': {...pictured.files['1'], name: 'cave.map'},
        },
      },
      pictured,
    );
    expect(keptPicture(renamed, '1')).toEqual(KEPT);
    expect(
      Object.values(renamed.files)
        .map(file => file.name)
        .sort(),
    ).toEqual(['cave.map', 'cave.picture']);

    const rest = {...pictured.files};
    delete rest['1'];
    const deleted = followPictures({...pictured, files: rest}, pictured);
    expect(Object.keys(deleted.files)).toEqual([]);
    expect(droppedPictures(deleted, pictured)).toEqual(['1']);
    expect(droppedPictures(renamed, pictured)).toEqual([]);
  });
});

describe('a picture’s fingerprint', () => {
  const source = DEFAULT_PROJECT.source;
  const coin = refAt(source, 'actors/coin');
  const map = refAt(source, 'maps/main');
  const edited = (id: string, contents: string): MultiFileSource => ({
    ...source,
    files: {...source.files, [id]: {...source.files[id], contents}},
  });

  it('is the same for the same project', () => {
    expect(fingerprintOf(source, coin)).toBe(fingerprintOf(source, coin));
  });

  it('changes with the actor’s file', () => {
    const changed = edited(
      coin,
      source.files[coin].contents.replace('"Coin"', '"Gold"'),
    );
    expect(fingerprintOf(changed, coin)).not.toBe(fingerprintOf(source, coin));
  });

  it('changes with a project rule whose trait the actor elects, and no other', () => {
    const rule = (name: string) =>
      Object.values(source.files).find(file => file.name === name)!.id;
    const touched = (id: string) =>
      edited(id, `${source.files[id].contents}\n`);
    const collection = touched(rule('collect.rule'));
    expect(fingerprintOf(collection, coin)).not.toBe(
      fingerprintOf(source, coin),
    );
    const gravity = touched(rule('gravity.rule'));
    expect(fingerprintOf(gravity, coin)).toBe(fingerprintOf(source, coin));
  });

  it('changes a map’s when a kind it places changes', () => {
    const changed = edited(
      coin,
      source.files[coin].contents.replace('"Coin"', '"Gold"'),
    );
    expect(fingerprintOf(changed, map)).not.toBe(fingerprintOf(source, map));
  });

  it('does not change with a picture kept beside it', () => {
    const pictured = withPicture(source, map, KEPT);
    expect(fingerprintOf(pictured, map)).toBe(fingerprintOf(source, map));
  });
});
