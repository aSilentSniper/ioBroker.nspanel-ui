// Touch measurement: five crosses, the panel reports where the finger landed, the adapter shows the offset.
import { ALIGN, AREA, Canvas, FONT, type DrawnPage, type Theme } from './draw';
import { t } from './i18n';

/** key of the detail page */
export const TOUCH_DETAIL = 'touch';

/** crosses in design coordinates: four corners and the middle, inside the safe area */
export const TOUCH_TARGETS: ReadonlyArray<{ x: number; y: number }> = [
	{ x: 70, y: 110 },
	{ x: 410, y: 110 },
	{ x: 240, y: 184 },
	{ x: 70, y: 262 },
	{ x: 410, y: 262 },
];

/** a tap in design coordinates, before any correction */
export interface TouchPoint {
	/** design x */
	x: number;
	/** design y */
	y: number;
}

/** shift of the taps against the crosses */
export interface TouchResult {
	/** mean of tap minus cross in x; the correction is the negative */
	dx: number;
	/** the same in y */
	dy: number;
	/** largest distance of a single tap from the mean, in pixels */
	spread: number;
}

const ARM = 16;

/**
 * Mean shift of the taps against the crosses.
 *
 * @param taps taps in the order of the crosses
 */
export function touchResult(taps: TouchPoint[]): TouchResult | undefined {
	const pairs = taps.slice(0, TOUCH_TARGETS.length).map((tap, i) => ({
		dx: tap.x - TOUCH_TARGETS[i].x,
		dy: tap.y - TOUCH_TARGETS[i].y,
	}));
	if (pairs.length === 0) {
		return undefined;
	}
	const dx = Math.round(pairs.reduce((sum, pair) => sum + pair.dx, 0) / pairs.length);
	const dy = Math.round(pairs.reduce((sum, pair) => sum + pair.dy, 0) / pairs.length);
	const spread = Math.max(...pairs.map(pair => Math.max(Math.abs(pair.dx - dx), Math.abs(pair.dy - dy))));
	return { dx, dy, spread };
}

/**
 * A number with its sign, as the admin field takes it.
 *
 * @param value number
 */
export function signed(value: number): string {
	return value > 0 ? `+${value}` : String(value);
}

/**
 * The page: the next cross, or the result after the last one.
 *
 * @param theme colors of the panel
 * @param taps taps so far
 */
export function touchTestPage(theme: Theme, taps: TouchPoint[]): DrawnPage {
	const canvas = new Canvas(theme);
	canvas.box(AREA.left, AREA.top, AREA.width, AREA.bottom - AREA.top);
	const step = taps.length;
	if (step < TOUCH_TARGETS.length) {
		const target = TOUCH_TARGETS[step];
		canvas.text(120, 96, 240, 28, t('Mitte des Kreuzes antippen'), {
			color: theme.muted,
			align: ALIGN.center,
		});
		canvas.text(120, 128, 240, 28, `${step + 1} / ${TOUCH_TARGETS.length}`, {
			font: FONT.num24,
			align: ALIGN.center,
		});
		for (const shift of [-1, 0, 1]) {
			canvas.line(target.x - ARM, target.y + shift, target.x + ARM, target.y + shift, theme.accent);
			canvas.line(target.x + shift, target.y - ARM, target.x + shift, target.y + ARM, theme.accent);
		}
		return canvas.build(t('Touch messen'));
	}
	const result = touchResult(taps)!;
	canvas.text(40, 84, 400, 30, t('Ausgleich unter Panels eintragen'), { color: theme.muted, align: ALIGN.center });
	canvas.text(40, 122, 400, 48, `X ${signed(-result.dx)}   Y ${signed(-result.dy)}`, {
		font: FONT.num32,
		align: ALIGN.center,
	});
	canvas.text(40, 180, 400, 30, t('Streuung ±%s px', result.spread), { color: theme.muted, align: ALIGN.center });
	canvas.button(170, 236, 140, 48, t('NOCHMAL'), 'again');
	return canvas.build(t('Touch messen'));
}
