// The pictures the lab can show now, by owner file id: those kept in the
// project, and those drawn this session and not yet kept. For what is not in
// the React tree, a Blockly field among them, as the actor thumbnails are
// (`blockly/actorThumbnails`).

/** A picture drawn this session: its data URL, and what it was drawn from. */
export interface DrawnPicture {
  dataUrl: string;
  fingerprint: string;
}

let kept: Record<string, string> = {};
const drawn = new Map<string, DrawnPicture>();
const listeners = new Set<() => void>();

const tell = () => listeners.forEach(listener => listener());

/** Be told when a picture changes. Returns the way to stop being told. */
export function onPictures(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Replace the kept pictures' addresses (`keptPictureUrls`). */
export function setKeptPictures(urls: Record<string, string>): void {
  const before = JSON.stringify(kept);
  kept = urls;
  if (JSON.stringify(kept) !== before) {
    tell();
  }
}

/** Hold a picture drawn this session, until it is kept or replaced. */
export function setDrawnPicture(fileId: string, picture: DrawnPicture): void {
  const held = drawn.get(fileId);
  if (
    held?.dataUrl === picture.dataUrl &&
    held.fingerprint === picture.fingerprint
  ) {
    return;
  }
  drawn.set(fileId, picture);
  tell();
}

/** The picture drawn this session for the file, if any. */
export const drawnPicture = (fileId: string): DrawnPicture | undefined =>
  drawn.get(fileId);

/** What the file looks like: drawn this session, else kept, else nothing. */
export const pictureOf = (fileId: string): string | undefined =>
  drawn.get(fileId)?.dataUrl ?? kept[fileId];
