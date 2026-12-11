export const DEFAULT_FOLDER_ID = '0';

export enum MiniApps {
  Neighborhood = 'neighborhood',
  Theater = 'theater',
}

export const MAZE_FILE_NAME = 'serialized_maze.txt';

export const LAYOUT_KEYS = ['horizontal', 'vertical'] as const;
export type LayoutKey = (typeof LAYOUT_KEYS)[number];

export const codebridgeLabsWithConsole = ['pythonlab', 'javalab'];

export const INVALID_NAME_ERROR =
  'Names must be only letters, numbers, dashes, or underscores.';
