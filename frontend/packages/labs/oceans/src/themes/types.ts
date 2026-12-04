import type {AppModeValue} from '../oceans/constants';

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
    primary: string; accent: string; success: string; danger: string;
    warning: string; text: string; surface: string;
  };
  images: {background: string; yesItems: string[]; noItems: string[]; belongsItems: string[]};
  altText: Record<string, string>;
  terms: {yesLabel: string; noLabel: string; place: string};
}
