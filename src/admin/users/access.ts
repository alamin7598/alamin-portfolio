/**
 * Users & roles in the dashboard: who is signed in (sent with the admin status, src/admin/AdminApp.tsx) and what the
 * menu, the Settings tabs and the buttons may show. The server checks every request on its own (shared/users.ts);
 * this only hides what the user could not use anyway.
 */
import { createContext, useContext } from 'react';
import { can, pageAllowed, tabAllowed, type AreaId, type Level, type Me } from '../../../shared/users';

export const OWNER_ME: Me = { kind: 'owner' };
export const MeContext = createContext<Me>(OWNER_ME);
export const useMe = () => useContext(MeContext);

const permsOf = (me: Me) => (me.kind === 'owner' ? 'all' as const : me.perms);
export const meCanPage = (me: Me, page: string) => pageAllowed(permsOf(me), page);
export const meCanTab = (me: Me, tab: string) => tabAllowed(permsOf(me), tab);
export const meCan = (me: Me, area: AreaId, level: Level = 'view') => can(permsOf(me), area, level);
/** May this user save the whole site document (the owner, a Manager)? */
export const meSavesSite = (me: Me) => me.kind === 'owner' || me.canSaveSite;
