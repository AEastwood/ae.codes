import { useRef } from 'react';
import PropTypes from 'prop-types';
import { APPS, frameOf, TITLE_BAR } from './windows';

export function AppTile({ app, size = 44 }) {
    const { glyph, tile, ink } = APPS[app];
    return (
        <span
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center rounded-xl font-mono font-bold shadow-[0_2px_0_rgba(0,0,0,0.35)]"
            style={{ width: size, height: size, background: tile, color: ink, fontSize: size * (glyph.length > 2 ? 0.3 : 0.42) }}
        >
            {glyph}
        </span>
    );
}

AppTile.propTypes = { app: PropTypes.string.isRequired, size: PropTypes.number };

// A draggable window: title bar with minimise / maximise / close, content below
export default function Window({ window, focused, scale, scaleY = scale, compact, dispatch, children }) {
    const drag = useRef(null);
    const frame = compact ? null : frameOf(window);
    const { title } = APPS[window.app];

    const onPointerDown = (event) => {
        if (compact || window.maximized || event.target.closest('button')) return;
        drag.current = { x: event.clientX, y: event.clientY, startX: window.x, startY: window.y };
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event) => {
        if (!drag.current) return;
        const { x, y, startX, startY } = drag.current;
        dispatch({ type: 'move', app: window.app, x: startX + (event.clientX - x) / scale, y: startY + (event.clientY - y) / scaleY });
    };
    const endDrag = () => { drag.current = null; };

    return (
        <section
            role="dialog"
            aria-label={title}
            className={`pointer-events-auto absolute flex flex-col overflow-hidden border bg-[#101716] shadow-2xl ${compact ? 'inset-0 bottom-[46px]' : 'rounded-lg'} ${focused ? 'border-[#5fd3c7]/50' : 'border-white/10'}`}
            style={{
                ...(frame ? { left: frame.x, top: frame.y, width: frame.w, height: frame.h } : {}),
                zIndex: window.z,
                display: window.minimized ? 'none' : undefined,
            }}
            onPointerDown={() => !focused && dispatch({ type: 'focus', app: window.app })}
        >
            <header
                className={`flex shrink-0 items-center gap-2 px-2 ${focused ? 'bg-[#183330]' : 'bg-[#141d1c]'} ${compact || window.maximized ? '' : 'cursor-grab active:cursor-grabbing'}`}
                style={{ height: TITLE_BAR, touchAction: 'none' }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onDoubleClick={() => !compact && dispatch({ type: 'toggleMaximize', app: window.app })}
            >
                <AppTile app={window.app} size={20} />
                <h2 className="flex-1 truncate font-mono text-[13px] text-gray-200">{title}</h2>
                <button type="button" aria-label={`Minimise ${title}`} className="h-6 w-7 rounded text-gray-300 hover:bg-white/10" onClick={() => dispatch({ type: 'minimize', app: window.app })}>–</button>
                {!compact && (
                    <button type="button" aria-label={`Maximise ${title}`} className="h-6 w-7 rounded text-gray-300 hover:bg-white/10" onClick={() => dispatch({ type: 'toggleMaximize', app: window.app })}>□</button>
                )}
                <button type="button" aria-label={`Close ${title}`} className="h-6 w-7 rounded text-gray-300 hover:bg-[#c0392b]" onClick={() => dispatch({ type: 'close', app: window.app })}>×</button>
            </header>
            <div className="relative min-h-0 flex-1">{children}</div>
        </section>
    );
}

Window.propTypes = {
    window: PropTypes.shape({
        app: PropTypes.string.isRequired,
        x: PropTypes.number,
        y: PropTypes.number,
        w: PropTypes.number,
        h: PropTypes.number,
        z: PropTypes.number,
        minimized: PropTypes.bool,
        maximized: PropTypes.bool,
    }).isRequired,
    focused: PropTypes.bool,
    scale: PropTypes.number,
    scaleY: PropTypes.number,
    compact: PropTypes.bool,
    dispatch: PropTypes.func.isRequired,
    children: PropTypes.node,
};
