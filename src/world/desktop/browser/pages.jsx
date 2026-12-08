import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';

const pageShape = PropTypes.object.isRequired;

function OpenButton({ url, label, colour = '#2c6f68', ink = '#ffffff' }) {
    const external = !url.startsWith('mailto:');
    return (
        <a
            href={url}
            target={external ? '_blank' : undefined}
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full px-5 py-2 font-sans text-sm font-semibold shadow hover:brightness-110"
            style={{ background: colour, color: ink }}
        >
            {label} {external ? '↗' : ''}
        </a>
    );
}

OpenButton.propTypes = { url: PropTypes.string.isRequired, label: PropTypes.string.isRequired, colour: PropTypes.string, ink: PropTypes.string };

// Start page: a search-ish box and a tile per link
export function HomePage({ links, navigate }) {
    const [query, setQuery] = useState('');
    return (
        <div className="flex min-h-full flex-col items-center bg-gradient-to-b from-[#0f2a2e] to-[#2a1f4d] px-6 py-14 text-gray-100">
            <p className="text-5xl">ae.codes</p>
            <p className="mt-2 font-mono text-xs text-[#5fd3c7]">the only internet this PC has</p>
            <form
                className="mt-8 w-full max-w-md"
                onSubmit={(event) => {
                    event.preventDefault();
                    navigate(query);
                }}
            >
                <input
                    aria-label="Search or type a URL"
                    className="w-full rounded-full border border-white/15 bg-black/30 px-5 py-2.5 font-mono text-sm outline-none focus:border-[#5fd3c7]"
                    placeholder="Search my socials or type an address"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
            </form>
            <ul className="mt-10 grid w-full max-w-lg grid-cols-3 gap-4 sm:grid-cols-5">
                {links.map((link) => (
                    <li key={link.name}>
                        <button
                            type="button"
                            onClick={() => navigate(link.url)}
                            className="flex w-full flex-col items-center gap-2 rounded-xl p-3 hover:bg-white/10"
                        >
                            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e2dccb] font-mono text-lg font-bold text-[#1b1f22]">
                                {link.name[0]}
                            </span>
                            <span className="text-xs">{link.name}</span>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

HomePage.propTypes = { links: PropTypes.array.isRequired, navigate: PropTypes.func.isRequired };

// One fetch per user per visit: GitHub's API allows 60 an hour per visitor
const githubCache = new Map();
function loadGitHub(handle) {
    if (!githubCache.has(handle)) {
        const get = (path) => fetch(`https://api.github.com/${path}`).then((response) => (response.ok ? response.json() : Promise.reject(response.status)));
        const request = Promise.all([get(`users/${handle}`), get(`users/${handle}/repos?sort=pushed&per_page=6`)])
            .then(([user, repos]) => ({ user, repos }))
            .catch((error) => {
                githubCache.delete(handle);
                throw error;
            });
        githubCache.set(handle, request);
    }
    return githubCache.get(handle);
}

// My real GitHub profile, from the public API
export function GitHubPage({ page }) {
    const [state, setState] = useState({ status: 'loading' });
    useEffect(() => {
        let live = true;
        loadGitHub(page.handle)
            .then((data) => live && setState({ status: 'ready', ...data }))
            .catch(() => live && setState({ status: 'error' }));
        return () => { live = false; };
    }, [page.handle]);

    if (state.status !== 'ready') {
        return (
            <div className="flex min-h-full flex-col items-center justify-center gap-4 bg-[#0d1117] p-8 text-center text-[#e6edf3]">
                <p className="font-mono text-sm text-[#7d8590]">
                    {state.status === 'loading' ? `Loading github.com/${page.handle}…` : 'GitHub didn\'t answer this time.'}
                </p>
                {state.status === 'error' && <OpenButton url={page.url} label="Open GitHub" colour="#238636" />}
            </div>
        );
    }
    const { user, repos } = state;
    return (
        <div className="min-h-full bg-[#0d1117] p-6 font-sans text-[#e6edf3]">
            <div className="flex flex-wrap items-center gap-5">
                <img src={user.avatar_url} alt="" className="h-24 w-24 rounded-full border border-[#30363d]" />
                <div className="min-w-0 flex-1">
                    <h3 className="text-2xl font-semibold">{user.name ?? user.login}</h3>
                    <p className="text-lg text-[#7d8590]">{user.login}</p>
                    {user.bio && <p className="mt-1 text-sm">{user.bio}</p>}
                    <p className="mt-2 text-sm text-[#7d8590]">
                        <b className="text-[#e6edf3]">{user.followers}</b> followers · <b className="text-[#e6edf3]">{user.following}</b> following · <b className="text-[#e6edf3]">{user.public_repos}</b> repos
                    </p>
                </div>
                <OpenButton url={user.html_url} label="Open on GitHub" colour="#238636" />
            </div>
            {repos.length > 0 && <h4 className="mt-6 mb-3 text-sm font-semibold text-[#7d8590]">Recently pushed</h4>}
            <ul className="grid gap-3 sm:grid-cols-2">
                {repos.map((repo) => (
                    <li key={repo.id}>
                        <a href={repo.html_url} target="_blank" rel="noreferrer" className="block h-full rounded-md border border-[#30363d] p-3 hover:border-[#2f81f7]">
                            <span className="font-semibold text-[#2f81f7]">{repo.name}</span>
                            {repo.description && <p className="mt-1 line-clamp-2 text-xs text-[#7d8590]">{repo.description}</p>}
                            <p className="mt-2 text-xs text-[#7d8590]">
                                {repo.language && <span className="mr-3">{repo.language}</span>}★ {repo.stargazers_count}
                            </p>
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    );
}

GitHubPage.propTypes = { page: pageShape };

// Sites that won't be shown inside another page: say so, and offer the real thing
export function SocialPage({ page }) {
    const { brand, link, handle } = page;
    return (
        <div className="flex min-h-full flex-col items-center justify-center gap-5 p-8 text-center" style={{ background: brand.colour, color: brand.accent }}>
            <span className="flex h-24 w-24 items-center justify-center rounded-full border-4 text-4xl font-bold" style={{ borderColor: brand.accent }}>
                {link.name[0]}
            </span>
            <div>
                <h3 className="text-3xl font-bold">@{handle}</h3>
                <p className="mt-1 text-sm opacity-80">Adam Eastwood on {link.name}</p>
            </div>
            <p className="max-w-sm text-sm opacity-80">{link.name} doesn&apos;t let other sites show its pages, so this is as far as this little PC can take you.</p>
            <OpenButton url={page.url} label={`Open ${link.name}`} colour={brand.accent} ink={brand.colour} />
        </div>
    );
}

SocialPage.propTypes = { page: pageShape };

// A tiny compose form that hands off to the visitor's own mail app
export function MailPage({ page }) {
    const [subject, setSubject] = useState('Hello from your room');
    const [body, setBody] = useState('');
    const href = `mailto:${page.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    return (
        <div className="flex min-h-full flex-col gap-3 bg-[#f4f1e8] p-6 font-sans text-sm text-[#1b1f22]">
            <p><span className="text-gray-500">To:</span> {page.email}</p>
            <label className="flex items-center gap-2">
                <span className="text-gray-500">Subject:</span>
                <input className="flex-1 rounded border border-gray-300 bg-white px-2 py-1" value={subject} onChange={(event) => setSubject(event.target.value)} />
            </label>
            <textarea
                aria-label="Message"
                className="min-h-40 flex-1 rounded border border-gray-300 bg-white p-2"
                placeholder="Say hi…"
                value={body}
                onChange={(event) => setBody(event.target.value)}
            />
            <div><OpenButton url={href} label="Send with your mail app" colour="#2c6f68" /></div>
        </div>
    );
}

MailPage.propTypes = { page: pageShape };

export function OfflinePage({ page, navigate }) {
    return (
        <div className="flex min-h-full flex-col items-center justify-center gap-3 bg-[#f4f1e8] p-8 text-center text-[#1b1f22]">
            <p className="font-mono text-4xl">¯\_(ツ)_/¯</p>
            <h3 className="text-xl font-semibold">This PC can&apos;t reach {page.title}</h3>
            <p className="max-w-sm text-sm text-gray-600">It&apos;s only allowed out to my socials. Try a bookmark.</p>
            <button type="button" className="mt-2 rounded-full bg-[#2c6f68] px-5 py-2 text-sm text-white" onClick={() => navigate('')}>Back to start</button>
        </div>
    );
}

OfflinePage.propTypes = { page: pageShape, navigate: PropTypes.func.isRequired };
