import type {AppModeValue} from '../oceans/constants';

/** Oceans guide pictures a theme can replace. */
export type GuideImageRole = 'bottle' | 'can' | 'seahorse' | 'turtle';

export interface OceansTheme {
  id: string;
  name: string;
  modes: AppModeValue[];
  colors: {
    primary?: string;
    accent?: string;
    success?: string;
    danger?: string;
    warning?: string;
    text?: string;
    surface?: string;
  };
  images?: {
    background?: string;
    /** Training classroom background (Oceans: the lab with fish posters). */
    classroom?: string;
    /** Pictures shown beside guide facts, replacing the Oceans ones by role. */
    guide?: Partial<Record<GuideImageRole, string>>;
    yesItems?: string[];
    noItems?: string[];
    belongsItems?: string[];
  };
  altText?: Record<string, string>;
  terms?: {yesLabel?: string; noLabel?: string; place?: string};
  text?: Record<string, Record<string, string>>;
}

export interface ResolvedOceansTheme extends OceansTheme {
  colors: {
    primary: string;
    accent: string;
    success: string;
    danger: string;
    warning: string;
    text: string;
    surface: string;
  };
  images: {
    background: string;
    classroom?: string;
    guide?: Partial<Record<GuideImageRole, string>>;
    yesItems: string[];
    noItems: string[];
    belongsItems: string[];
  };
  altText: Record<string, string>;
  terms: {yesLabel: string; noLabel: string; place: string};
}
