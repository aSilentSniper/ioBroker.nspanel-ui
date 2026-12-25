// Helper of the tests: what the panel makes of the messages of a drawn page.
import { themeOf } from './draw';

/**
 * The pixels of a panel: a circle reaches one pixel further than its box, like on the Nextion.
 *
 * @param messages what is drawn
 * @param screen pixels so far
 */
export function paint(messages: string[], screen = new Array<string>(480 * 320).fill(String(themeOf().bg))): string[] {
	const fill = (x: number, y: number, w: number, h: number, color: string): void => {
		for (let row = y; row < y + h; row++) {
			screen.fill(color, row * 480 + x, row * 480 + x + w);
		}
	};
	for (const message of messages) {
		const [, kind, ...fields] = message.split('~');
		const [x, y, w, h] = fields.map(Number);
		if (kind === 't') {
			// the text itself counts as one color, its field has the background
			fill(x, y, w, h, `${fields[5]} ${fields.slice(8).join('~')}`);
			continue;
		}
		if (kind === 'l') {
			const steps = Math.max(Math.abs(w - x), Math.abs(h - y), 1);
			for (let i = 0; i <= steps; i++) {
				fill(Math.round(x + ((w - x) * i) / steps), Math.round(y + ((h - y) * i) / steps), 1, 1, fields[4]);
			}
			continue;
		}
		const r = kind === 'b' ? Number(fields[5]) : 0;
		fill(x + r, y, w - 2 * r, h, fields[4]);
		fill(x, y + r, w, h - 2 * r, fields[4]);
		for (const [cx, cy] of r
			? [
					[x + r, y + r],
					[x + w - r, y + r],
					[x + r, y + h - r],
					[x + w - r, y + h - r],
				]
			: []) {
			for (let dy = -r; dy <= r; dy++) {
				const half = Math.floor(Math.sqrt(r * r - dy * dy));
				fill(cx - half, cy + dy, 2 * half + 1, 1, fields[4]);
			}
		}
	}
	return screen;
}
