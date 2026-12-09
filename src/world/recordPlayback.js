export function createRecordPlayback(audio, onChange) {
    let tracks = [];
    let index = 0;
    let revision = 0;
    let finished = false;
    let error = false;

    function report() {
        onChange({ track: tracks[index]?.title, number: index + 1, count: tracks.length, error });
    }

    function selectTrack(next) {
        index = next;
        revision += 1;
        finished = false;
        error = false;
        audio.src = tracks[index].src;
        report();
    }

    function fail() {
        if (!tracks.length) return;
        error = true;
        report();
    }

    async function play() {
        if (!tracks.length) return;
        if (finished) selectTrack(0);
        const current = revision;
        error = false;
        report();
        try {
            await audio.play();
        } catch {
            if (current === revision) fail();
        }
    }

    function next(autoplay = !audio.paused) {
        if (index + 1 >= tracks.length) return;
        selectTrack(index + 1);
        if (autoplay) void play();
    }

    function ended() {
        if (!tracks.length) return;
        if (index + 1 < tracks.length) next(true);
        else finished = true;
    }

    function clear() {
        tracks = [];
        index = 0;
        revision += 1;
        finished = false;
        error = false;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        report();
    }

    audio.addEventListener('ended', ended);
    audio.addEventListener('error', fail);
    return {
        load(playlist) {
            tracks = playlist;
            selectTrack(0);
        },
        play,
        next,
        clear,
        dispose() {
            audio.removeEventListener('ended', ended);
            audio.removeEventListener('error', fail);
            clear();
        },
    };
}
