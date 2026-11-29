/**
 * Opens a Settings tab (and scrolls to one of its sections) from anywhere in the dashboard, e.g. a "Set up" link on
 * another page. src/admin/settingsHub.tsx listens for it; the Dashboard keeps the tab state.
 */
export const SETTINGS_GO = 'admin-settings-go';
export type SettingsGo = { tab: string; section?: string };
let pending: SettingsGo | null = null;
export const goSettings = (tab: string, section?: string) => {
  pending = { tab, section };
  window.dispatchEvent(new CustomEvent<SettingsGo>(SETTINGS_GO, { detail: { tab, section } }));
};
/** The last request not yet handled (when Settings was not on screen yet). */
export const takePendingSettings = () => { const p = pending; pending = null; return p; };
