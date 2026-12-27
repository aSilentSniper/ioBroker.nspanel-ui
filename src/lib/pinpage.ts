import { ALIGN, AREA, Canvas, FONT, lettersFor, wrap, type DrawnPage, type Theme } from './draw';
import { BACK_TAP_WIDTH } from './protocol';
import { t } from './i18n';
/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// PIN keypad after the design: asks before a protected page opens, three mistakes lock it for five minutes.

/** design coordinates of the keypad */
const LEFT = 224;
const TOP = 14;
const COLUMN_STEP = 80;
const ROW_STEP = 74;
const KEY_WIDTH = 74;
const KEY_HEIGHT = 68;
const KEY_RADIUS = 10;
const HEADER_BOTTOM = 60;
const BACK_WIDTH = BACK_TAP_WIDTH;

export const PIN_LENGTH = 4;
export const PIN_TRIES = 3;
export const PIN_LOCK_MS = 5 * 60 * 1000;
/** on the keypad as long as the settings have no PIN: what it protects stays locked */
export const PIN_MISSING = 'Keine PIN gesetzt';

/** keys in reading order */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'] as const;
export type PinKey = (typeof KEYS)[number];
export type PinTap = { kind: 'back' } | { kind: 'key'; key: PinKey };

/** what the panel shows beside the keypad */
export interface PinView {
	digits: number;
	hint: string;
}

/**
 * Is this a usable PIN?
 *
 * @param pin text from the settings
 */
/**
 * Does a page ask for the PIN? It does so whether a PIN is set or not, without one it stays locked.
 *
 * @param page the page
 * @param page.type type of the page
 * @param page.pin the setting of the page
 */
export function pageNeedsPin(page: { type: string; pin?: boolean }): boolean {
	return page.type === 'service' || page.pin === true;
}

export function isPin(pin: unknown): pin is string {
	return typeof pin === 'string' && new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

/**
 * The hint below the dots.
 *
 * @param lockedFor milliseconds the keypad stays locked
 * @param triesLeft tries after a mistake, undefined before the first one
 */
export function pinHint(lockedFor: number, triesLeft: number | undefined): string {
	if (lockedFor > 0) {
		return t('Gesperrt: noch %s Min.', Math.ceil(lockedFor / 60000));
	}
	if (triesLeft !== undefined) {
		return t('Falsch, noch %s %s', triesLeft, triesLeft === 1 ? t('Versuch') : t('Versuche'));
	}
	return t('Sperre nach %s Fehlern', PIN_TRIES);
}

/**
 * Instead of the keypad when no PIN is set: a hint that can be read from a distance, and where to set the PIN.
 *
 * @param theme colors of the panel
 * @param title title of the page that asked
 */
export function pinMissingPage(theme: Theme, title: string): DrawnPage {
	const canvas = new Canvas(theme);
	canvas.box(AREA.left, AREA.top, AREA.width, AREA.bottom - AREA.top);
	canvas.text(40, 96, 400, 48, t('KEINE PIN GESETZT'), { font: FONT.num32, align: ALIGN.center });
	const lines = wrap(
		t('Gesperrt, bis im Admin unter „Anzeige“ eine PIN gesetzt ist.'),
		lettersFor(400, FONT.text),
		3,
	);
	lines.forEach((line, i) =>
		canvas.text(40, 168 + i * 32, 400, 30, line, { font: FONT.text, color: theme.muted, align: ALIGN.center }),
	);
	return canvas.build(title);
}

/**
 * Messages of the keypad page.
 *
 * @param view what is shown
 */
export function pinMessages(view: PinView): string[] {
	// the title comes along: the HMI has no texts of its own (since HMI 0.4.0)
	return [`pn~k~${t('PIN EINGEBEN')}`, pinStateMessage(view)];
}

/**
 * Message for the dots and the hint.
 *
 * @param view what is shown
 */
export function pinStateMessage(view: PinView): string {
	return `pn~s~${view.digits}~${view.hint}`;
}

/**
 * What a tap hits.
 *
 * @param x design x
 * @param y design y
 */
export function pinTapAt(x: number, y: number): PinTap | undefined {
	if (x < BACK_WIDTH && y < HEADER_BOTTOM) {
		return { kind: 'back' };
	}
	const column = Math.floor((x - LEFT) / COLUMN_STEP);
	const row = Math.floor((y - TOP) / ROW_STEP);
	if (column < 0 || column > 2 || row < 0 || row > 3) {
		return undefined;
	}
	if (x - (LEFT + column * COLUMN_STEP) >= KEY_WIDTH || y - (TOP + row * ROW_STEP) >= KEY_HEIGHT) {
		return undefined;
	}
	return { kind: 'key', key: KEYS[row * 3 + column] };
}

/**
 * A key as it is drawn, or in the accent color while the finger is on it.
 *
 * @param key the key
 * @param pressed the finger is on it
 * @param theme colors of the panel
 */
export function pinKeyMessage(key: PinKey, pressed: boolean, theme: Theme): string[] {
	const index = KEYS.indexOf(key);
	const ok = key === 'ok';
	// OK is in the accent color all the time, it turns light instead
	let [color, back] = ok ? [theme.onAccent, theme.accent] : [theme.text, key === 'del' ? theme.tileAlt : theme.tile];
	if (pressed) {
		[color, back] = ok ? [theme.bg, theme.text] : [theme.onAccent, theme.accent];
	}
	const x = LEFT + (index % 3) * COLUMN_STEP;
	const y = TOP + Math.floor(index / 3) * ROW_STEP;
	const label = key === 'del' ? '<' : key.toUpperCase();
	const text = (top: number, height: number, inset: number): string =>
		`dr~t~${x + inset}~${top}~${KEY_WIDTH - 2 * inset}~${height}~${color}~${back}~${FONT.num32}~${ALIGN.center}~${label}`;
	// like the display draws the others: with round corners only from HMI_CENTERED on
	return theme.centered
		? [
				`dr~b~${x}~${y}~${KEY_WIDTH}~${KEY_HEIGHT}~${back}~${KEY_RADIUS}`,
				text(y + KEY_RADIUS, KEY_HEIGHT - 2 * KEY_RADIUS, KEY_RADIUS),
			]
		: [text(y, KEY_HEIGHT, 0)];
}
