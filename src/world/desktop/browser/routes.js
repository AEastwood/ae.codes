// The PC's browser can only reach a few places: its start page and my socials.

export const HOME = 'ae://start';

const BRANDS = {
    github: { colour: '#24292f', accent: '#2f81f7' },
    linkedin: { colour: '#0a66c2', accent: '#ffffff' },
    instagram: { colour: '#c13584', accent: '#feda75' },
    x: { colour: '#000000', accent: '#e7e9ea' },
};

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

// "https://www.GitHub.com/aeastwood/" -> "github.com/aeastwood"
export function normalise(url) {
    return url.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
}

const hostOf = (url) => normalise(url).split('/')[0];

// The handle at the end of a profile URL
export function handleOf(url) {
    const parts = normalise(url).split('/').filter(Boolean);
    return parts.length > 1 ? parts[parts.length - 1] : '';
}

function pageFor(link) {
    if (link.url.startsWith('mailto:')) {
        return { kind: 'mail', url: link.url, title: 'New message', link, email: link.url.replace(/^mailto:/, '') };
    }
    const handle = handleOf(link.url);
    const key = slug(link.name);
    if (hostOf(link.url) === 'github.com') {
        return { kind: 'github', url: link.url, title: `${handle} · GitHub`, link, handle, brand: BRANDS.github };
    }
    return { kind: 'social', url: link.url, title: `${link.name} · ${handle}`, link, handle, brand: BRANDS[key] ?? { colour: '#2c6f68', accent: '#e2dccb' } };
}

/*
  Works out where an address goes: the start page, one of my links (by URL, domain or name), or
  "offline" for anywhere else.
*/
export function resolveAddress(input, links) {
    const raw = (input ?? '').trim();
    const typed = normalise(raw);
    if (!typed || typed === normalise(HOME) || typed === 'ae.codes' || typed === 'home' || raw === HOME) {
        return { kind: 'home', url: HOME, title: 'Start' };
    }
    const byUrl = links.find((link) => normalise(link.url) === typed || normalise(link.url).replace(/^mailto:/, '') === typed);
    const byHost = links.find((link) => !link.url.startsWith('mailto:') && hostOf(link.url) === typed.split('/')[0]);
    const byName = links.find((link) => slug(link.name) === slug(raw) || slug(link.name).startsWith(slug(raw)));
    const byEmail = raw.startsWith('mailto:') || raw.includes('@') ? links.find((link) => link.url.startsWith('mailto:')) : null;
    const link = byUrl ?? byEmail ?? byHost ?? (slug(raw) ? byName : null);
    if (link) return pageFor(link);
    const url = /^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`;
    return { kind: 'offline', url, title: normalise(raw) };
}
