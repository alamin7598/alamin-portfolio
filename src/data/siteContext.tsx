import { createContext, useContext } from 'react';
import { defaultContent, type SiteContent } from './content';
import { defaultAppointmentSettings, type AppointmentSettings } from '../../shared/appointments';
import type { PublicMember } from '../../shared/team';

/** `team`: "My team" members (public fields only), sent by /api/site only while that part is on. */
export type SiteCtx = { content: SiteContent; appointments: AppointmentSettings; configured: boolean; team?: PublicMember[] };

export const SiteContext = createContext<SiteCtx>({ content: defaultContent, appointments: defaultAppointmentSettings, configured: false });
export const useSite = () => useContext(SiteContext);
