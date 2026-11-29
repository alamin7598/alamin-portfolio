import { bn as shell } from './bn-shell';
import { bn as pages } from './bn-pages';
import { bn as billing } from './bn-billing';
import { bn as content } from './bn-content';
import { bn as errors } from './bn-errors';
import { bn as audit } from './bn-audit';
import { bn as integrations } from './bn-integrations';

export { AR } from './ar';

/** All Bangla dashboard strings (one file per area so they can be edited side by side). */
export const BN: Record<string, string> = { ...errors, ...shell, ...pages, ...billing, ...content, ...audit, ...integrations };
