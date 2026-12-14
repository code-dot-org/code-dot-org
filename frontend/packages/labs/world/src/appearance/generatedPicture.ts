/** A picture ready to be kept as a file: built from words, already drawn. */
export interface GeneratedPicture {
  /** A file stem to keep it under. */
  name: string;
  dataUrl: string;
  mediaType: string;
  width?: number;
  height?: number;
  /** A character's strip: the edge of one square frame. */
  cell?: number;
}
