/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// The room page: 3 x 2 tiles (light, shutter, heating, music, screen, window), drawn by the adapter.
// More tiles go to further pages, turned with the chip at the top right or by swiping.
import { screenText } from './screenpage';
import {
	MAX_ROOM_TILES,
	TILES_PER_PAGE,
	type Rect,
	type RoomConfig,
	type RoomOpens,
	type RoomTileConfig,
	type TileType,
} from './floorplan';
import { ALIGN, fit, FONT, fontFor, headerTitle, textWidth, wrapWidth, type Font, type Theme } from './draw';
import { BACK_TAP_WIDTH, clean, hexToRgb565 } from './protocol';
import { symbolGlyph } from './symbols';
import { decimal, t } from './i18n';

/** symbols on the tiles: next to the big value, the title needs the whole width */
const SYMBOL_SIZE = 32;
const SYMBOL_RIGHT = 8;
const SYMBOL_TOP = 40;
/** texts of a tile start this far from its left edge */
const TEXT_LEFT = 12;
/** room of the big value, alone and with a symbol beside it */
const VALUE_WIDTH = 118;
const VALUE_WIDTH_WITH_SYMBOL = 90;
/** title and small text: what the panel writes itself, and the room when the adapter writes them */
const TEXT_WIDTH = 126;
const SUB_WIDTH = 118;
const LABEL_TOP = 8;
const SUB_TOP = 84;
const TEXT_HEIGHT = 24;
/** the panel writes title and small text in the first font; longer ones get a smaller one */
const TEXT_FONTS = [FONT.body, FONT.text, FONT.small] as const;

export type StateValue = string | number | boolean | null;
type Value = StateValue | undefined;

/** area geometry on the screen in pixels (absolute, not relative to the floor plan) */
export const TILE_X0 = 20;
export const TILE_Y0 = 64;
export const TILE_W = 142;
export const TILE_H = 116;
export const TILE_GAP = 7;
/** the panel draws the second row at y 188 */
const ROW_STEP = 124;
const COLUMNS = 3;
/** top of the two buttons inside a tile (up/down, minus/plus; the HMI draws them 57 x 28 at x 11 and 74) */
const BUTTON_Y = 80;
/** a button hits from this far above it, so the area is at least 44 pixels high */
const BUTTON_REACH = 16;
/** chips at the top right with more than one page: temperature and humidity, then the page */
const CLIMATE_CHIP: Rect = [266, 16, 120, 30];
const PAGE_CHIP: Rect = [392, 16, 68, 30];
const CHIP_RADIUS = 9;
/** corners of a tile, like the panel draws them */
const TILE_RADIUS = 15;
const CHIP_GAP = 6;
/** touch area of the back arrow */
const BACK: Rect = [0, 0, BACK_TAP_WIDTH, 60];

export const TILE_LABELS: Record<TileType, string> = {
	get light(): string {
		return t('LICHT');
	},
	get socket(): string {
		return t('STECKDOSE');
	},
	get shutter(): string {
		return t('ROLLO');
	},
	get heating(): string {
		return t('HEIZUNG');
	},
	get music(): string {
		return t('MUSIK');
	},
	get screen(): string {
		return t('LEINWAND');
	},
	get window(): string {
		return t('FENSTER');
	},
	get value(): string {
		return t('WERT');
	},
	get switch(): string {
		return t('SCHALTER');
	},
	get button(): string {
		return t('TASTER');
	},
	get fan(): string {
		return t('VENTILATOR');
	},
	get select(): string {
		return t('AUSWAHL');
	},
	get timer(): string {
		return t('TIMER');
	},
	get lock(): string {
		return t('SCHLOSS');
	},
	get page(): string {
		return t('SEITE');
	},
};

/** heating setpoint limits and step in degrees */
const HEAT_MIN = 5;
const HEAT_MAX = 30;
const HEAT_STEP = 0.5;

export const DEFAULT_FAN_STEPS = 3;
export const TIMER_DEFAULT_MINUTES = 10;

/**
 * Text of a timer that does not run.
 *
 * @param minutes minutes of the tile
 */
export function timerIdleText(minutes: number | undefined): string {
	return `${minutes ?? TIMER_DEFAULT_MINUTES} MIN`;
}

/** colors of the big value, resolved to theme colors on the panel */
export type ValueRole = 'text' | 'accent' | 'ok' | 'warn';
/** 0 = no buttons, 1 = up / down, 2 = minus / plus */
export type ButtonKind = 0 | 1 | 2;

export interface PageTile {
	type: TileType;
	/** place 0..23: 0..5 on the first page, 6..11 on the second */
	slot: number;
	label: string;
	big: string;
	sub: string;
	/** drawn in the accent color (light on) */
	active: boolean;
	role: ValueRole;
	buttons: ButtonKind;
	/** symbol at the top right */
	icon?: string;
	/** page tile: what it shows of the page it opens */
	page?: PageTileInfo;
}

