import PropTypes from 'prop-types';

// A notepad with a few words about me and where to find me
export default function AboutApp({ links, openUrl }) {
    return (
        <div className="absolute inset-0 overflow-y-auto bg-[#f4f1e8] p-6 font-mono text-sm leading-relaxed text-[#1b1f22]">
            <p className="text-xs text-gray-500">about.txt</p>
            <h3 className="mt-3 font-sans text-3xl">Adam Eastwood</h3>
            <p className="mt-2">Developer &amp; entrepreneur building products, games, and web experiences.</p>
            <p className="mt-4 text-gray-600">You&apos;re sitting at my desk. Have a poke around: the terminal knows a few tricks, the music player has a tune, and the browser knows where to find me.</p>
            <h4 className="mt-6 font-bold">Find me</h4>
            <ul className="mt-2 space-y-1">
                {links.map((link) => (
                    <li key={link.name}>
                        <button type="button" className="text-[#2c6f68] underline underline-offset-2 hover:text-[#c0392b]" onClick={() => openUrl(link.url)}>
                            {link.name}
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

AboutApp.propTypes = { links: PropTypes.array.isRequired, openUrl: PropTypes.func.isRequired };
