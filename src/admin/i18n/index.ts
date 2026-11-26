import { bn as shell } from './bn-shell';
import { bn as pages } from './bn-pages';
import { bn as billing } from './bn-billing';
import { bn as content } from './bn-content';

/** All Bangla dashboard strings (one file per area so they can be edited side by side). */
export const BN: Record<string, string> = { ...shell, ...pages, ...billing, ...content };
