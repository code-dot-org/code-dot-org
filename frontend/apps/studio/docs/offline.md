# Offline support

## Studio and Oceans

The production Studio build precaches its JavaScript and CSS chunks, lab
assets, and the self-hosted Oceans model and weight shard. The precache limit is
25 MiB to include the model shard. Same-origin images, audio, and fonts are
cached in `oceans-assets-v1`; public course data and saved lesson shells use
`course-pages-v1`. Workbox uses `code-org-studio-precache-v1`. Cache names are
defined in `src/modules/offline/cacheNames.ts`.

The worker is served at `/frontend-studio/sw.js` and scoped to
`/frontend-studio/`. It is registered only in production, after the window
loads. `/ping.txt` is excluded. When an Oceans lesson level loads online, the
route saves its public script structure and level properties, plus a generic
Studio app shell for each level in that lesson. The **Download for offline**
control can also save or remove those lesson entries explicitly. Neither path
saves the Rails response, auth response, CSRF token, or student progress. The
route loader can therefore reopen saved levels after the auth request fails
because the browser is offline. Uncached navigations show the offline fallback.

The download control currently appears on Oceans level routes and covers all
levels in the current lesson. The Oceans model and inference run in the
browser. Course media hosted by a third party, including YouTube video levels,
is not downloaded. Reporting lesson progress still needs a connection.

## Manual verification

Studio's standalone development server is at `http://localhost:3036/frontend-studio/`.
The Oceans demo at `http://localhost:5173/` is a different app. In development,
the Studio service worker is disabled; the first test below checks gameplay
through an outage in the current tab. Use a production build served by Rails to
check the service worker and saved pages.

### Automated gameplay check

Run `yarn test:offline:e2e` from `frontend/apps/studio`. Playwright starts Studio
with the Oceans MSW fixtures, loads the model online, disables the network, then
opens later levels, trains, and classifies. The test requires the Playwright
Chromium browser to be installed.

### Check gameplay through an outage in the current tab

1. Start Studio with the Oceans MSW fixtures: `VITE_API_MODE=msw yarn dev` from
   `frontend/`.
2. Open
   `http://localhost:3036/frontend-studio/courses/oceans/units/1/lessons/1/levels/2`.
   Wait for the game to finish its initial loading and tutorial.
3. In DevTools **Network**, select **Offline**. Train the classifier and classify
   an item. Use **Next level** and confirm levels 3 and 4 open without network
   requests that prevent play.
4. Confirm the browser console has no missing model or image errors. Progress
   reporting is expected to fail quietly while offline.

This checks the in-memory activity and lesson data used during an outage. It
does not check a reload after closing the tab; development does not register the
Studio worker.

### Check saved pages and assets

1. Clear site data and unregister any old worker. Build Studio and serve the
   build through Rails at `/frontend-studio/`.
2. Open an Oceans level while online. Wait for the worker to install, then
   reload once online so the page is controlled by it.
3. In DevTools **Application → Cache Storage**, confirm lesson URLs and the
   curriculum JSON are in `course-pages-v1`; confirm the model and app bundles
   are in the Studio precache. The lab bundles its fish images and sounds into
   JavaScript, so they do not appear as separate cache entries.
4. Disable the network and open a saved lesson URL. Confirm it renders, then
   train and test the classifier. Confirm an uncached Studio URL shows the
   offline fallback.
5. Restore the network. Select **Remove download** and confirm the lesson URLs
   and curriculum JSON are removed from `course-pages-v1`.
6. Repeat on a low-end Android device. Check storage eviction, memory use, and
   model inference speed.

Third-party video playback and saving student progress remain online-only.
