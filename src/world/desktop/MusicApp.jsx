import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import KaraokeLine from '../../components/KaraokeLine';
import { useCdn } from '../../hooks/useCdn';
import { useMusicPlayer } from '../../hooks/useMusicPlayer';
import { lyricsTimeline } from '../../utils/lyrics';
import { loadAnalysis, SPECTRUM_BANDS, SPECTRUM_FPS } from '../../utils/spectrum';
import { formatTime, lineAt, TRACK } from './music';

// Bars from the pre-analysed spectrum, falling gently when paused
function Visualiser({ getPlaybackTime, isPlaying }) {
    const canvasRef = useRef(null);
    useEffect(() => {
        let analysis = null;
        let frame;
        let live = true;
        loadAnalysis().then((loaded) => { if (live) analysis = loaded; }).catch(() => {});
        const heights = new Float32Array(SPECTRUM_BANDS);
        const draw = () => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            if (ctx) {
                const { width, height } = canvas;
                const index = Math.floor(getPlaybackTime() * SPECTRUM_FPS);
                ctx.clearRect(0, 0, width, height);
                const bar = width / SPECTRUM_BANDS;
                for (let b = 0; b < SPECTRUM_BANDS; b += 1) {
                    const target = isPlaying && analysis ? (analysis.spectrum[index * SPECTRUM_BANDS + b] ?? 0) / 255 : 0.04;
                    heights[b] += (target - heights[b]) * (target > heights[b] ? 0.6 : 0.15);
                    const h = Math.max(2, heights[b] * height);
                    ctx.fillStyle = b % 2 ? '#5fd3c7' : '#ff6fae';
                    ctx.fillRect(b * bar + 1, height - h, bar - 2, h);
                }
            }
            frame = requestAnimationFrame(draw);
        };
        draw();
        return () => {
            live = false;
            cancelAnimationFrame(frame);
        };
    }, [getPlaybackTime, isPlaying]);
    return <canvas ref={canvasRef} width={320} height={56} className="h-14 w-full" aria-hidden="true" />;
}

Visualiser.propTypes = { getPlaybackTime: PropTypes.func.isRequired, isPlaying: PropTypes.bool };

// Feel Good Inc. on the desk PC: art, karaoke line, visualiser, seek bar and play / pause
export default function MusicApp() {
    const { isPlaying, togglePlayPause, currentTime, duration, progress, seekByProgress, getPlaybackTime } = useMusicPlayer();
    const { getUri } = useCdn();
    const [artFailed, setArtFailed] = useState(false);
    const line = useMemo(() => lineAt(lyricsTimeline, currentTime), [currentTime]);

    return (
        <div className="absolute inset-0 flex flex-col items-center gap-4 overflow-y-auto bg-gradient-to-b from-[#2a1f4d] to-[#0d0f1a] p-6 text-gray-100">
            <div className="aspect-square w-full max-w-64 overflow-hidden rounded-xl bg-gradient-to-br from-[#368d82] to-[#ff6fae] shadow-2xl">
                {!artFailed && (
                    <img
                        src={getUri('images/me-gorillaz.png')}
                        alt="Feel Good Inc. cover art: me, drawn Gorillaz style"
                        className={`h-full w-full object-cover transition-transform duration-700 ${isPlaying ? 'scale-105' : ''}`}
                        onError={() => setArtFailed(true)}
                    />
                )}
            </div>
            <div className="text-center">
                <h3 className="text-2xl">{TRACK.title}</h3>
                <p className="font-mono text-xs text-[#5fd3c7]">{TRACK.artist}</p>
            </div>
            <p className="min-h-[1.5em] text-center text-sm" aria-live="off">
                {line ? <KaraokeLine key={line.time} line={line} getPlaybackTime={getPlaybackTime} /> : <span className="text-gray-500">{isPlaying ? '♪' : ''}</span>}
            </p>
            <Visualiser getPlaybackTime={getPlaybackTime} isPlaying={isPlaying} />
            <div className="w-full">
                <input
                    type="range"
                    aria-label="Seek"
                    min={0}
                    max={100}
                    step={0.1}
                    value={progress}
                    onChange={(event) => seekByProgress(Number(event.target.value))}
                    className="w-full accent-[#5fd3c7]"
                />
                <div className="flex justify-between font-mono text-[11px] text-gray-400">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration)}</span>
                </div>
            </div>
            <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#5fd3c7] text-2xl text-[#0d0f1a] shadow-lg hover:brightness-110"
            >
                {isPlaying ? '❚❚' : '▶'}
            </button>
        </div>
    );
}
