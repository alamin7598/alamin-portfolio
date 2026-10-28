import { createContext, useContext } from 'react';
import { defaultContent, type SiteContent } from './content';
import { defaultAppointmentSettings, type AppointmentSettings } from '../../shared/appointments';

export type SiteCtx = { content: SiteContent; appointments: AppointmentSettings; configured: boolean };

export const SiteContext = createContext<SiteCtx>({ content: defaultContent, appointments: defaultAppointmentSettings, configured: false });
export const useSite = () => useContext(SiteContext);
