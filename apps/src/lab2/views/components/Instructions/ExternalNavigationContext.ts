import React, {createContext} from 'react';

/**
 * Overrides for Continue from a host that renders a lab in a nested or
 * modular context (Music Dance AI, Adaptive). Each field set here replaces
 * what the lab would decide on its own; a field left out leaves the lab's
 * own behavior in place. Submit is untouched.
 */
export interface ExternalNavigation {
  /** Button text; defaults to Continue, or Finish on a lesson's last level. */
  label?: string;
  /**
   * Replaces the lab's own gate: false locks Continue, true opens it. Left
   * out, the lab's rules (checklist, validation, run or edit) decide.
   */
  enabled?: boolean;
  /** Shown on the disabled button; read only together with `enabled`. */
  tooltip?: string;
  /**
   * Whether something follows this level, for Continue against Finish in
   * the default label and tooltips and for the arrow icon. Replaces the
   * lesson's own record, which names the host's level, not this one.
   */
  hasNextLevel?: boolean;
  /**
   * Whether the student already completed this level, which relaxes the run
   * and edit rules on a revisit. Replaces the lesson's own record, which
   * names the host's level, not this one. Default false.
   */
  completedBefore?: boolean;
  /** Icon after the label; defaults to the lesson's own, an arrow when a level follows. */
  endIcon?: React.ReactNode;
  /** What Continue does; defaults to continuing the lesson. */
  onContinue?: () => void;
  /**
   * When set, the continue button is rendered inside a bordered card with
   * a heading and body line above it (e.g. the adaptive project's skill-map
   * nudge box).
   */
  callout?: {heading: string; body: string};
}

export const ExternalNavigationContext =
  createContext<ExternalNavigation | null>(null);
