export interface AiTutorContext {
  sourceCode?: string;
  hiddenSourceCode?: string;
  /** Paths of files in sourceCode that the student cannot see. */
  hiddenFilePaths?: string[];
  readOnlySourceCode?: string;
  validationContents?: string;
  validationResults?: string;
  longInstructions?: string;
  documentation?: string;
  documentationLocation?: string;
  consoleOutput?: string;
  hasRun?: boolean;
  hasEdited?: boolean;
}

export interface AnalyticsData {
  labType?: string;
  channelId?: string;
  location: string;
  levelId?: number;
  unitId?: number;
}

export type MaybePromise<T> = T | Promise<T>;
