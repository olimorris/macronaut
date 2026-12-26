// The service worker keeps this page, and opens it in place of any page that can't be reached. It's
// built empty, with nobody signed in. In the browser, SvelteKit then loads the page in the address.
export const prerender = true;
export const ssr = false;