/** what a page tile shows of its page */
export interface PageTileInfo {
	name: string;
	symbol: string;
	status: string;
	/** the page wants attention: filled in the accent color, an alarm is red */
	attention: 'none' | 'accent' | 'alarm';
	/** a car: the tile shows its charge as number and bar */
	charge?: {
		/** percent, undefined without data */
		level?: number;
		low: boolean;
		/** the status is a warning, e.g. an open door */
		alert: boolean;
		/** the car is not locked */
		unlocked: boolean;
	};
	/** arrow, or a lock if the page asks for the PIN; nothing if the page is gone */
	mark?: 'chevron-right' | 'lock';
}
export type PageInfoOf = (pageId: string | undefined) => PageTileInfo;

export interface RoomPage {
	title: string;
	/** text in the chip on the right: temperature and humidity */
	chip: string;
	tiles: PageTile[];
	/** page that is shown and how many there are, only with more than one */
	turn?: { index: number; count: number };
}

export type TilePart = 'body' | 'first' | 'second';
export type RoomTap = { kind: 'back' } | { kind: 'tile'; slot: number; part: TilePart };
export interface Write {
	id: string;
	value: StateValue;
}

/** what belongs to the type of a tile; place, title and symbols stay when the type changes */
const TYPE_SETTINGS = [
	'id',
	'ids',
	'powerId',
	'unit',
	'sub',
	'decimals',
	'pageId',
	'invert',
	'dimId',
	'dimMax',
	'ctId',
	'ctMin',
	'ctMax',
	'colorId',
	'colorMode',
	'setId',
	'stopId',
	'tiltId',
	'speedId',
	'speeds',
	'speedPercent',
	'options',
	'minutes',
	'openId',
	'writeValue',
	'pin',
] as const satisfies readonly (keyof RoomTileConfig)[];

/**
 * Is anything set that a change of the type would take away?
 *
 * @param tile tile settings
 */
export function tileHasSettings(tile: RoomTileConfig): boolean {
	return TYPE_SETTINGS.some(key => {
		const value = tile[key];
		return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== '';
	});
}

/** kinds of tiles with several datapoints */
export const MULTI_TILES: readonly TileType[] = ['light', 'socket', 'window'];

/**
 * A new tile starts with an empty list: without a list, light and windows take the datapoints of the room.
 *
 * @param type kind of the tile
 */
export function emptyIds(type: TileType): Partial<RoomTileConfig> {
	return MULTI_TILES.includes(type) ? { ids: [] } : {};
}

/**
 * Changes for a tile that gets another type.
 *
 * @param type the new type
 */
export function withoutTypeSettings(type: TileType): Partial<RoomTileConfig> {
	return { type, ...Object.fromEntries(TYPE_SETTINGS.map(key => [key, undefined])), ...emptyIds(type) };
}

/**
 * Gives every tile a place 0..23: own place first, tiles without (or with a taken) place take the next free one.
 *
 * @param tiles tiles as configured
 */
export function normalizeTiles(tiles: RoomTileConfig[]): (RoomTileConfig & { slot: number })[] {
	const taken = new Set<number>();
	const places = tiles.map(tile => {
		if (tile.slot !== undefined && !taken.has(tile.slot)) {
			taken.add(tile.slot);
			return tile.slot;
		}
		return -1;
	});
	return tiles.slice(0, MAX_ROOM_TILES).map((tile, i) => {
		let slot = places[i];
		if (slot < 0) {
			slot = 0;
			while (taken.has(slot)) {
				slot++;
			}
			taken.add(slot);
		}
		return { ...tile, slot };
	});
}

/**
 * Datapoints used by a list of tiles.
 *
 * @param tiles tile settings
 */
export function tileIds(tiles: RoomTileConfig[]): string[] {
	return tiles.flatMap(tile => [
		...(tile.id ? [tile.id] : []),
		...(tile.powerId ? [tile.powerId] : []),
		...(tile.ids ?? []),
		...[tile.dimId, tile.ctId, tile.colorId, tile.tiltId, tile.speedId].filter((id): id is string => !!id),
	]);
}

/**
 * Tiles of a room: the configured ones, otherwise light and windows of the floor plan datapoints.
 *
 * @param room room settings
 */
export function tilesOf(room: RoomConfig): (RoomTileConfig & { slot: number })[] {
	let tiles: RoomTileConfig[] = [];
	if (room.tiles && room.tiles.length > 0) {
		tiles = room.tiles.slice(0, MAX_ROOM_TILES).map(tile => {
			if (tile.type === 'light' && !tile.ids && room.stateId) {
				return { ...tile, ids: [room.stateId] };
			}
			if (tile.type === 'window' && !tile.ids && room.windowIds) {
				return { ...tile, ids: room.windowIds };
			}
			return tile;
		});
	} else {
		if (room.stateId) {
			tiles.push({ type: 'light', ids: [room.stateId] });
		}
		if (room.windowIds?.length) {
			tiles.push({ type: 'window', ids: room.windowIds });
		}
	}
	return normalizeTiles(tiles);
}

