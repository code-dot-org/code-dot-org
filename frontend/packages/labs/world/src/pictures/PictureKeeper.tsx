// Keeps every actor's, scene's and screen's picture current in the project
// (specs/THUMBNAIL_CACHE_PLAN.md).
//
// On load, the kept pictures are shown as they are. Once the world has
// compiled and the project has been still for a moment, each picture that is
// missing or older than what it shows is drawn by the sandbox, as an actor's
// is, and uploaded beside its owner. Where nothing can be uploaded — no
// project to keep it in, or a read-only one — it is shown for the session.

import {useEffect, useMemo, useRef, useState} from 'react';

import {DashboardApiClient} from '@code-dot-org/core/api';
import type {MultiFileSource} from '@code-dot-org/core/api';
import {labActions, useAppSelector} from '@code-dot-org/lab/redux';

import {actorThumbnail, addActorThumbnails} from '../blockly/actorThumbnails';
import {useWorldSources} from '../files/useWorldSources';
import {gameModuleOf} from '../mainWorld';
import {filePath, projectFiles} from '../runtime/projectFiles';
import {projectSignature} from '../runtime/projectSignature';
import {useWorldRuntime} from '../runtime/WorldRuntimeContext';

import {drawPlace, placeRequests} from './drawPlace';
import {fingerprintOf} from './fingerprint';
import {
  keptPicture,
  keptPictureUrls,
  pictureAssetName,
  withPicture,
  type KeptPicture,
} from './pictureFiles';
import {
  drawnPicture,
  isPictureLost,
  onPicturesDropped,
  setDrawnPicture,
  setKeptPictures,
  setPictureLost,
} from './pictureRegistry';

/** How long the project must be still before pictures are drawn. */
const STILL_MS = 3000;

/** What has a picture: an actor, a scene, a screen. */
const OWNER = /^(actors\/.*\.actor|scenes\/.*\.scene|screens\/.*\.screen)$/;

/** A picture to keep: whose, and what it shows. */
interface Fresh {
  fileId: string;
  dataUrl: string;
  fingerprint: string;
}

/** The pictures that are missing or stale, drawn. */
export async function drawStale(
  source: MultiFileSource,
  ask: ReturnType<typeof useWorldRuntime>['getActorInfo'],
): Promise<Fresh[]> {
  const owners = Object.keys(source.files).filter(id =>
    OWNER.test(filePath(source, id) ?? ''),
  );
  const fresh: Fresh[] = [];
  const actors: string[] = [];
  const places: string[] = [];
  for (const fileId of owners) {
    const fingerprint = fingerprintOf(source, fileId);
    if (
      keptPicture(source, fileId)?.fingerprint === fingerprint &&
      !isPictureLost(fileId)
    ) {
      continue;
    }
    const drawn = drawnPicture(fileId);
    if (drawn?.fingerprint === fingerprint) {
      fresh.push({fileId, ...drawn});
      continue;
    }
    (filePath(source, fileId)?.endsWith('.actor') ? actors : places).push(
      fileId,
    );
  }
  if (actors.length === 0 && places.length === 0) {
    return fresh;
  }
  const files = projectFiles(source);
  const worldPath = gameModuleOf(files);
  if (!worldPath) {
    return fresh;
  }
  // Every kind, since a place's placements are drawn by their kinds.
  const kinds = owners.filter(id => filePath(source, id)?.endsWith('.actor'));
  const info = await ask(
    kinds,
    worldPath,
    places.flatMap(id => placeRequests(id, source.files[id].contents ?? '')),
  );
  for (const fileId of actors) {
    const dataUrl = info.thumbnails[fileId];
    if (dataUrl) {
      fresh.push({fileId, dataUrl, fingerprint: fingerprintOf(source, fileId)});
    }
  }
  for (const fileId of places) {
    const dataUrl = await drawPlace(
      fileId,
      source.files[fileId].contents ?? '',
      info,
    );
    if (dataUrl) {
      fresh.push({fileId, dataUrl, fingerprint: fingerprintOf(source, fileId)});
    }
  }
  for (const picture of fresh) {
    setDrawnPicture(picture.fileId, picture);
  }
  return fresh;
}

