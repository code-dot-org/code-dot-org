// The seam between a picture picker and the host that writes pictures.
//
// A described or built picture is bytes until something uploads them and
// makes a file of them, and only the host of the files can (`files/FileMenus`).
// The Actor Creator is handed that keep; a picker opened from a card or a
// block's field is not, and asks here. Answers the file name, or nothing when
// there is no host or the write refused.

import {importSeam} from '../blockly/libraryImport';

import type {GeneratedPicture} from './generatedPicture';

const seam = importSeam<[picture: GeneratedPicture]>();

/** What a host shows when a keep answered nothing. */
export const KEEP_FAILED =
  'This picture could not be saved. Reload the page and try again.';

export const setPictureKeepHandler = seam.register;
export const requestPictureKeep = seam.request;
