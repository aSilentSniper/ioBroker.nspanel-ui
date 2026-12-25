/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// The room page: 3 x 2 tiles (light, shutter, heating, music, screen, window), drawn by the adapter.
import { screenText } from './screenpage';
import {
	MAX_ROOM_TILES,
	type Rect,
	type RoomConfig,
	type RoomOpens,
	type RoomTileConfig,
	type TileType,
} from './floorplan';
import { FONT, type Theme } from './draw';
import { BACK_TAP_WIDTH, clean } from './protocol';
import { symbolGlyph } from './symbols';
import { decimal, t } from './i18n';

/** symbols on the tiles: next to the big value, the title needs the whole width */
const SYMBOL_SIZE = 32;
const SYMBOL_RIGHT = 8;
const SYMBOL_TOP = 40;
/** letters of the big value: up to here in the big font, with a symbol beside it one less */
const BIG_LETTERS = 5;
/** a longer value needs the room of the symbol */
const LETTERS_WITH_SYMBOL = 7;

export type StateValue = string | number | boolean | null;
type Value = StateValue | undefined;

/** area geometry on the screen in pixels (absolute, not relative to the floor plan) */
export const TILE_X0 = 20;
export const TILE_Y0 = 64;
export const TILE_W = 142;
export const TILE_H = 116;
export const TILE_GAP = 7;
const COLUMNS = 3;
/** top of the two buttons inside a tile (up/down, minus/plus; the HMI draws them 57 x 28 at x 11 and 74) */
const BUTTON_Y = 80;
/** a button hits from this far above it, so the area is at least 44 pixels high */
const BUTTON_REACH = 16;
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
};

/** heating setpoint limits and step in degrees */
const HEAT_MIN = 5;
const HEAT_MAX = 30;
const HEAT_STEP = 0.5;

export const DEFAULT_FAN_STEPS = 3;

/** colors of the big value, resolved to theme colors on the panel */
export type ValueRole = 'text' | 'accent' | 'ok' | 'warn';
/** 0 = no buttons, 1 = up / down, 2 = minus / plus */
export type ButtonKind = 0 | 1 | 2;

export interface PageTile {
	type: TileType;
	/** place on the screen 0..5 */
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
}

export interface RoomPage {
	title: string;
	/** text in the chip on the right: temperature and humidity */
	chip: string;
	tiles: PageTile[];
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
 * Gives every tile a place 0..5: own place first, tiles without (or with a taken) place take the next free one.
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
function formatValue(value: Value, unit: string | undefined, decimals: number | undefined): string {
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
				sub: tile.id ? (tile.sub ?? t('Tippen zum Schalten')) : t('kein Datenpunkt'),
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
		case 'screen': {
			return {
				...base,
				big: tile.id ? screenText(get(tile.id) ?? null, tile.invert) : t('OBEN'),
				sub: tile.pageId ? t('Tippen: Steuerung') : t('Tippen zum Wechseln'),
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
): RoomPage {
	return {
		title: title.toUpperCase(),
		chip,
		tiles: normalizeTiles(tiles).map(tile => ({
			...buildTile(tile, get, timerText as (tile: RoomTileConfig) => string),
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
): RoomPage {
	const temp = room.tempId ? toNumber(get(room.tempId)) : undefined;
	const hum = room.humId ? toNumber(get(room.humId)) : undefined;
	const chip = [temp === undefined ? '' : degrees(temp), hum === undefined ? '' : `${Math.round(hum)} %`]
		.filter(part => part !== '')
		.join('  ');
	return buildTilesPage(room.name, chip, tilesOf(room), get, timerText);
}

/**
 * Position of a tile on the screen.
 *
 * @param slot tile number 0..5
 */
export function tileRect(slot: number): Rect {
	const col = slot % COLUMNS;
	const row = Math.floor(slot / COLUMNS);
	return [TILE_X0 + col * (TILE_W + TILE_GAP), TILE_Y0 + row * (TILE_H + TILE_GAP), TILE_W, TILE_H];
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
			return tile.id && part !== 'body' ? [{ id: tile.id, value: part === 'first' ? 100 : 0 }] : [];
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
	return `rm~hdr~${clean(page.title)}~${clean(page.chip)}`;
}

/**
 * Short values get the big font, longer ones the smaller one.
 *
 * @param tile what the tile shows
 */
export function isBigValue(tile: PageTile): boolean {
	return tile.big.length <= (tile.icon ? BIG_LETTERS - 1 : BIG_LETTERS);
}

/**
 * Place of the symbol of a tile; a value that needs the room goes first.
 *
 * @param tile what the tile shows
 * @returns left and top on the screen, nothing if it stays without symbol
 */
export function symbolPlace(tile: PageTile): { x: number; y: number; size: number } | undefined {
	if (!tile.icon || tile.big.length > LETTERS_WITH_SYMBOL) {
		return undefined;
	}
	const [x, y, w] = tileRect(tile.slot);
	return { x: x + w - SYMBOL_SIZE - SYMBOL_RIGHT, y: y + SYMBOL_TOP, size: SYMBOL_SIZE };
}

/**
 * One tile.
 *
 * @param slot tile number 0..5
 * @param tile what to show
 */
export function roomTileMessage(slot: number, tile: PageTile): string {
	const size = isBigValue(tile) ? 'L' : 'S';
	return `rm~t~${slot}~${tile.active ? 1 : 0}~${clean(tile.label)}~${clean(tile.big)}~${clean(tile.sub)}~${tile.role}~${tile.buttons}~${size}`;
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
	return page.tiles.flatMap(tile => {
		const place = symbolPlace(tile);
		const glyph = place && tile.icon ? symbolGlyph(tile.icon) : undefined;
		const color = tile.active ? theme.onAccent : theme.muted;
		const bg = tile.active ? theme.accent : theme.tile;
		return [
			roomTileMessage(tile.slot, tile),
			...(place && glyph
				? [`dr~t~${place.x}~${place.y}~${place.size}~${place.size}~${color}~${bg}~${FONT.mdi}~1~${glyph}`]
				: []),
		];
	});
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
