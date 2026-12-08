import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { GitHubPage, HomePage, MailPage, OfflinePage, SocialPage } from './pages';
import { HOME, resolveAddress } from './routes';

const PAGES = { github: GitHubPage, social: SocialPage, mail: MailPage, offline: OfflinePage, home: HomePage };

/*
  A small browser: back / forward / home, an address bar and a bookmarks bar of my links. `request`
  ({ url, nonce }) lets other apps send it somewhere, e.g. `open github` in the terminal.
*/
export default function BrowserApp({ links, request, onPage }) {
    const [history, setHistory] = useState(() => ({ stack: [resolveAddress(request?.url ?? HOME, links)], index: 0 }));
    const page = history.stack[history.index];
    const [address, setAddress] = useState(page.kind === 'home' ? '' : page.url);

    const navigate = (input) => {
        const next = resolveAddress(input, links);
        setHistory((current) => ({ stack: [...current.stack.slice(0, current.index + 1), next], index: current.index + 1 }));
    };
    const go = (step) => setHistory((current) => ({ ...current, index: Math.min(Math.max(0, current.index + step), current.stack.length - 1) }));

    // Sent here by another app
    const [handled, setHandled] = useState(request?.nonce);
    if (request && request.nonce !== handled) {
        setHandled(request.nonce);
        const next = resolveAddress(request.url, links);
        setHistory((current) => ({ stack: [...current.stack.slice(0, current.index + 1), next], index: current.index + 1 }));
    }

    const [shown, setShown] = useState(page);
    if (shown !== page) {
        setShown(page);
        setAddress(page.kind === 'home' ? '' : page.url);
    }

    useEffect(() => {
        onPage?.({ url: page.kind === 'home' ? 'ae.codes' : page.url.replace(/^https?:\/\//, ''), title: page.title, kind: page.kind });
    }, [page, onPage]);

    const Page = PAGES[page.kind];
    const navButton = 'h-7 w-7 rounded text-gray-300 enabled:hover:bg-white/10 disabled:opacity-30';

    return (
        <div className="absolute inset-0 flex flex-col bg-[#1b2524]">
            <div className="flex items-center gap-1 px-2 py-1.5">
                <button type="button" aria-label="Back" className={navButton} disabled={history.index === 0} onClick={() => go(-1)}>←</button>
                <button type="button" aria-label="Forward" className={navButton} disabled={history.index >= history.stack.length - 1} onClick={() => go(1)}>→</button>
                <button type="button" aria-label="Home" className={navButton} onClick={() => navigate(HOME)}>⌂</button>
                <form
                    className="ml-1 flex-1"
                    onSubmit={(event) => {
                        event.preventDefault();
                        navigate(address);
                    }}
                >
                    <input
                        aria-label="Address"
                        className="w-full rounded-full bg-black/35 px-4 py-1 font-mono text-[13px] text-gray-100 outline-none focus:ring-1 focus:ring-[#5fd3c7]"
                        placeholder="Search or type an address"
                        value={address}
                        onChange={(event) => setAddress(event.target.value)}
                        onFocus={(event) => event.target.select()}
                    />
                </form>
            </div>
            <nav aria-label="Bookmarks" className="flex gap-1 overflow-x-auto border-b border-black/40 px-2 pb-1.5">
                {links.map((link) => (
                    <button
                        key={link.name}
                        type="button"
                        className="shrink-0 rounded px-2 py-0.5 text-xs text-gray-300 hover:bg-white/10"
                        onClick={() => navigate(link.url)}
                    >
                        {link.name}
                    </button>
                ))}
            </nav>
            <div className="min-h-0 flex-1 overflow-y-auto">
                <Page key={`${history.index}-${page.url}`} page={page} links={links} navigate={navigate} />
            </div>
        </div>
    );
}

BrowserApp.propTypes = {
    links: PropTypes.array.isRequired,
    request: PropTypes.shape({ url: PropTypes.string, nonce: PropTypes.number }),
    onPage: PropTypes.func,
};
