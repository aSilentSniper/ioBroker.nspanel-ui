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
import { clean } from './protocol';

export type StateValue = string | number | boolean | null;
type Value = StateValue | undefined;

/** area geometry on the screen in pixels (absolute, not relative to the floor plan) */
export const TILE_X0 = 20;
export const TILE_Y0 = 64;
export const TILE_W = 142;
export const TILE_H = 116;
export const TILE_GAP = 7;
const COLUMNS = 3;
/** size and position of the two buttons inside a tile (up/down, minus/plus) */
const BUTTON_Y = 80;
const BUTTON_W = 57;
const BUTTON_H = 28;
const BUTTON_X = [11, 74];
/** touch area of the back arrow */
const BACK: Rect = [0, 0, 76, 60];

export const TILE_LABELS: Record<TileType, string> = {
	light: 'LICHT',
	socket: 'STECKDOSE',
	shutter: 'ROLLO',
	heating: 'HEIZUNG',
	music: 'MUSIK',
	screen: 'LEINWAND',
	window: 'FENSTER',
	value: 'WERT',
	switch: 'SCHALTER',
};

/** heating setpoint limits and step in degrees */
const HEAT_MIN = 5;
const HEAT_MAX = 30;
const HEAT_STEP = 0.5;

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
	return `${(Math.round(value * 10) / 10).toString().replace('.', ',')}°`;
}

/**
 * Formats a power value: watts below 1000, otherwise kilowatts.
 *
 * @param watts power in watts
 */
function power(watts: number): string {
	return watts >= 1000
		? `${(Math.round(watts / 100) / 10).toString().replace('.', ',')} kW`
		: `${Math.round(watts)} W`;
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
		return value ? 'AN' : 'AUS';
	}
	const number = toNumber(value);
	if (number === undefined) {
		return typeof value === 'string' && value !== '' ? value.slice(0, 12) : '--';
	}
	if (unit === 'W' && decimals === undefined) {
		return power(number);
	}
	const places = decimals ?? (Math.abs(number) >= 100 ? 0 : 1);
	const text = (Math.round(number * 10 ** places) / 10 ** places).toFixed(places).replace('.', ',');
	const clean = decimals === undefined ? text.replace(/,0+$/, '') : text;
	if (!unit) {
		return clean;
	}
	return unit === '%' || unit === '°' ? `${clean}${unit}` : `${clean} ${unit}`;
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
export function buildTile(tile: RoomTileConfig, get: (id: string) => Value): PageTile {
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
				big: on > 0 ? `${on} AN` : 'AUS',
				sub: ids.length === 0 ? 'kein Datenpunkt' : plural(ids.length, 'Lampe', 'Lampen'),
				active: on > 0,
				buttons: 0,
			};
		}
		case 'socket': {
			const on = ids.filter(id => get(id) === true).length;
			const watts = tile.powerId ? toNumber(get(tile.powerId)) : undefined;
			return {
				...base,
				big: on > 0 ? 'AN' : 'AUS',
				sub:
					watts !== undefined
						? power(watts)
						: ids.length === 0
							? 'kein Datenpunkt'
							: plural(ids.length, 'Steckdose', 'Steckdosen'),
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
				big: playing ? 'SPIELT' : 'AUS',
				sub: tile.pageId ? 'Tippen: Steuerung' : playing ? 'Tippen: Pause' : 'Tippen: Play',
				buttons: 0,
			};
		}
		case 'value': {
			const value = tile.id ? get(tile.id) : undefined;
			return {
				...base,
				big: tile.id ? formatValue(value, tile.unit, tile.decimals) : '--',
				sub: tile.id ? (tile.sub ?? '') : 'kein Datenpunkt',
				buttons: 0,
			};
		}
		case 'switch': {
			const on = tile.id ? get(tile.id) === true : false;
			return {
				...base,
				big: tile.id ? (on ? 'AN' : 'AUS') : '--',
				sub: tile.id ? (tile.sub ?? 'Tippen zum Schalten') : 'kein Datenpunkt',
				active: on,
				buttons: 0,
			};
		}
		case 'screen': {
			return {
				...base,
				big: tile.id ? screenText(get(tile.id) ?? null, tile.invert) : 'OBEN',
				sub: tile.pageId ? 'Tippen: Steuerung' : 'Tippen zum Wechseln',
				buttons: 0,
			};
		}
		default: {
			const open = ids.filter(id => get(id) === true).length;
			return {
				...base,
				big: open === 0 ? 'ALLE ZU' : `${open} OFFEN`,
				sub: ids.length === 0 ? 'kein Datenpunkt' : plural(ids.length, 'Kontakt', 'Kontakte'),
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
): RoomPage {
	return { title: title.toUpperCase(), chip, tiles: normalizeTiles(tiles).map(tile => buildTile(tile, get)) };
}

/**
 * Everything the room page shows.
 *
 * @param room room settings
 * @param get current value of a datapoint
 */
export function buildRoomPage(room: RoomConfig, get: (id: string) => Value): RoomPage {
	const temp = room.tempId ? toNumber(get(room.tempId)) : undefined;
	const hum = room.humId ? toNumber(get(room.humId)) : undefined;
	const chip = [temp === undefined ? '' : degrees(temp), hum === undefined ? '' : `${Math.round(hum)} %`]
		.filter(part => part !== '')
		.join('  ');
	return buildTilesPage(room.name, chip, tilesOf(room), get);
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
			for (let b = 0; b < 2; b++) {
				// buttons get a little extra room, fingers are bigger than 57 x 28 pixels
				if (inside([tx + BUTTON_X[b] - 4, ty + BUTTON_Y - 8, BUTTON_W + 8, BUTTON_H + 12], x, y)) {
					return { kind: 'tile', slot, part: b === 0 ? 'first' : 'second' };
				}
			}
			return undefined;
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
			return tile.id && part === 'body' ? [{ id: tile.id, value: get(tile.id) !== true }] : [];
		default:
			return [];
	}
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
 * One tile.
 *
 * @param slot tile number 0..5
 * @param tile what to show
 */
export function roomTileMessage(slot: number, tile: PageTile): string {
	// short values get the big font (L), longer ones the smaller one (S)
	const size = tile.big.length <= 5 ? 'L' : 'S';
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
