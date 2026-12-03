/**
 * "When can you collect?" choices for the offer filter. Each one turns into the pickupFrom / pickupTo
 * times the API understands (offers whose pickup window overlaps them), worked out in the customer's own time zone.
 */
export const PICKUP_OPTIONS = [
	{ value: '', label: 'Any time' },
	{ value: 'now', label: 'Open for pickup now' },
	{ value: 'today', label: 'Rest of today' },
	{ value: 'tomorrow', label: 'Tomorrow' },
];

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** @returns {{ pickupFrom?: string, pickupTo?: string }} */
export function pickupRange(choice, now = new Date()) {
	if (choice === 'now') return { pickupFrom: now.toISOString(), pickupTo: new Date(now.getTime() + 60 * 1000).toISOString() };
	const today = startOfDay(now);
	const dayAfter = (offset) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
	if (choice === 'today') return { pickupFrom: now.toISOString(), pickupTo: dayAfter(1).toISOString() };
	if (choice === 'tomorrow') return { pickupFrom: dayAfter(1).toISOString(), pickupTo: dayAfter(2).toISOString() };
	return {};
}
