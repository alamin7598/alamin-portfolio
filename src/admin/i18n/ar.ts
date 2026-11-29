// Arabic dashboard strings: one ar-<area>.ts file per area, the same keys as the bn-<area>.ts files.
// Each file exports `ar`; add new files to this list.
import { ar as integrations } from './ar-integrations';

const parts: Record<string, string>[] = [integrations];

/** All Arabic dashboard strings. */
export const AR: Record<string, string> = Object.assign({}, ...parts);
