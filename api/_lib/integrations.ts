import { getDoc, putDoc } from './store.js';

export type Integrations = {
  google?: { clientId: string; clientSecret: string; refreshToken?: string; email?: string; connectedAt?: string };
  zoom?: { accountId: string; clientId: string; clientSecret: string };
  resend?: { apiKey: string; from: string };
};

const PATH = 'private/integrations.json';
export const loadIntegrations = async (): Promise<Integrations> => (await getDoc<Integrations>(PATH))?.data ?? {};
export const saveIntegrations = async (i: Integrations) => putDoc(PATH, i);

/** Safe-for-browser view: never returns secrets. */
export const maskIntegrations = (i: Integrations) => ({
  google: { clientId: i.google?.clientId || '', hasSecret: !!i.google?.clientSecret, connected: !!i.google?.refreshToken, email: i.google?.email || '', connectedAt: i.google?.connectedAt || '' },
  zoom: { accountId: i.zoom?.accountId || '', clientId: i.zoom?.clientId || '', hasSecret: !!i.zoom?.clientSecret },
  resend: { from: i.resend?.from || '', hasKey: !!i.resend?.apiKey },
});
