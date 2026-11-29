// Arabic dashboard strings: one ar-<area>.ts file per area, the same keys as the bn-<area>.ts files.
// Each file exports `ar`; add new files to this list. Later files win when a key repeats (same order as BN in index.ts).
import { ar as errors } from './ar-errors';
import { ar as shell } from './ar-shell';
import { ar as pages } from './ar-pages';
import { ar as billing } from './ar-billing';
import { ar as content } from './ar-content';
import { ar as audit } from './ar-audit';
import { ar as integrations } from './ar-integrations';
import { ar as landing } from './ar-landing';
import { ar as menu } from './ar-menu';
import { ar as money } from './ar-money';
import { ar as services } from './ar-services';
import { ar as settings2 } from './ar-settings2';
import { ar as shell2 } from './ar-shell2';
import { ar as sky } from './ar-sky';
import { ar as team } from './ar-team';
import { ar as tutoring } from './ar-tutoring';
import { ar as version } from './ar-version';
import { ar as website } from './ar-website';

const parts: Record<string, string>[] = [errors, shell, pages, billing, content, audit, integrations, landing, menu, money, services, settings2, shell2, sky, team, tutoring, version, website];

/** All Arabic dashboard strings. */
export const AR: Record<string, string> = Object.assign({}, ...parts);
