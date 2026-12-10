const CDN_BASE = import.meta.env.VITE_CDN_BASE || 'https://cdn.esg.sh/ae-codes';

function getCdnUri(path) {
    const cleanPath = path.replace(/^\/+/, '').replace(/\/+$/, '');
    return `${CDN_BASE.replace(/\/+$/, '')}/${cleanPath}`;
}

export function useCdn() {
    return { getUri: getCdnUri };
}
