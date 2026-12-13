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
 * A tab a lab adds to the resource panel, after the panel's own.
 */
export interface ExtraTab {
  /** Unlike every `Tabs` value and every other extra tab's. */
  id: string;
  title: string;
  icon: string;
  content: ReactNode;
  /** Something waiting in the tab, in words: a dot on its button, and read with its title. */
  badge?: string;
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
