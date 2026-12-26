import { dev } from '$app/env';
import type { Cookies } from '@sveltejs/kit';

const DAY = 24 * 60 * 60;

/** How long the browser keeps each cookie, in seconds. The server has its own limit on sessions. */
const maxAge = { session: 365 * DAY, device: 400 * DAY, 'pending-sign-in': 10 * 60 };

type CookieName = keyof typeof maxAge;

// Browsers only accept a `__Host-` cookie that's Secure, for this exact host. Local development
// doesn't use HTTPS, so it has to do without.
const fullName = (name: CookieName) => (dev ? name : `__Host-${name}`);

export const readCookie = (cookies: Cookies, name: CookieName) => cookies.get(fullName(name));

export function setCookie(cookies: Cookies, name: CookieName, value: string) {
	cookies.set(fullName(name), value, { ...attributes, maxAge: maxAge[name] });
}

export function deleteCookie(cookies: Cookies, name: CookieName) {
	cookies.delete(fullName(name), attributes);
}

const attributes = { path: '/', httpOnly: true, secure: !dev, sameSite: 'lax' } as const;
