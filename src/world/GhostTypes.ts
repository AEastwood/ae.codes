type Evidence = 'surge' | 'cold' | 'voice' | 'trace' | 'motes' | 'script';
interface HuntContext {
    elapsed: number;
    sourceTime: number;
    inSource: boolean;
    powered: boolean;
    temperature: number;
    visible: boolean;
    candlesNear: boolean;
}
interface GhostType {
    id: string;
    label: string;
    evidence: [Evidence, Evidence, Evidence];
    description: string;
    tell: string;
    threshold: number;
    speed?: (context: HuntContext, base: number) => number;
    huntThreshold?: (context: HuntContext) => number;
    canHunt?: (context: HuntContext) => boolean;
}

export const GHOST_PROFILES: GhostType[] = [
    { id: 'weeper', label: 'Weeper', evidence: ['surge', 'voice', 'script'], threshold: 50,
        description: 'Sobs near its room and hunts the investigator with the lowest nerve.', tell: 'A faint sob carries through the room.' },
    { id: 'drifter', label: 'Drifter', evidence: ['surge', 'cold', 'motes'], threshold: 50,
        description: 'Blinks between nearby rooms and leaves no salt prints.', tell: 'The disturbance jumps several metres.' },
    { id: 'tallow', label: 'Tallow', evidence: ['cold', 'trace', 'script'], threshold: 50,
        description: 'Snuffs candles. Three snuffs can force a hunt. A candle within three metres stops a normal hunt.',
        tell: 'A flame gutters in the still air.', canHunt: ({ candlesNear }) => !candlesNear },
    { id: 'gloam', label: 'Gloam', evidence: ['voice', 'trace', 'motes'], threshold: 50,
        description: 'Trips the breaker and hunts forty percent faster when power is off.', tell: 'The power cuts out with a sharp crack.',
        speed: ({ powered }, base) => powered ? base : base * 1.4 },
    { id: 'rattler', label: 'Rattler', evidence: ['surge', 'trace', 'script'], threshold: 50,
        description: 'Throws several loose objects together and rattles the nerve of anyone nearby.', tell: 'Several objects hit the floor at once.' },
    { id: 'mourner', label: 'Mourner', evidence: ['cold', 'voice', 'motes'], threshold: 35,
        description: 'Stays near its room and starts hunts only when you are elsewhere.', tell: 'The source goes quiet when you come close.',
        canHunt: ({ inSource }) => !inSource },
    { id: 'warden', label: 'Warden', evidence: ['surge', 'cold', 'trace'], threshold: 50,
        description: 'Its hunt threshold rises to seventy after you stay in its room for twenty seconds.', tell: 'The longer you stay, the stronger it gets.',
        huntThreshold: ({ sourceTime }) => sourceTime > 20 ? 70 : 50 },
    { id: 'echo', label: 'Echo', evidence: ['voice', 'motes', 'script'], threshold: 50,
        description: 'Imitates footsteps and door knocks, and can fake a static level four.', tell: 'Two sets of footsteps, then silence.' },
    { id: 'hollow', label: 'Hollow', evidence: ['surge', 'voice', 'motes'], threshold: 50,
        description: 'Moves slowly out of sight, then accelerates sharply when it sees you.', tell: 'Its slow footsteps abruptly turn into a sprint.',
        speed: ({ visible }) => visible ? 3 : 1 },
    { id: 'lantern-eater', label: 'Lantern-Eater', evidence: ['cold', 'trace', 'motes'], threshold: 50,
        description: 'Drains the flashlight from within five metres and tracks active electronics.', tell: 'Your light dims even though the room still has power.' },
    { id: 'sleeper', label: 'Sleeper', evidence: ['surge', 'motes', 'script'], threshold: 35,
        description: 'Hardly stirs for five minutes. Then its hunt threshold rises five points per minute.', tell: 'The first minutes are unusually quiet.',
        huntThreshold: ({ elapsed }) => Math.min(90, 35 + Math.max(0, Math.floor(elapsed / 60) - 5) * 5) },
    { id: 'shiver', label: 'Shiver', evidence: ['cold', 'voice', 'script'], threshold: 50,
        description: 'It moves fast below five degrees and slowly above fifteen.', tell: 'Its pace changes when it crosses into a warmer room.',
        speed: ({ temperature }) => Math.min(2.85, Math.max(1.1, 3 - temperature * 0.12)) },
];
