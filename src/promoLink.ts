/**
 * A promo code from a landing page or an ad link (?promo=CODE). It is kept for the visit (sessionStorage), so it is
 * still there when the visitor reaches the booking form on another page. The server checks the code itself.
 */
const KEY = 'site-promo';
const CODE = /^[A-Z0-9][A-Z0-9-]{2,31}$/;

/** Reads ?promo= from the address (once, at start) and remembers it; returns the code kept for this visit. */
export const capturePromo = (): string => {
  try {
    const fromUrl = (new URLSearchParams(window.location.search).get('promo') || '').trim().toUpperCase();
    if (CODE.test(fromUrl)) sessionStorage.setItem(KEY, fromUrl);
    const kept = (sessionStorage.getItem(KEY) || '').toUpperCase();
    return CODE.test(kept) ? kept : '';
  } catch { return ''; }
};
