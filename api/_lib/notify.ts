import { getDocCached } from './store.js';
import { notifyOn, type NotifyChannel, type NotifyEvent } from '../../shared/controls.js';

/**
 * Settings → Notifications on the server: may this event alert the owner on this channel (email, WhatsApp)?
 * Read from the site settings through the short cache; when they cannot be read, the alert goes out (as before).
 * Other areas call this before sending an owner alert, e.g. `if (await ownerAlertOn('enquiry', 'email')) …`.
 */
export const ownerAlertOn = async (event: NotifyEvent, channel: NotifyChannel): Promise<boolean> => {
  try {
    const doc = await getDocCached<{ settings?: { notify?: unknown } }>('config/site.json', 10_000);
    return notifyOn(doc?.data.settings, event, channel);
  } catch { return true; }
};
