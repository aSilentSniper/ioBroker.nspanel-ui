/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Text protocol between adapter and panel, see docs/protocol.md.

export interface TileView {
	label: string;
	value: string;
	active: boolean;
}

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
	| { type: 'xy'; page: string; x: number; y: number }
	| { type: 'nav'; direction: string }
	| { type: 'wake' }
	| { type: 'unknown'; text: string };

export const THEME_ORDER = ['bg', 'tile', 'tileAlt', 'text', 'muted', 'accent', 'ok', 'warn', 'info'] as const;
export type ThemeRole = (typeof THEME_ORDER)[number];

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
 * Builds the theme message.
 *
 * @param theme colors by role, defaults to the standard theme
 */
export function themeMessage(theme: Record<ThemeRole, string> = DEFAULT_THEME): string {
	return `theme~${THEME_ORDER.map(role => `${role}=${hexToRgb565(theme[role])}`).join('|')}`;
}

/**
 * Builds the time message (also the heartbeat).
 *
 * @param date point in time to show
 */
export function timeMessage(date: Date): string {
	const pad = (n: number): string => String(n).padStart(2, '0');
	const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
	const day = `${WEEKDAYS[date.getDay()]} ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`;
	const longDay = `${WEEKDAYS_LONG[date.getDay()]} ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`;
	return `time~${time}~${day}~${longDay}`;
}

/**
 * Builds the page header message.
 *
 * @param template page template, e.g. "grid6"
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
 * Builds the message for one tile.
 *
 * @param slot slot number, starting at 0
 * @param tile what to show
 */
export function tileMessage(slot: number, tile: TileView): string {
	const role = tile.active ? 'accent' : 'tile';
	return `tile~${slot}~toggle~${role}~0~${clean(tile.label)}~${clean(tile.value)}~`;
}

/**
 * Message that blanks an unused tile slot.
 *
 * @param slot slot number, starting at 0
 */
export function emptyTileMessage(slot: number): string {
	return `tile~${slot}~off~tile~0~~~`;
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
			return { type: 'xy', page: fields[1], x, y };
		}
	}
	if (fields[0] === 'wake') {
		return { type: 'wake' };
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

/**
 * Packs messages for cmnd/<panel>/NspSend.
 *
 * @param messages messages in the order they should be sent
 */
export function sendPayload(messages: string[]): string {
	return JSON.stringify({ m: messages });
}