/**
 * What a tap on the room in the floor plan does.
 *
 * @param room room settings
 */
export function opensOf(room: RoomConfig): RoomOpens {
	return room.opens ?? (tilesOf(room).length > 0 ? 'room' : 'light');
}

/**
 * Does a tap on the room do anything? It switches the light or opens the room page.
 *
 * @param room room settings
 */
export function roomHasFunction(room: RoomConfig): boolean {
	return !!room.stateId || tilesOf(room).length > 0;
}

/**
 * All datapoints the room page needs.
 *
 * @param room room settings
 */
export function roomPageIds(room: RoomConfig): string[] {
	return [...(room.tempId ? [room.tempId] : []), ...(room.humId ? [room.humId] : []), ...tileIds(tilesOf(room))];
}

function toNumber(value: Value): number | undefined {
	const number = typeof value === 'string' ? Number(value) : value;
	return typeof number === 'number' && Number.isFinite(number) ? number : undefined;
}

/**
 * Formats a temperature with a decimal comma, without a trailing ",0".
 *
 * @param value temperature in degrees
 */
function degrees(value: number): string {
	return `${decimal((Math.round(value * 10) / 10).toString())}°`;
}

/**
 * Formats a power value: watts below 1000, otherwise kilowatts.
 *
 * @param watts power in watts
 */
function power(watts: number): string {
	return watts >= 1000 ? `${decimal((Math.round(watts / 100) / 10).toString())} kW` : `${Math.round(watts)} W`;
}

/**
 * Formats the value of a value tile.
 *
 * @param value current value of the datapoint
 * @param unit unit after the number
 * @param decimals decimals, automatic if undefined
 */
export function formatValue(value: Value, unit: string | undefined, decimals: number | undefined): string {
	if (typeof value === 'boolean') {
		return value ? t('AN') : t('AUS');
	}
	const number = toNumber(value);
	if (number === undefined) {
		return typeof value === 'string' && value !== '' ? value.slice(0, 12) : '--';
	}
	if (unit === 'W' && decimals === undefined) {
		return power(number);
	}
	const places = decimals ?? (Math.abs(number) >= 100 ? 0 : 1);
	const text = decimal((Math.round(number * 10 ** places) / 10 ** places).toFixed(places));
	const clean = decimals === undefined ? text.replace(/,0+$/, '') : text;
	if (!unit) {
		return clean;
	}
	return unit === '%' || unit === '°' ? `${clean}${unit}` : `${clean} ${unit}`;
}

/**
 * Step of a fan from its speed datapoint.
 *
 * @param tile the fan
 * @param speed value of the datapoint
 */
export function fanStep(tile: RoomTileConfig, speed: number): number {
	const steps = tile.speeds ?? DEFAULT_FAN_STEPS;
	return tile.speedPercent ? Math.round((speed / 100) * steps) : Math.round(speed);
}

