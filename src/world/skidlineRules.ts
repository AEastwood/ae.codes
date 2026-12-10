export const CHAIR_CLASSES = [
    { id: 'casual', label: 'Casual Roll', pace: 0.86, rival: 0.98, driftCap: 0.52 },
    { id: 'standard', label: 'Office Class', pace: 1, rival: 1.01, driftCap: 0.76 },
    { id: 'pro', label: 'Pro Swivel', pace: 1.13, rival: 1.035, driftCap: 1 },
] as const;

export const CHAIR_BUILDS = [
    { id: 'task', label: 'Task Chair', pace: 1, grip: 1, launch: 1, mass: 1 },
    { id: 'stool', label: 'Drafting Stool', pace: 0.98, grip: 1.12, launch: 1.10, mass: 0.78 },
    { id: 'executive', label: 'Executive Chair', pace: 1.035, grip: 0.94, launch: 0.96, mass: 1.3 },
] as const;

export const CASTER_SETS = [
    { id: 'stock', label: 'Stock Casters', pace: 1, grip: 1 },
    { id: 'rubber', label: 'Soft Rubber', pace: 0.983, grip: 1.12 },
    { id: 'roller', label: 'Roller Casters', pace: 1.021, grip: 0.91 },
] as const;

export const SKIDLINE_GRID = [
    ['You', '#54f6d6'], ['The Ghost', '#bda6ff'], ['Specimen 07', '#d4f56e'],
    ['Mina from IT', '#f67b82'], ['Dev on Call', '#57bafd'], ['Pat from Payroll', '#f5b750'],
    ['Night Porter', '#e9e9ff'], ['The Intern', '#e884d9'],
] as const;

const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
export const cupPoints = (place: number) => POINTS[place - 1] ?? 0;

export const OFFICE_ITEMS = [
    'Spark Stapler', 'Ricochet Puck', 'Mail Drone', 'Coffee Boost', 'Coffee Pack',
    'Bubble Wrap', 'Badge Lanyard', 'Glue Spill', 'Swivel Charge', 'Static Cloud',
] as const;
const ITEM_WEIGHTS = [
    [24, 12, 3, 14, 0, 27, 2, 15, 2, 1],
    [17, 15, 11, 15, 6, 12, 10, 8, 4, 2],
    [6, 9, 16, 11, 16, 6, 12, 3, 13, 8],
] as const;
export { ITEM_WEIGHTS };

export function rollOfficeItem(place: number, entrants: number, random: () => number) {
    const progress = (place - 1) / Math.max(1, entrants - 1);
    const weights = ITEM_WEIGHTS[progress < 0.25 ? 0 : progress < 0.65 ? 1 : 2];
    let ticket = random() * 100;
    for (const [index, weight] of weights.entries()) {
        ticket -= weight;
        if (ticket < 0) return OFFICE_ITEMS[index];
    }
    return OFFICE_ITEMS[0];
}

export function createCheckpoints(length: number) {
    const spacing = length / Math.ceil(length / 20);
    let next = 0;
    return {
        get checkpoint() { return Math.max(0, next - 1) * spacing; },
        get progress() { return next * spacing; },
        update(before: number, after: number, valid: boolean) {
            const gate = next * spacing;
            if (valid && before <= gate && after > gate && after - before < spacing * 0.75) next += 1;
        },
    };
}

export const RACE_STEP = 1 / 60;
