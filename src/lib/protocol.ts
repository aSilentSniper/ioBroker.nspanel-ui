import { t } from './i18n';
/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Text protocol between adapter and panel, see docs/protocol.md.

export type PanelEvent =
	| {
			type: 'hello';
			tftVersion: string;
			protoVersion: string;
			model: string;
	  }
	| {
			type: 'btn';
			page: string;
			slot: number;
			action: string;
	  }
	/** a lifted finger; since HMI 0.6.0 also where it was lifted, for swiping */
	| { type: 'xy'; page: string; x: number; y: number; endX?: number; endY?: number }
	| { type: 'nav'; direction: string }
	| { type: 'wake' }
	| { type: 'bad'; command: string }
	/** finger down; since HMI 0.5.0 with the place, so a long press acts while the finger is still down */
	| { type: 'press'; page?: string; x?: number; y?: number }
	| { type: 'unknown'; text: string };

export type ThemeRole = 'bg' | 'tile' | 'tileAlt' | 'text' | 'muted' | 'accent' | 'ok' | 'warn' | 'info';

export const DEFAULT_THEME: Record<ThemeRole, string> = {
	bg: '#0F1115',
	tile: '#1A1D23',
	tileAlt: '#262A32',
	text: '#F2F3F5',
	muted: '#A7ADB8',
	accent: '#FF6B2C',
	ok: '#34C759',
	warn: '#FFD60A',
	info: '#5AC8FA',
};

/** dark text and symbols on a bright color (accent, ok, warn, info) */
export const INK_ON_COLOR = '#111111';

/** HMI version this adapter expects and ships; older ones get an update offer */
export const HMI_VERSION = '0.10.0';
/** from this display software on, symbols stand in the middle of their field and the PIN keys are round */
export const HMI_CENTERED = '0.10.0';

export const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WEEKDAYS_LONG = ['SONNTAG', 'MONTAG', 'DIENSTAG', 'MITTWOCH', 'DONNERSTAG', 'FREITAG', 'SAMSTAG'];

/**
 * Field and list separators must not appear in user text.
 *
 * @param text any user text
 */
export function clean(text: string): string {
	return text.replace(/[~|]/g, '-');
}

/**
 * Converts #RRGGBB to the RGB565 number the Nextion display expects.
 *
 * @param hex color like "#FF6B2C"
 */
export function hexToRgb565(hex: string): number {
	const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
	if (!match) {
		throw new Error(`Invalid color: ${hex}`);
	}
	const value = parseInt(match[1], 16);
	const r = (value >> 16) & 0xff;
	const g = (value >> 8) & 0xff;
	const b = value & 0xff;
	return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
}

/**
 * A usable accent color: anything but #RRGGBB becomes the standard color.
 *
 * @param accent color from the settings
 */
export function normalizeAccent(accent: unknown): string {
	return typeof accent === 'string' && /^#[0-9a-f]{6}$/i.test(accent.trim())
		? accent.trim().toUpperCase()
		: DEFAULT_THEME.accent;
}

/** contrast text needs on the panel: WCAG AA for large text, the notes on the panel are bold (Violett tested readable) */
export const MIN_TEXT_CONTRAST = 3;

/**
 * Color of text and symbols on the accent color: dark on bright colors, light on dark ones.
 * Light wins as soon as it reaches MIN_TEXT_CONTRAST, not only when it has the higher contrast:
 * saturated red, pink, blue and violet look darker on the panel than they measure, white reads better on them
 * (photo of 22.11.2026). Below that limit (e.g. orange #F26B1D) the higher contrast decides.
 *
 * @param accent color like "#FF6B2C"
 */
export function onAccentColor(accent: string): string {
	const light = contrastRatio(accent, DEFAULT_THEME.text);
	return light >= MIN_TEXT_CONTRAST || light > contrastRatio(accent, INK_ON_COLOR)
		? DEFAULT_THEME.text
		: INK_ON_COLOR;
}

/**
 * Relative luminance of a color (WCAG).
 *
 * @param color color like "#FF6B2C"
 */
function luminance(color: string): number {
	const [r, g, b] = [1, 3, 5]
		.map(start => parseInt(color.slice(start, start + 2), 16) / 255)
		.map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Contrast of two colors, from 1 (none) to 21 (black on white).
 *
 * @param a color like "#FF6B2C"
 * @param b color like "#1A1D23"
 */
export function contrastRatio(a: string, b: string): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (light + 0.05) / (dark + 0.05);
}

/**
 * Builds the theme message: the accent color and the color of what is drawn on it.
 *
 * @param accent color like "#FF6B2C"
 */
export function themeMessage(accent: string = DEFAULT_THEME.accent): string {
	return `theme~${hexToRgb565(accent)}~${hexToRgb565(onAccentColor(accent))}`;
}

/**
 * Is a version older than the wanted one? Unknown versions count as older.
 *
 * @param version version on the panel, e.g. "0.1.2"
 * @param wanted version the adapter ships
 */
export function isOlder(version: string | undefined, wanted: string): boolean {
	const parts = (text: string): number[] => text.split('.').map(part => Number(part) || 0);
	if (!version) {
		return true;
	}
	const [have, want] = [parts(version), parts(wanted)];
	for (let i = 0; i < Math.max(have.length, want.length); i++) {
		if ((have[i] ?? 0) !== (want[i] ?? 0)) {
			return (have[i] ?? 0) < (want[i] ?? 0);
		}
	}
	return false;
}

/**
 * Builds the time message (also the heartbeat).
 *
 * @param date point in time to show
 * @param line stands on the screensaver in place of the date
 */
