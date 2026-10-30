/**
 * Reads a clock time.
 *
 * @param text time like "23:00" or "6:30"
 * @returns minutes since midnight, undefined if it is not a time
 */
export function parseClock(text: string | undefined): number | undefined {
	const match = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text ?? '');
	if (!match) {
		return undefined;
	}
	const hours = Number(match[1]);
	const minutes = Number(match[2]);
	return hours < 24 && minutes < 60 ? hours * 60 + minutes : undefined;
}

/**
 * Is the time inside the night window? The window may pass midnight (23:00 to 06:00).
 *
 * @param now current time
 * @param from start of the night, e.g. "23:00"
 * @param to end of the night, e.g. "06:00"
 */
export function isNight(now: Date, from: string | undefined, to: string | undefined): boolean {
	const start = parseClock(from);
	const end = parseClock(to);
	if (start === undefined || end === undefined || start === end) {
		return false;
	}
	const minute = now.getHours() * 60 + now.getMinutes();
	return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}
