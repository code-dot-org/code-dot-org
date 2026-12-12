// The seam between `the ⟨placement⟩` and the stage it names a placement on.
//
// The picker button beside the name has to leave the code for the screen or scene
// the code belongs to, take a click on an actor there, and come back with the
// workspace showing it. The workspace is not mounted while the stage is, so
// the answer is written into the saved blocks by the editor that holds them,
// keyed by the block's id, rather than handed back to the field.

interface PlacementPicker {
  /** What is picked on: `screen` or `scene`, as the button's tooltip says. */
  on: string;
  /** Leave the code to pick a placement for this block. */
  pick: (blockId: string) => void;
}

let picker: PlacementPicker | null = null;

/** Register the editor that can pick, or `null` when it goes. */
export const setPlacementPicker = (next: PlacementPicker | null): void => {
  picker = next;
};

/** What a pick is made on, or nothing when no editor can pick. */
export const placementPickOn = (): string | undefined => picker?.on;

/** Ask the editor to pick a placement for this block. */
export const requestPlacementPick = (blockId: string): void =>
  picker?.pick(blockId);
