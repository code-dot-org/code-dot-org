// Asking the lab for a scene or a screen: what a SCENE or a SCREEN field does when
// pressed, in place of its menu (`fields/placeField`). The editor
// answers with the Scenes or Screens picker, the one the Scenes mode opens.

/** Which places to choose among. */
export type PlaceKind = 'scenes' | 'screens';

/** Ask for a place, given what the field holds. Undefined = canceled. */
export type PlacePickHandler = (
  kind: PlaceKind,
  current: string,
) => Promise<string | undefined>;

let handler: PlacePickHandler | null = null;

/** The editor installs this while it is mounted. */
export function setPlacePickHandler(next: PlacePickHandler | null): void {
  handler = next;
}

/** Whether anything can answer — a field falls back to its menu when not. */
export const canPickPlace = (): boolean => handler !== null;

/** Open the picker. Resolves to the chosen file's id. */
export function requestPlacePick(
  kind: PlaceKind,
  current: string,
): Promise<string | undefined> {
  return handler ? handler(kind, current) : Promise.resolve(undefined);
}
