import type {ReactNode} from 'react';

export const Tabs = {
  Instructions: 'instructions',
  AiTutor: 'aiTutor',
  TeachersOnly: 'teachersOnly',
  StudentRubric: 'studentRubric',
  VersionHistory: 'versionHistory',
  Validation: 'validation',
} as const;

export type TabsType = (typeof Tabs)[keyof typeof Tabs];

/**
 * A tab a lab adds to the resource panel, after the panel's own unless it
 * says `first`.
 */
export interface ExtraTab {
  /** Unlike every `Tabs` value and every other extra tab's. */
  id: string;
  title: string;
  icon: string;
  content: ReactNode;
  /** Something waiting in the tab, in words: a dot on its button, and read with its title. */
  badge?: string;
  /**
   * Drawn before the panel's own tabs, and the tab shown at first on a level
   * with no instructions.
   */
  first?: boolean;
  /**
   * The level's instructions are drawn at the top of this tab, above its
   * content, and the panel has no Instructions tab of its own.
   */
  holdsInstructions?: boolean;
  /** Called each time the tab comes to be the one shown. */
  onShow?: () => void;
}

export interface Setting {
  id: string;
  label: string;
  options: {value: string; text: string}[];
  selectedValue: string | undefined;
  onChange: (value: string) => void;
}
