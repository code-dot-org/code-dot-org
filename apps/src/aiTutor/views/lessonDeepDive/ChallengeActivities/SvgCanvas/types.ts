// Local drawing model for the whiteboard challenge. Intentionally decoupled
// from lab2/types so the canvas can evolve independently.

export type DrawingTool =
  | 'select'
  | 'rectangle'
  | 'circle'
  | 'triangle'
  | 'text'
  | 'line'
  | 'freedraw'
  | 'paintbucket'
  | 'emoji';

// Mirrors the fields the accessible object list reads out, refreshed from
// Fabric after every change. Fabric is authoritative.
export interface DrawingObjectRecord {
  id: string;
  kind:
    | 'rectangle'
    | 'circle'
    | 'triangle'
    | 'text'
    | 'line'
    | 'path'
    | 'image';
  description: string;
  // Hex color string; empty when not applicable (e.g. images).
  color: string;
  // Grid cell holding the object's centre, e.g. "upper left".
  location: string;
  // Canvas pixels, rounded. Position is the object's left/top, the same
  // coordinates the move announcements use.
  left: number;
  top: number;
  width: number;
  height: number;
}