export function timeMessage(date: Date, line?: string): string {
	const pad = (n: number): string => String(n).padStart(2, '0');
	const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
	const day = `${t(WEEKDAYS[date.getDay()])} ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`;
	const longDay = `${t(WEEKDAYS_LONG[date.getDay()])} ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`;
	return `time~${time}~${day}~${line ? clean(line) : longDay}`;
}

/**
 * Builds the page header message.
 *
 * @param template page template, "fp" or "saver"
 * @param title page title
 * @param info text on the right of the title bar
 * @param pageId id the panel reports back in events
 */
export function pageMessage(template: string, title: string, info: string, pageId: string): string {
	return `pg~${template}~${clean(title)}~${clean(info)}~${pageId}`;
}

/**
 * Builds the brightness message.
 *
 * @param percent backlight brightness 0..100
 */
export function dimMessage(percent: number): string {
	return `dim~${Math.min(100, Math.max(0, Math.round(percent)))}`;
}

/**
 * Parses a message the panel sent.
 *
 * @param text message text, e.g. "btn~p1~0~tap"
 */
export function parseEvent(text: string): PanelEvent {
	const fields = text.split('~');
	if (fields[0] === 'hello' && fields.length >= 4) {
		return { type: 'hello', tftVersion: fields[1], protoVersion: fields[2], model: fields[3] };
	}
	if (fields[0] === 'btn' && fields.length >= 4) {
		const slot = Number(fields[2]);
		if (Number.isInteger(slot) && slot >= 0) {
			return { type: 'btn', page: fields[1], slot, action: fields[3] };
		}
	}
	if (fields[0] === 'xy' && fields.length >= 4) {
		const x = Number(fields[2]);
		const y = Number(fields[3]);
		if (Number.isInteger(x) && Number.isInteger(y)) {
			const endX = Number(fields[4]);
			const endY = Number(fields[5]);
			return fields.length >= 6 && Number.isInteger(endX) && Number.isInteger(endY)
				? { type: 'xy', page: fields[1], x, y, endX, endY }
				: { type: 'xy', page: fields[1], x, y };
		}
	}
	if (fields[0] === 'wake') {
		return { type: 'wake' };
	}
	if (fields[0] === 'dn') {
		const x = Number(fields[2]);
		const y = Number(fields[3]);
		return fields.length >= 4 && Number.isInteger(x) && Number.isInteger(y)
			? { type: 'press', page: fields[1], x, y }
			: { type: 'press' };
	}
	if (fields[0] === 'bad') {
		return { type: 'bad', command: fields[1] ?? '' };
	}
	if (fields[0] === 'nav' && fields.length >= 2) {
		return { type: 'nav', direction: fields[1] };
	}
	return { type: 'unknown', text };
}

/**
 * Extracts the panel message from a tele/<panel>/RESULT payload.
 *
 * @param payload JSON text, e.g. {"NspRecv":"btn~p1~0~tap"}
 * @returns the message text, or undefined for other payloads (NspRaw, NspDrv, invalid JSON)
 */
export function parseResult(payload: string): string | undefined {
	try {
		const data: unknown = JSON.parse(payload);
		if (data && typeof data === 'object' && 'NspRecv' in data && typeof data.NspRecv === 'string') {
			return data.NspRecv;
		}
	} catch {
		// not JSON, ignore
	}
	return undefined;
}

/** longest payload of one MQTT message to the panel, Tasmota has a limit */
const MAX_PAYLOAD = 900;

/**
 * Splits messages into payloads that are small enough for one MQTT message each.
 *
 * @param messages messages in the order they should be sent
 * @returns as many messages as fit, and the rest
 */
export function nextBatch(messages: string[]): { batch: string[]; rest: string[] } {
	let count = 1;
	while (count < messages.length && sendPayload(messages.slice(0, count + 1)).length <= MAX_PAYLOAD) {
		count++;
	}
	return { batch: messages.slice(0, count), rest: messages.slice(count) };
}

/** typographic characters outside Latin-1: the driver would show "?" for them */
const PLAIN: Record<string, string> = {
	'„': '"',
	'“': '"',
	'”': '"',
	'‚': "'",
	'‘': "'",
	'’': "'",
	'–': '-',
	'—': '-',
	'…': '...',
};

/**
 * Replaces typographic characters the panel fonts (ISO-8859-1) do not have.
 *
 * @param text text for the panel
 */
export function plainText(text: string): string {
	return text.replace(/[„“”‚‘’–—…]/g, char => PLAIN[char]);
}

/**
 * Packs messages for cmnd/<panel>/NspSend.
 *
 * @param messages messages in the order they should be sent
 */
export function sendPayload(messages: string[]): string {
	return JSON.stringify({ m: messages.map(plainText) });
}

/** a swipe moves the finger at least this far sideways, and clearly more sideways than up or down */
const SWIPE_MIN = 60;

/**
 * Was the touch a swipe to the side?
 *
 * @param touch where the finger went down and where it was lifted
 * @param touch.x x where the finger went down
 * @param touch.y y where the finger went down
 * @param touch.endX x where it was lifted (HMI 0.6.0)
 * @param touch.endY y where it was lifted
 * @returns 1 for the next page (finger moved left), -1 for the one before, 0 for no swipe
 */
export function swipeOf(touch: { x: number; y: number; endX?: number; endY?: number }): -1 | 0 | 1 {
	if (touch.endX === undefined || touch.endY === undefined) {
		return 0;
	}
	const dx = touch.endX - touch.x;
	const dy = touch.endY - touch.y;
	if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < 2 * Math.abs(dy)) {
		return 0;
	}
	return dx < 0 ? 1 : -1;
}

/** the back arrow reacts left of this x (design), wider than drawn: fingers land right of the arrow */
export const BACK_TAP_WIDTH = 120;
