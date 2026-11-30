/**
 * Dashboard pages and Settings sections of this area. src/admin/Dashboard.tsx spreads USERS_PAGES over PAGE_COMPONENTS
 * (pages listed here replace their "on its way" card: users, my-work), and src/admin/settings/registry.tsx
 * appends USERS_SETTINGS to the tabs it names. Labels are English through t(): add their Bangla and Arabic to
 * src/admin/i18n/bn-users.ts and ar-users.ts.
 */
import React, { useEffect, useState } from 'react';
import type { ModulePages, ModuleSettings } from '../shell/modulePages';
import { adminApi } from '../api';
import { UsersPage } from './UsersPage';
import { MyWorkPage } from './MyWorkPage';
import { RolesSection } from './RolesSettings';

/** The owner's name for the owner row (Account → display name, else the site's name). */
const UsersScreen = ({ flash, fallback, openRoles }: { flash: (k: 'ok' | 'err', t: string) => void; fallback: string; openRoles: () => void }) => {
  const [name, setName] = useState('');
  useEffect(() => { adminApi<{ account: { displayName: string } }>('account').then(r => setName(r.account.displayName)).catch(() => undefined); }, []);
  return <UsersPage flash={flash} ownerName={name || fallback} openRoles={openRoles} />;
};

const siteName = (s: Record<string, any>) => (typeof s?.name === 'string' ? s.name : typeof s?.name?.en === 'string' ? s.name.en : '') || 'Al Amin';

export const USERS_PAGES: ModulePages = {
  users: { render: c => <UsersScreen flash={c.flash} fallback={siteName(c.doc.settings as Record<string, any>)} openRoles={() => c.go('settings', 'users')} /> },
  'my-work': { render: c => <MyWorkPage flash={c.flash} /> },
};

export const USERS_SETTINGS: ModuleSettings = {
  users: [{ id: 'roles', label: 'Roles & permissions', hint: 'Built-in roles and your own, with what each may see and change.', group: true, component: RolesSection, feature: 'team.logins' }],
};