/** The kept addresses already tried this session. */
const probed = new Set<string>();

/** Whether the image at `url` loads. */
const loads = (url: string): Promise<boolean> =>
  new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = url;
  });

/** One picture uploaded, and where it now is; nothing when it would not go. */
async function upload(
  channelId: string,
  {fileId, dataUrl, fingerprint}: Fresh,
): Promise<KeptPicture | undefined> {
  try {
    const data = await (await fetch(dataUrl)).blob();
    const {url} = await DashboardApiClient.assets.upload({
      channelId,
      filename: pictureAssetName(fileId),
      data,
    });
    // The address is the same on every upload; the fingerprint is what tells
    // a browser holding the old one that this is new.
    return {url: `${url}?v=${fingerprint}`, fingerprint};
  } catch (error) {
    console.warn('World Lab: a picture was not kept', error);
    return undefined;
  }
}

export function PictureKeeper() {
  const {currentSources, updateSources} = useWorldSources();
  const {getActorInfo, hasCompiled} = useWorldRuntime();
  const channelId = useAppSelector(state => state.lab.channel?.id);
  const isReadOnly = useAppSelector(labActions.isReadOnlyWorkspace);
  const latest = useRef(currentSources);
  latest.current = currentSources;
  const ask = useRef(getActorInfo);
  ask.current = getActorInfo;
  const source = currentSources.source;
  // Bumped when a kept picture turns out not to load, to draw it again.
  const [lostCount, setLostCount] = useState(0);

  // The kept pictures, shown at once; an actor's only where the sandbox has
  // drawn none yet this session.
  useEffect(() => {
    const urls = keptPictureUrls(source);
    setKeptPictures(urls);
    addActorThumbnails(
      Object.fromEntries(
        Object.entries(urls).filter(
          ([id]) =>
            filePath(source, id)?.endsWith('.actor') && !actorThumbnail(id),
        ),
      ),
    );
    // An image removed from the store, then brought back by a restored
    // version, is drawn again rather than shown broken.
    for (const [id, url] of Object.entries(urls)) {
      if (!probed.has(url)) {
        probed.add(url);
        void loads(url).then(ok => {
          if (!ok) {
            setPictureLost(id, true);
            setLostCount(count => count + 1);
          }
        });
      }
    }
  }, [source]);

  // A deleted owner's image is removed from the store as well.
  useEffect(
    () =>
      onPicturesDropped(fileIds => {
        if (!channelId || isReadOnly) {
          return;
        }
        for (const fileId of fileIds) {
          DashboardApiClient.assets
            .remove({channelId, filename: pictureAssetName(fileId)})
            .catch(() => undefined);
        }
      }),
    [channelId, isReadOnly],
  );

  const signature = useMemo(() => projectSignature(source), [source]);
  useEffect(() => {
    if (!hasCompiled) {
      return;
    }
    let stopped = false;
    const timer = setTimeout(() => {
      void (async () => {
        const fresh = await drawStale(latest.current.source, ask.current);
        if (stopped || fresh.length === 0 || !channelId || isReadOnly) {
          return;
        }
        const kept = await Promise.all(
          fresh.map(async picture => ({
            fileId: picture.fileId,
            kept: await upload(channelId, picture),
          })),
        );
        if (stopped) {
          return;
        }
        const now = latest.current;
        const next = kept.reduce((held, {fileId, kept: picture}) => {
          if (!picture) {
            return held;
          }
          setPictureLost(fileId, false);
          return withPicture(held, fileId, picture);
        }, now.source);
        if (next !== now.source) {
          updateSources({...now, source: next});
        }
      })();
    }, STILL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [signature, hasCompiled, channelId, isReadOnly, updateSources, lostCount]);

  return null;
}