function plural(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

/**
 * Text and colors of one tile.
 *
 * @param tile tile settings
 * @param get current value of a datapoint
 */
export function buildTile(
	tile: RoomTileConfig,
	get: (id: string) => Value,
	timerText?: (tile: RoomTileConfig) => string,
	pageInfo?: PageInfoOf,
): PageTile {
	const base = {
		type: tile.type,
		slot: tile.slot ?? 0,
		label: (tile.name?.trim() || TILE_LABELS[tile.type]).toUpperCase(),
		sub: '',
		active: false,
		role: 'text' as ValueRole,
	};
	const ids = tile.ids ?? [];
	switch (tile.type) {
		case 'light': {
			const on = ids.filter(id => get(id) === true).length;
			return {
				...base,
				big: on > 0 ? t('%s AN', on) : t('AUS'),
				sub: ids.length === 0 ? t('kein Datenpunkt') : plural(ids.length, t('Lampe'), t('Lampen')),
				active: on > 0,
				buttons: 0,
			};
		}
		case 'socket': {
			const on = ids.filter(id => get(id) === true).length;
			const watts = tile.powerId ? toNumber(get(tile.powerId)) : undefined;
			return {
				...base,
				big: on > 0 ? t('AN') : t('AUS'),
				sub:
					watts !== undefined
						? power(watts)
						: ids.length === 0
							? t('kein Datenpunkt')
							: plural(ids.length, t('Steckdose'), t('Steckdosen')),
				active: on > 0,
				buttons: 0,
			};
		}
		case 'shutter': {
			const level = tile.id ? toNumber(get(tile.id)) : undefined;
			return { ...base, big: level === undefined ? '--' : `${Math.round(level)}%`, buttons: 1 };
		}
		case 'heating': {
			const target = tile.id ? toNumber(get(tile.id)) : undefined;
			return {
				...base,
				big: target === undefined ? '--' : degrees(target),
				role: 'accent',
				buttons: 2,
			};
		}
		case 'music': {
			const playing = tile.id ? get(tile.id) === true : false;
			return {
				...base,
				big: playing ? t('SPIELT') : t('AUS'),
				sub: tile.pageId ? t('Tippen: Steuerung') : playing ? t('Tippen: Pause') : t('Tippen: Play'),
				buttons: 0,
			};
		}
		case 'value': {
			const value = tile.id ? get(tile.id) : undefined;
			return {
				...base,
				big: tile.id ? formatValue(value, tile.unit, tile.decimals) : '--',
				sub: tile.id ? (tile.sub ?? '') : t('kein Datenpunkt'),
				buttons: 0,
			};
		}
		case 'switch': {
			const on = tile.id ? get(tile.id) === true : false;
			return {
				...base,
				big: tile.id ? (on ? t('AN') : t('AUS')) : '--',
				sub: tile.id ? (tile.sub ?? t('Tippen: Schalten')) : t('kein Datenpunkt'),
				active: on,
				buttons: 0,
			};
		}
		case 'button': {
			const pressed = !!timerText?.(tile);
			return {
				...base,
				big: !tile.id ? '--' : pressed ? 'OK' : t('TIPPEN'),
				sub: tile.id ? (tile.sub ?? '') : t('kein Datenpunkt'),
				active: pressed,
				buttons: 0,
			};
		}
		case 'fan': {
			const on = tile.id ? get(tile.id) === true : false;
			const speed = tile.speedId ? toNumber(get(tile.speedId)) : undefined;
			return {
				...base,
				big: tile.id ? (on ? t('AN') : t('AUS')) : '--',
				sub: speed !== undefined && on ? t('Stufe %s', fanStep(tile, speed)) : t('Lang: Stufen'),
				active: on,
				buttons: 0,
			};
		}
		case 'select': {
			const value = tile.id ? get(tile.id) : undefined;
			const option = tile.options?.find(entry => entry.value === String(value));
			return {
				...base,
				big: option?.label ?? (value === undefined || value === null ? '--' : String(value).slice(0, 12)),
				sub: t('Tippen: Auswahl'),
				buttons: 0,
			};
		}
		case 'timer': {
			const text = timerText?.(tile) ?? '';
			return { ...base, big: text || '--', sub: t('Tippen: Einstellen'), active: text.includes(':'), buttons: 0 };
		}
		case 'lock': {
			const locked = tile.id ? get(tile.id) === true : false;
			return {
				...base,
				big: !tile.id ? '--' : locked ? t('ZU') : t('OFFEN'),
				sub: t('Tippen: Steuerung'),
				role: !tile.id ? 'text' : locked ? 'ok' : 'warn',
				buttons: 0,
			};
		}
		case 'page': {
			const page = pageInfo?.(tile.pageId);
			return {
				...base,
				label: (tile.name?.trim() || page?.name || TILE_LABELS.page).toUpperCase(),
				big: '',
				active: page?.attention === 'accent',
				buttons: 0,
				page: page && { ...page, symbol: tile.icon ?? page.symbol },
			};
		}
		case 'screen': {
			return {
				...base,
				big: tile.id ? screenText(get(tile.id) ?? null, tile.invert) : t('OBEN'),
				sub: tile.pageId ? t('Tippen: Steuerung') : t('Tippen: Wechseln'),
				buttons: 0,
			};
		}
		default: {
			const open = ids.filter(id => get(id) === true).length;
			return {
				...base,
				big: open === 0 ? t('ALLE ZU') : t('%s OFFEN', open),
				sub: ids.length === 0 ? t('kein Datenpunkt') : plural(ids.length, t('Kontakt'), t('Kontakte')),
				role: open === 0 ? 'ok' : 'warn',
				buttons: 0,
			};
		}
	}
}

/**
 * Everything a tile page shows.
 *
 * @param title page title
 * @param chip text in the chip on the right
 * @param tiles tiles with their places
 * @param get current value of a datapoint
 */
export function buildTilesPage(
	title: string,
	chip: string,
	tiles: RoomTileConfig[],
	get: (id: string) => Value,
	timerText?: (tile: RoomTileConfig & { slot: number }) => string,
	pageInfo?: PageInfoOf,
): RoomPage {
	return {
		title: title.toUpperCase(),
		chip,
		tiles: normalizeTiles(tiles).map(tile => ({
			...buildTile(tile, get, timerText as (tile: RoomTileConfig) => string, pageInfo),
			icon: symbolOf(tile, get),
		})),
	};
}

/**
 * Symbol of a tile right now.
 *
 * @param tile tile settings
 * @param get current value of a datapoint
 */
function symbolOf(tile: RoomTileConfig, get: (id: string) => Value): string | undefined {
	const ids = tile.ids ?? (tile.id ? [tile.id] : []);
	const on = ids.some(id => get(id) === true);
	return (on ? tile.iconOn : undefined) ?? tile.icon;
}

/**
 * Everything the room page shows.
 *
 * @param room room settings
 * @param get current value of a datapoint
 */
export function buildRoomPage(
	room: RoomConfig,
	get: (id: string) => Value,
	timerText?: (tile: RoomTileConfig & { slot: number }) => string,
	pageInfo?: PageInfoOf,
): RoomPage {
	const temp = room.tempId ? toNumber(get(room.tempId)) : undefined;
	const hum = room.humId ? toNumber(get(room.humId)) : undefined;
	const chip = [temp === undefined ? '' : degrees(temp), hum === undefined ? '' : `${Math.round(hum)} %`]
		.filter(part => part !== '')
		.join('  ');
	return buildTilesPage(room.name, chip, tilesOf(room), get, timerText, pageInfo);
}

/**
 * The part of a tile page that is on the screen. Pages without tiles are left out.
 *
 * @param page everything of the room
 * @param index page to show, a too big one shows the last page
 */
export function turnTo(page: RoomPage, index: number): RoomPage {
	const used = [...new Set(page.tiles.map(tile => pageOfSlot(tile.slot)))].sort((a, b) => a - b);
	if (used.length < 2) {
		return page;
	}
	const shown = Math.min(Math.max(0, index), used.length - 1);
	return {
		...page,
		tiles: page.tiles.filter(tile => pageOfSlot(tile.slot) === used[shown]),
		turn: { index: shown, count: used.length },
	};
}

/**
 * Page a place is on.
 *
 * @param slot place 0..23
 */
export function pageOfSlot(slot: number): number {
	return Math.floor(slot / TILES_PER_PAGE);
}

/**
 * Was the chip touched that turns the page?
 *
 * @param page what is shown
 * @param x screen x
 * @param y screen y
 */
export function isTurnTap(page: RoomPage, x: number, y: number): boolean {
	return !!page.turn && x >= PAGE_CHIP[0] - CHIP_GAP && y < BACK[3];
}

/**
 * Position of a tile on the screen.
 *
 * @param slot place 0..23
 */
export function tileRect(slot: number): Rect {
	const col = slot % COLUMNS;
	const row = Math.floor((slot % TILES_PER_PAGE) / COLUMNS);
	return [TILE_X0 + col * (TILE_W + TILE_GAP), TILE_Y0 + row * ROW_STEP, TILE_W, TILE_H];
}

function inside(rect: Rect, x: number, y: number): boolean {
	return x >= rect[0] && x < rect[0] + rect[2] && y >= rect[1] && y < rect[1] + rect[3];
}

/**
 * What was touched on the room page.
 *
 * @param tiles the tiles shown
 * @param x screen x
 * @param y screen y
 */
export function roomTapAt(tiles: PageTile[], x: number, y: number): RoomTap | undefined {
	if (inside(BACK, x, y)) {
		return { kind: 'back' };
	}
	for (const tile of tiles) {
		const slot = tile.slot;
		const [tx, ty] = tileRect(slot);
		if (!inside(tileRect(slot), x, y)) {
			continue;
		}
		if (tile.buttons > 0) {
			// the buttons are 57 x 28 pixels: each hits in its half of the tile, from just above it to the bottom
			const top = ty + BUTTON_Y - BUTTON_REACH;
			if (y < top) {
				return undefined;
			}
			return { kind: 'tile', slot, part: x < tx + TILE_W / 2 ? 'first' : 'second' };
		}
		return { kind: 'tile', slot, part: 'body' };
	}
	return undefined;
}

/**
 * Datapoint changes caused by a tap on a tile.
 *
 * @param tile tile settings
 * @param part what of the tile was touched
 * @param get current value of a datapoint
 */
export const BACK_AREA = BACK;

/**
 * Datapoint changes caused by a tap on a tile.
 *
 * @param tile tile settings
 * @param part what of the tile was touched
 * @param get current value of a datapoint
 */
export function tileWrites(tile: RoomTileConfig, part: TilePart, get: (id: string) => Value): Write[] {
	switch (tile.type) {
		case 'light':
		case 'socket': {
			const ids = tile.ids ?? [];
			const anyOn = ids.some(id => get(id) === true);
			return part === 'body' ? ids.map(id => ({ id, value: !anyOn })) : [];
		}
		case 'shutter':
			return tile.id && part !== 'body' ? [{ id: tile.setId || tile.id, value: part === 'first' ? 100 : 0 }] : [];
		case 'heating': {
			const target = tile.id ? toNumber(get(tile.id)) : undefined;
			if (!tile.id || target === undefined || part === 'body') {
				return [];
			}
			const next = target + (part === 'first' ? -HEAT_STEP : HEAT_STEP);
			return [{ id: tile.id, value: Math.min(HEAT_MAX, Math.max(HEAT_MIN, next)) }];
		}
		case 'music':
		case 'screen':
		case 'switch':
		case 'fan':
			return tile.id && part === 'body' ? [{ id: tile.id, value: get(tile.id) !== true }] : [];
		case 'button':
			return tile.id && part === 'body'
				? [{ id: tile.id, value: buttonValue(tile.writeValue, get(tile.id)) }]
				: [];
		default:
			return [];
	}
}

/**
 * What a button writes: true, or the value from the settings in the type of the datapoint.
 *
 * @param text value from the settings
 * @param now current value of the datapoint
 */
export function buttonValue(text: string | undefined, now: Value): StateValue {
	if (!text || text === 'true') {
		return true;
	}
	if (text === 'false') {
		return false;
	}
	const number = Number(text.replace(',', '.'));
	return typeof now === 'number' && Number.isFinite(number) ? number : text;
}

/**
 * What a button writes a moment after the tap: false after true, like a finger that lets go. Other values stay.
 * Scenes stay too, for them false means "switch the scene off".
 *
 * @param tile tile settings
 */
export function buttonRelease(tile: RoomTileConfig): Write[] {
	return tile.type === 'button' &&
		tile.id &&
		!/^scene\.\d+\./.test(tile.id) &&
		buttonValue(tile.writeValue, null) === true
		? [{ id: tile.id, value: false }]
		: [];
}

/**
 * Header with back arrow, title and chip; clears the whole screen.
 *
 * @param page what the page shows
 */
export function roomHeaderMessage(page: RoomPage): string {
	if (page.turn) {
		// two chips instead of one: they are drawn with the content, the title gets what is left
		const end = (page.chip ? CLIMATE_CHIP : PAGE_CHIP)[0] - CHIP_GAP;
		return `rm~hdr~${clean(headerTitle(page.title, end))}~`;
	}
	return `rm~hdr~${clean(headerTitle(page.title))}~${clean(page.chip)}`;
}

/**
 * Chips at the top right of a room with several pages.
 *
 * @param page what the page shows
 * @param theme colors of the panel
 */
function turnMessages(page: RoomPage, theme: Theme): string[] {
	if (!page.turn) {
		return [];
	}
	const box = ([x, y, w, h]: Rect, color: number): string => `dr~b~${x}~${y}~${w}~${h}~${color}~${CHIP_RADIUS}`;
	const text = (x: number, w: number, color: number, bg: number, font: number, value: string): string =>
		`dr~t~${x}~${PAGE_CHIP[1] + 1}~${w}~${PAGE_CHIP[3] - 2}~${color}~${bg}~${font}~${ALIGN.center}~${clean(value)}`;
	const climate = page.chip.replace(/\s+/g, ' ');
	const arrow = symbolGlyph('chevron-right');
	const [left, , width] = CLIMATE_CHIP;
	return [
		...(climate
			? [
					box(CLIMATE_CHIP, theme.tile),
					text(
						left + CHIP_RADIUS / 3,
						width - (2 * CHIP_RADIUS) / 3,
						theme.text,
						theme.tile,
						fontFor(climate, width - (2 * CHIP_RADIUS) / 3, [FONT.text, FONT.small]),
						climate,
					),
				]
			: []),
		box(PAGE_CHIP, theme.tileAlt),
		text(PAGE_CHIP[0] + 5, 34, theme.text, theme.tileAlt, FONT.text, `${page.turn.index + 1}/${page.turn.count}`),
		...(arrow ? [text(PAGE_CHIP[0] + 39, 24, theme.accent, theme.tileAlt, FONT.mdi, arrow)] : []),
	];
}

/**
 * Short values get the big font, longer ones the smaller one.
 *
 * @param tile what the tile shows
 */
export function isBigValue(tile: PageTile): boolean {
	return textWidth(tile.big, FONT.num48) <= (tile.icon ? VALUE_WIDTH_WITH_SYMBOL : VALUE_WIDTH);
}

/**
 * Place of the symbol of a tile; a value that needs the room goes first.
 *
 * @param tile what the tile shows
 * @returns left and top on the screen, nothing if it stays without symbol
 */
export function symbolPlace(tile: PageTile): { x: number; y: number; size: number } | undefined {
	if (tile.page || !tile.icon || (!isBigValue(tile) && textWidth(tile.big, FONT.num32) > VALUE_WIDTH_WITH_SYMBOL)) {
		return undefined;
	}
	const [x, y, w] = tileRect(tile.slot);
	return { x: x + w - SYMBOL_SIZE - SYMBOL_RIGHT, y: y + SYMBOL_TOP, size: SYMBOL_SIZE };
}

/** a text of a tile: its place on the screen, and whether the panel writes it itself */
export interface TileText {
	x: number;
	y: number;
	w: number;
	h: number;
	font: Font;
	text: string;
	native: boolean;
}

function tileText(tile: PageTile, text: string, top: number, nativeWidth: number): TileText {
	const [x, y] = tileRect(tile.slot);
	const native = textWidth(text, FONT.body) <= nativeWidth;
	const font = native ? FONT.body : fontFor(text, TEXT_WIDTH, TEXT_FONTS);
	const w = native ? nativeWidth : TEXT_WIDTH;
	return { x: x + TEXT_LEFT, y: y + top, w, h: TEXT_HEIGHT, font, text: fit(text, w, font), native };
}

/**
 * Title, value and small text of a tile the way they fit, for the panel and the preview in the admin.
 *
 * @param tile what the tile shows
 */
export function tileTexts(tile: PageTile): { label: TileText; value: TileText; sub?: TileText } {
	const [x, y] = tileRect(tile.slot);
	const big = isBigValue(tile);
	const font = big ? FONT.num48 : FONT.num32;
	return {
		label: tileText(tile, tile.label, LABEL_TOP, TEXT_WIDTH),
		value: {
			x: x + TEXT_LEFT,
			y: y + (big ? 32 : 42),
			w: VALUE_WIDTH,
			// both fonts start at the top, the smaller one is 24 pixels high
			h: big ? 48 : 24,
			font,
			text: fit(tile.big, VALUE_WIDTH, font),
			native: true,
		},
		// the buttons are in its place
		sub: tile.buttons === 0 && tile.sub ? tileText(tile, tile.sub, SUB_TOP, SUB_WIDTH) : undefined,
	};
}

/** a text or symbol of a page tile; its color: text, softer text or the mark at the top right */
export interface PageTileText extends Omit<TileText, 'native'> {
	align: number;
	ink: 'text' | 'soft' | 'mark' | 'alert';
}

const STATUS_FONTS = [FONT.text, FONT.small] as const;
const STATUS_TOP = 65;
const STATUS_STEP = 22;

/**
 * Status of a page tile: one line, else two lines of about the same length, else the smaller font, else shortened.
 *
 * @param text the status
 */
function statusLines(text: string): { font: Font; lines: string[] } {
	const width = (line: string, font: Font): number => textWidth(line, font);
	const words = text.split(/\s+/);
	for (const font of STATUS_FONTS) {
		if (width(text, font) <= TEXT_WIDTH) {
			return { font, lines: [text] };
		}
		const splits = words
			.slice(1)
			.map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
			.map(lines => ({ lines, width: Math.max(...lines.map(line => width(line, font))) }))
			.sort((a, b) => a.width - b.width);
		if (splits[0]?.width <= TEXT_WIDTH) {
			return { font, lines: splits[0].lines };
		}
	}
	// the first line takes the words that fit, the second one is shortened
	const [first] = wrapWidth(text, TEXT_WIDTH, FONT.small, 1);
	const rest = text.slice(first.length).trim();
	return {
		font: FONT.small,
		lines: [first, rest].filter(line => line !== '').map(line => fit(line, TEXT_WIDTH, FONT.small)),
	};
}

/** room of the name on the tile of a car, beside its lock */
const CHARGE_NAME_WIDTH = 92;
/** red of a low charge and of an open door */
export const CHARGE_RED = hexToRgb565('#E53528');
const CHARGE_BAR = { x: 12, y: 77, w: 118, h: 8 } as const;

/**
 * The bar on the tile of a car, for the panel and the preview in the admin.
 *
 * @param tile what the tile shows
 * @param page what it shows of its page
 * @returns place and length of the filled part, 0 without data
 */
export function chargeBar(
	tile: PageTile,
	page: PageTileInfo,
): { x: number; y: number; w: number; h: number; filled: number; low: boolean } | undefined {
	if (!page.charge) {
		return undefined;
	}
	const [x, y] = tileRect(tile.slot);
	const { w, h } = CHARGE_BAR;
	const { level, low } = page.charge;
	const filled = level === undefined ? 0 : Math.max(h, Math.round((w * level) / 100));
	return { x: x + CHARGE_BAR.x, y: y + CHARGE_BAR.y, w, h, filled, low };
}

/**
 * Everything on a page tile, for the panel and the preview in the admin.
 *
 * @param tile what the tile shows
 * @param page what it shows of its page
 */
export function pageTileTexts(tile: PageTile, page: PageTileInfo): PageTileText[] {
	const [x, y] = tileRect(tile.slot);
	const symbol = (left: number, name: string | undefined, ink: PageTileText['ink']): PageTileText[] => {
		const glyph = name ? symbolGlyph(name) : undefined;
		return glyph
			? [
					{
						x: x + left,
						y: y + 8,
						w: SYMBOL_SIZE,
						h: SYMBOL_SIZE,
						font: FONT.mdi,
						text: glyph,
						align: ALIGN.center,
						ink,
					},
				]
			: [];
	};
	const text = (top: number, font: Font, value: string, ink: PageTileText['ink']): PageTileText => ({
		x: x + TEXT_LEFT,
		y: y + top,
		w: TEXT_WIDTH,
		h: TEXT_HEIGHT,
		font,
		text: value,
		align: ALIGN.left,
		ink,
	});
	if (page.charge) {
		const { level, alert, unlocked } = page.charge;
		// a closed lock means the same as on every other tile: the page asks for the PIN
		const pin = page.mark === 'lock';
		const room = unlocked || pin ? CHARGE_NAME_WIDTH : TEXT_WIDTH;
		const font = fontFor(tile.label, room, STATUS_FONTS);
		const status = fontFor(page.status, TEXT_WIDTH, STATUS_FONTS);
		return [
			{ ...text(9, font, fit(tile.label, room, font), 'soft'), w: room },
			...symbol(108, unlocked ? 'lock-open' : pin ? 'lock' : undefined, unlocked ? 'alert' : 'mark').map(
				entry => ({ ...entry, y: y + 5 }),
			),
			{ ...text(29, FONT.num48, level === undefined ? '--' : `${level}%`, 'text'), h: 48 },
			...(page.status ? [text(88, status, fit(page.status, TEXT_WIDTH, status), alert ? 'alert' : 'soft')] : []),
		];
	}
	const nameFont = fontFor(tile.label, TEXT_WIDTH, TEXT_FONTS);
	const status = statusLines(page.status);
	return [
		...symbol(10, page.symbol, 'text'),
		...symbol(106, page.mark, 'mark'),
		text(42, nameFont, fit(tile.label, TEXT_WIDTH, nameFont), 'text'),
		...status.lines.map((line, i) => text(STATUS_TOP + i * STATUS_STEP, status.font, line, 'soft')),
	];
}

function pageTileMessages(tile: PageTile, page: PageTileInfo, theme: Theme): string[] {
	const [x, y, w, h] = tileRect(tile.slot);
	const alarm = page.attention === 'alarm';
	const bg = alarm ? theme.alarm : tile.active ? theme.accent : theme.tile;
	const inks = alarm
		? { text: theme.text, soft: theme.text, mark: theme.text, alert: theme.text }
		: tile.active
			? { text: theme.onAccent, soft: theme.onAccent, mark: theme.onAccent, alert: theme.onAccent }
			: { text: theme.text, soft: theme.muted, mark: theme.accent, alert: CHARGE_RED };
	const bar = chargeBar(tile, page);
	return [
		`rm~t~${tile.slot % TILES_PER_PAGE}~${tile.active ? 1 : 0}~~~~text~0~S`,
		// the panel itself only knows gray and the accent color
		...(alarm ? [`dr~b~${x}~${y}~${w}~${h}~${bg}~${TILE_RADIUS}`] : []),
		...pageTileTexts(tile, page).map(
			entry =>
				`dr~t~${entry.x}~${entry.y}~${entry.w}~${entry.h}~${inks[entry.ink]}~${bg}~${entry.font}~${entry.align}~${clean(entry.text)}`,
		),
		...(bar ? [`dr~b~${bar.x}~${bar.y}~${bar.w}~${bar.h}~${theme.tileAlt}~4`] : []),
		...(bar?.filled ? [`dr~b~${bar.x}~${bar.y}~${bar.filled}~${bar.h}~${bar.low ? CHARGE_RED : theme.ok}~4`] : []),
	];
}

/**
 * One tile.
 *
 * @param slot place 0..23, the panel knows the six on the screen
 * @param tile what to show
 */
export function roomTileMessage(slot: number, tile: PageTile): string {
	const size = isBigValue(tile) ? 'L' : 'S';
	const { label, value, sub } = tileTexts(tile);
	const own = (text: TileText | undefined): string => (text?.native ? clean(text.text) : '');
	return `rm~t~${slot % TILES_PER_PAGE}~${tile.active ? 1 : 0}~${own(label)}~${own(value)}~${own(sub)}~${tile.role}~${tile.buttons}~${size}`;
}

/**
 * All tiles of the page.
 *
 * @param page what the page shows
 */
export function roomTileMessages(page: RoomPage): string[] {
	return page.tiles.map(tile => roomTileMessage(tile.slot, tile));
}

/**
 * Tiles with their symbols; a symbol lies on top of its tile and goes out again with it.
 *
 * @param page what the page shows
 * @param theme colors of the panel
 */
export function roomContentMessages(page: RoomPage, theme: Theme): string[] {
	const tiles = page.tiles.flatMap(tile => {
		if (tile.page) {
			return pageTileMessages(tile, tile.page, theme);
		}
		const place = symbolPlace(tile);
		const glyph = place && tile.icon ? symbolGlyph(tile.icon) : undefined;
		const color = tile.active ? theme.onAccent : theme.muted;
		const bg = tile.active ? theme.accent : theme.tile;
		const { label, sub } = tileTexts(tile);
		return [
			roomTileMessage(tile.slot, tile),
			// too long for the font of the panel: written on top in a smaller one
			...[label, sub]
				.filter((text): text is TileText => !!text && !text.native)
				.map(
					({ x, y, w, h, font, text }) =>
						`dr~t~${x}~${y}~${w}~${h}~${color}~${bg}~${font}~${ALIGN.left}~${clean(text)}`,
				),
			...(place && glyph
				? [`dr~t~${place.x}~${place.y}~${place.size}~${place.size}~${color}~${bg}~${FONT.mdi}~1~${glyph}`]
				: []),
		];
	});
	return [...turnMessages(page, theme), ...tiles];
}

/**
 * Which tile lies at a place, whatever part of it was touched.
 *
 * @param tiles the tiles shown
 * @param x screen x
 * @param y screen y
 */
export function tileAt(tiles: PageTile[], x: number, y: number): number | undefined {
	return tiles.find(tile => inside(tileRect(tile.slot), x, y))?.slot;
}
