// The seam between `the ⟨placement⟩` and the stage it names a placement on.
//
// Choosing the dropdown's pick row has to leave the code for the screen or map
// the code belongs to, take a click on an actor there, and come back with the
// workspace showing it. The workspace is not mounted while the stage is, so
// the answer is written into the saved blocks by the editor that holds them,
// keyed by the block's id, rather than handed back to the field.

/** The sentinel the pick row carries. */
export const PICK_PLACEMENT_VALUE = '__pick_placement__';

interface PlacementPicker {
  /** What is picked on: `screen` or `map`, as the row says it. */
  on: string;
  /** Leave the code to pick a placement for this block. */
  pick: (blockId: string) => void;
}

let picker: PlacementPicker | null = null;

/** Register the editor that can pick, or `null` when it goes. */
export const setPlacementPicker = (next: PlacementPicker | null): void => {
  picker = next;
};

/** What the pick row says it picks on, or nothing when no editor can pick. */
export const placementPickOn = (): string | undefined => picker?.on;

/** Ask the editor to pick a placement for this block. */
export const requestPlacementPick = (blockId: string): void =>
  picker?.pick(blockId);
