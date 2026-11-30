// Dokąd wrócić po logowaniu: strony gry (https://*.margonem.pl) albo nasze strony z SITE_PAGES,
// żeby nie dało się przekierować sesji na obcą domenę. Bez query i hasha — na końcu doklejamy własny #hidden=...
const DEFAULT_RETURN_URL = 'https://nubes.margonem.pl/';
const SITE_ORIGIN = 'https://margonem.vercel.app';
const SITE_PAGES = ['/stats'];

function sanitizeReturnUrl(value) {
    try {
        const url = new URL(value);
        const isGame = url.protocol === 'https:' && (url.hostname === 'margonem.pl' || url.hostname.endsWith('.margonem.pl'));
        const isSitePage = url.origin === SITE_ORIGIN && SITE_PAGES.includes(url.pathname.replace(/\/$/, ''));
        return isGame || isSitePage ? url.origin + url.pathname : DEFAULT_RETURN_URL;
    } catch {
        return DEFAULT_RETURN_URL;
    }
}

module.exports = { sanitizeReturnUrl };
