import { cleanCallMenu, cleanSiteLook } from '../../shared/siteLook.js';

/**
 * site_save (api/admin.ts): the website look, header, footer, home sections, booking chooser (`settings.site`) and
 * the call menu (`settings.callMenu`), checked and size-limited before they are stored. The rules themselves live in
 * shared/siteLook.ts so the website reads a saved value with exactly the same checks.
 */
export const sanitizeSiteSettings = (settings: Record<string, unknown>) => {
  if ('site' in settings) settings.site = cleanSiteLook(settings.site);
  if ('callMenu' in settings) settings.callMenu = cleanCallMenu(settings.callMenu);
  return settings;
};
