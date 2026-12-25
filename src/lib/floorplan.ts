/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import { clean, DEFAULT_THEME, hexToRgb565 } from './protocol';
import { decimal, t } from './i18n';
import { fit, FONT, textWidth } from './draw';

/** area on the panel in pixels, see docs/protocol.md */
export const PLAN_WIDTH = 440;
export const PLAN_HEIGHT = 240;
/** width of the room border in pixels, drawn inside each rectangle */
export const BORDER = 2;

/** x, y, width, height relative to the top left corner of the drawing area */
export type Rect = [number, number, number, number];

/** kinds of tiles on the room page */
export const TILE_TYPES = [
	'light',
	'socket',
	'shutter',
	'heating',
	'music',
	'screen',
	'window',
	'value',
	'switch',
	'button',
	'fan',
	'select',
	'timer',
	'lock',
	'page',
] as const;
export type TileType = (typeof TILE_TYPES)[number];
/** one page of a room shows 3 x 2 tiles */
export const TILES_PER_PAGE = 6;
/** a room and a tiles page have up to 4 pages: the place of a tile counts on, 6 is the first one of page 2 */
export const MAX_TILE_PAGES = 4;
export const MAX_ROOM_TILES = TILES_PER_PAGE * MAX_TILE_PAGES;

/** settings of a tile that are read as they are */
const TILE_TEXTS = [
	'dimId',
	'ctId',
	'colorId',
	'colorMode',
	'setId',
	'stopId',
	'tiltId',
	'speedId',
	'openId',
	'writeValue',
	'icon',
	'iconOn',
] as const;
const TILE_NUMBERS = ['dimMax', 'ctMin', 'ctMax', 'speeds', 'minutes'] as const;
const TILE_SWITCHES = ['invert', 'speedPercent', 'pin'] as const;

export interface RoomTileConfig {
	type: TileType;
	/** place on the room page 0..5 (left to right, top to bottom); free places stay empty */
	slot?: number;
	/** one datapoint: shutter level 0-100 (100 = open), heating setpoint, music playing, screen down */
	id?: string;
	/** several datapoints: lights (boolean) or window contacts (true = open) */
	ids?: string[];
	/** power in watts, shown on socket tiles (optional) */
	powerId?: string;
	/** own title of the tile (any type), e.g. "WALLBOX" */
	name?: string;
	/** unit after the number of a value tile, e.g. "kW", "%" (W switches to kW from 1000) */
	unit?: string;
	/** second line of the tile, e.g. "Ladeleistung" */
	sub?: string;
	/** decimals of a value tile, default automatic */
	decimals?: number;
	/** page tile: the page it opens; screen, music and heating tile: a page of their kind */
	pageId?: string;
	/** screen tile: the datapoint counts the other way round, taken from the page */
	invert?: boolean;
	/** light: brightness datapoint and the value that means full, default 100 */
	dimId?: string;
	dimMax?: number;
	/** light: color temperature datapoint and its range, default 0..100; warm is ctMin */
	ctId?: string;
	ctMin?: number;
	ctMax?: number;
	/** light: color datapoint, as hue 0..360 or as "#rrggbb" */
	colorId?: string;
	colorMode?: 'hue' | 'rgb';
	/** shutter: own datapoint to drive to a position, set to true to stop, slats 0..100 */
	setId?: string;
	stopId?: string;
	tiltId?: string;
	/** fan: datapoint of the speed and the number of steps, default 3 */
	speedId?: string;
	speeds?: number;
	/** fan: the speed datapoint counts 0..100 instead of the steps */
	speedPercent?: boolean;
	/** select: what can be chosen; empty = the states of the datapoint */
	options?: { value: string; label: string }[];
	/** timer: minutes it starts with, default 10 */
	minutes?: number;
	/** button: what every tap writes, default true */
	writeValue?: string;
	/** lock: door opener, set to true */
	openId?: string;
	/** lock: asks for the PIN */
	pin?: boolean;
	/** name of the symbol at the top right of the tile, and another one while it is on */
	icon?: string;
	iconOn?: string;
}

/** what a tap on the room in the floor plan does */
export type RoomOpens = 'room' | 'light' | `page:${string}`;

export interface RoomConfig {
	id: string;
	name: string;
	/** several rectangles make L-shaped or other rooms */
	rects: Rect[];
	/** boolean datapoint of the light: shows the room as lit and is toggled by a tap (optional) */
	stateId?: string;
	/** floor the room belongs to, the first floor if empty */
	floor?: string;
	/** temperature datapoint (optional) */
	tempId?: string;
	/** window contacts, true = open (optional) */
	windowIds?: string[];
	/** humidity datapoint for the room page (optional) */
	humId?: string;
	/** tap on the floor plan: open the room page or only switch the light; default depends on the tiles */
	opens?: RoomOpens;
	/** tiles of the room page; without them the light and the windows of the room are shown */
	tiles?: RoomTileConfig[];
}

export interface RoomView {
	name: string;
	rects: Rect[];
	floor: string;
	/** light is on */
	active: boolean;
	/** temperature text like "21,5°", empty if unknown */
	temp: string;
	/** a window is open */
	window: boolean;
	/** a tap opens the room page (otherwise it switches the light) */
	opens: RoomOpens;
	/** tile of a page: symbol number 0..6, status text; `active` then means "needs attention" (orange) */
	page?: { icon: number; status: string };
	/** a tap does nothing here: drawn as an outline with muted text */
	dim?: boolean;
}

/** fill of a room with the light on (dark orange) */
export const ROOM_ON_FILL = '#3A2A14';
/** share of the accent color in the fill of a lit room */
const ROOM_ON_SHARE = 0.2;
/** smallest room that has space for the temperature */
const TEMP_MIN_WIDTH = 72;
const TEMP_MIN_HEIGHT = 64;
/** lower rooms get the temperature in the smaller font below the name, very low ones beside it */
const TEMP_SMALL_HEIGHT = 56;
const TEMP_BESIDE_HEIGHT = 34;
/** size of the smaller temperature, and the space it keeps free on the right for the dot of an open window */
const TEMP_SMALL_BOX = 24;
/** the name ends here, seen from the top of the tile */
const NAME_BOTTOM = 30;
const TEMP_BESIDE_WIDTH = 64;
const TEMP_BESIDE_RIGHT = 22;
/** number of the smaller font on the panel (FONT.num24) */
const TEMP_SMALL_FONT = 6;
/** design position of the drawing area, for the general drawing commands */
const DRAW_LEFT = 20;
const DRAW_TOP = 64;
/** margins of the rectangle beside the name */
const NAME_MARGIN = 16;

export const DEFAULT_ROOMS: RoomConfig[] = [
	{
		id: 'wohnen',
		name: 'WOHNEN',
		rects: [[8, 8, 200, 130]],
		stateId: 'nspanel-ui.0.demo.licht',
		tempId: 'nspanel-ui.0.demo.temperatur',
		humId: 'nspanel-ui.0.demo.feuchte',
		windowIds: ['nspanel-ui.0.demo.fenster1', 'nspanel-ui.0.demo.fenster2'],
		tiles: [
			{
				type: 'light',
				ids: ['nspanel-ui.0.demo.licht', 'nspanel-ui.0.demo.licht2', 'nspanel-ui.0.demo.licht3'],
			},
			{ type: 'shutter', id: 'nspanel-ui.0.demo.rollo' },
			{ type: 'heating', id: 'nspanel-ui.0.demo.heizung' },
			{ type: 'music', id: 'nspanel-ui.0.demo.musik' },
			{ type: 'screen', id: 'nspanel-ui.0.demo.leinwand' },
			{ type: 'window', ids: ['nspanel-ui.0.demo.fenster1', 'nspanel-ui.0.demo.fenster2'] },
		],
	},
	{
		id: 'kueche',
		get name(): string {
			return t('KÜCHE');
		},
		rects: [[212, 8, 110, 130]],
		stateId: 'nspanel-ui.0.demo.steckdose',
		tiles: [
			{ type: 'socket', ids: ['nspanel-ui.0.demo.steckdose'], powerId: 'nspanel-ui.0.demo.leistung' },
			{ type: 'button', id: 'nspanel-ui.0.demo.taster' },
			{ type: 'page', pageId: 'muell' },
		],
	},
	{ id: 'bad', name: 'BAD', rects: [[326, 8, 114, 70]] },
	{ id: 'flur', name: 'FLUR', rects: [[326, 82, 114, 56]] },
	{ id: 'schlafen', name: 'SCHLAFEN', rects: [[8, 142, 200, 94]] },
	{ id: 'kind', name: 'KIND', rects: [[212, 142, 228, 94]] },
];

/** the default plan without datapoints: the start on a real installation (the demo datapoints exist in the dev-server only) */
export const PLAIN_ROOMS: RoomConfig[] = DEFAULT_ROOMS.map(({ id, name, rects }) => ({ id, name, rects }));

/**
 * Reads the rooms from the JSON text of the settings.
 *
 * @param json JSON array of rooms; empty text gives the default floor plan
 * @returns rooms, or an error text if the JSON is not usable
 */
export function parseRooms(json: string): { rooms: RoomConfig[]; error?: string } {
	if (!json.trim()) {
		return { rooms: DEFAULT_ROOMS };
	}
	try {
		const data: unknown = JSON.parse(json);
		if (!Array.isArray(data)) {
			throw new Error('expected a list of rooms');
		}
		const rooms = data.map((entry: unknown, index): RoomConfig => {
			const room = entry as Partial<RoomConfig>;
			if (typeof room.name !== 'string' || !Array.isArray(room.rects) || room.rects.length === 0) {
				throw new Error(`room ${index + 1}: name and rects are required`);
			}
			const rects = room.rects.map((r): Rect => {
				if (!Array.isArray(r) || r.length !== 4 || !r.every(n => Number.isInteger(n) && n >= 0)) {
					throw new Error(`room "${room.name}": a rectangle needs four whole numbers [x, y, w, h]`);
				}
				return [r[0], r[1], r[2], r[3]];
			});
			const parsedRoom: RoomConfig = { id: room.id ?? String(index), name: room.name, rects };
			if (room.stateId) {
				parsedRoom.stateId = room.stateId;
			}
			if (room.floor) {
				parsedRoom.floor = String(room.floor);
			}
			if (room.tempId) {
				parsedRoom.tempId = room.tempId;
			}
			if (Array.isArray(room.windowIds)) {
				const ids = room.windowIds.map(String).filter(id => id !== '');
				if (ids.length > 0) {
					parsedRoom.windowIds = ids;
				}
			}
			if (room.humId) {
				parsedRoom.humId = room.humId;
			}
			if (
				room.opens === 'room' ||
				room.opens === 'light' ||
				(typeof room.opens === 'string' && /^page:.+/.test(room.opens))
			) {
				parsedRoom.opens = room.opens;
			}
			if (Array.isArray(room.tiles)) {
				const tiles = room.tiles.slice(0, MAX_ROOM_TILES).flatMap((entry): RoomTileConfig[] => {
					const tile = entry as Partial<RoomTileConfig>;
					if (!(TILE_TYPES as readonly string[]).includes(tile.type as string)) {
						return [];
					}
					const parsedTile: RoomTileConfig = { type: tile.type as TileType };
					if (Number.isInteger(tile.slot) && tile.slot! >= 0 && tile.slot! < MAX_ROOM_TILES) {
						parsedTile.slot = tile.slot;
					}
					if (tile.id) {
						parsedTile.id = String(tile.id);
					}
					if (tile.powerId) {
						parsedTile.powerId = String(tile.powerId);
					}
					if (tile.pageId) {
						parsedTile.pageId = String(tile.pageId);
					}
					if (typeof tile.name === 'string' && tile.name.trim() !== '') {
						parsedTile.name = tile.name.trim().slice(0, 20);
					}
					if (typeof tile.unit === 'string' && tile.unit.trim() !== '') {
						parsedTile.unit = tile.unit.trim().slice(0, 6);
					}
					if (typeof tile.sub === 'string' && tile.sub.trim() !== '') {
						parsedTile.sub = tile.sub.trim().slice(0, 28);
					}
					if (Number.isInteger(tile.decimals) && tile.decimals! >= 0 && tile.decimals! <= 3) {
						parsedTile.decimals = tile.decimals;
					}
					if (Array.isArray(tile.ids)) {
						// an empty list stays: it means "none", a missing one the datapoints of the room
						parsedTile.ids = tile.ids.map(String).filter(id => id !== '');
					}
					for (const key of TILE_TEXTS) {
						if (typeof tile[key] === 'string' && tile[key] !== '') {
							Object.assign(parsedTile, { [key]: tile[key] });
						}
					}
					for (const key of TILE_NUMBERS) {
						if (typeof tile[key] === 'number' && Number.isFinite(tile[key])) {
							parsedTile[key] = tile[key];
						}
					}
					for (const key of TILE_SWITCHES) {
						if (tile[key] === true) {
							parsedTile[key] = true;
						}
					}
					if (Array.isArray(tile.options) && tile.options.length > 0) {
						parsedTile.options = tile.options;
					}
					return [parsedTile];
				});
				if (tiles.length > 0) {
					parsedRoom.tiles = tiles;
				}
			}
			return parsedRoom;
		});
		return { rooms };
	} catch (error) {
		return { rooms: DEFAULT_ROOMS, error: (error as Error).message };
	}
}

/** largest gap between two rectangles of one room that still counts as "belongs together" */
export const MAX_GAP = 8;

/**
 * Strips that cover the border and any small gap between two neighbouring rectangles of one room,
 * so an L-shaped room looks like one room without a seam.
 *
 * @param rects rectangles of one room
 * @returns rectangles to fill with the room color
 */
export function seamBridges(rects: Rect[]): Rect[] {
	const bridges: Rect[] = [];
	for (let i = 0; i < rects.length; i++) {
		for (let j = i + 1; j < rects.length; j++) {
			const [ax, ay, aw, ah] = rects[i];
			const [bx, by, bw, bh] = rects[j];
			const top = Math.max(ay, by);
			const bottom = Math.min(ay + ah, by + bh);
			const left = Math.max(ax, bx);
			const right = Math.min(ax + aw, bx + bw);
			// side by side: gap between the right edge of the left one and the left edge of the right one
			const gapX = Math.max(bx - (ax + aw), ax - (bx + bw));
			if (gapX >= 0 && gapX <= MAX_GAP && bottom - top > 2 * BORDER) {
				const edge = Math.min(ax + aw, bx + bw);
				bridges.push([edge - BORDER, top + BORDER, gapX + 2 * BORDER, bottom - top - 2 * BORDER]);
			}
			// stacked
			const gapY = Math.max(by - (ay + ah), ay - (by + bh));
			if (gapY >= 0 && gapY <= MAX_GAP && right - left > 2 * BORDER) {
				const edge = Math.min(ay + ah, by + bh);
				bridges.push([left + BORDER, edge - BORDER, right - left - 2 * BORDER, gapY + 2 * BORDER]);
			}
		}
	}
	return bridges;
}

/**
 * Floor names in display order: the configured ones, then any floor only the rooms mention.
 *
 * @param configured floor names from the settings
 * @param rooms rooms with their floor
 */
export function floorNames(configured: string[], rooms: { floor?: string }[]): string[] {
	const names = [...new Set(configured.map(name => name.trim()))].filter(name => name !== '');
	for (const room of rooms) {
		if (room.floor && !names.includes(room.floor)) {
			names.push(room.floor);
		}
	}
	return names.length > 0 ? names : ['EG'];
}

/**
 * Why a floor cannot get this name: floors are told apart by their names.
 *
 * @param name the new name
 * @param floors names of all floors
 * @param current the floor being renamed
 * @returns text for the user, undefined when the name is fine
 */
export function floorNameProblem(name: string, floors: string[], current: string): string | undefined {
	const trimmed = name.trim();
	if (trimmed === '') {
		return t('Bitte einen Namen eingeben.');
	}
	return trimmed !== current && floors.includes(trimmed) ? t('Diese Etage gibt es schon.') : undefined;
}

/**
 * Floor of a room; rooms without a floor belong to the first one.
 *
 * @param room room
 * @param room.floor
 * @param floors floor names
 */
export function floorOf(room: { floor?: string }, floors: string[]): string {
	return room.floor && floors.includes(room.floor) ? room.floor : floors[0];
}

/** tile page a floor shows instead of the floor plan, by floor name */
export type FloorPages = Record<string, string>;

/**
 * Tile page of a floor.
 *
 * @param pages setting, maybe missing or damaged
 * @param floor name of the floor
 * @returns page id, undefined for the floor plan
 */
export function floorPageOf(pages: FloorPages | undefined, floor: string): string | undefined {
	const id: unknown = pages?.[floor];
	return typeof id === 'string' && id !== '' ? id : undefined;
}

/**
 * Gives a floor a tile page, or the floor plan again. Entries of floors that are gone are dropped.
 *
 * @param pages setting so far
 * @param floors names of all floors
 * @param floor name of the floor
 * @param id page id, undefined for the floor plan
 */
export function withFloorPage(
	pages: FloorPages | undefined,
	floors: string[],
	floor: string,
	id: string | undefined,
): FloorPages {
	return Object.fromEntries(
		floors.flatMap(name => {
			const page = name === floor ? id : floorPageOf(pages, name);
			return page ? [[name, page]] : [];
		}),
	);
}

/** most floor tabs the header can show */
export const MAX_FLOORS = 3;

/**
 * Message for the header of the floor plan page: title, floor tabs and the active floor.
 *
 * @param title text on the left
 * @param floors floor names (first MAX_FLOORS are shown)
 * @param active index of the shown floor
 */
export function headerMessage(title: string, floors: string[], active: number): string {
	return `fp~hdr~${clean(title)}~${floors.slice(0, MAX_FLOORS).map(clean).join('|')}~${active}`;
}

/** floor tabs stand right-aligned before the menu button (see the HMI): last tab at TAB_LAST_X, y 16..48 */
const TAB_LAST_X = 364;
const TAB_STEP = 52;
const TAB_WIDTH = 44;
/** free space between the left edge of the title and the first tab */
const TITLE_MARGIN = 28;

/**
 * Screen x of a floor tab.
 *
 * @param index tab number
 * @param count number of tabs
 */
export function tabLeft(index: number, count: number): number {
	return TAB_LAST_X - (Math.min(count, MAX_FLOORS) - 1 - index) * TAB_STEP;
}

/**
 * Does the title fit into the header? (the more floors, the less space it has)
 *
 * @param title text on the left
 * @param floors number of floors
 */
export function titleFits(title: string, floors: number): boolean {
	return textWidth(title, FONT.num32) <= tabLeft(0, Math.max(1, floors)) - TITLE_MARGIN;
}

/**
 * Title of a floor with several pages of tiles: the page stands behind it, a long title is shortened for it.
 *
 * @param title text on the left
 * @param floors number of floors
 * @param turn page, e.g. 1/2
 */
export function titleWithTurn(title: string, floors: number, turn: string): string {
	const width = tabLeft(0, Math.max(1, floors)) - TITLE_MARGIN - textWidth(` ${turn}`, FONT.num32);
	return `${fit(title, width, FONT.num32)} ${turn}`;
}

/**
 * Was the title touched? It ends where the floor tabs begin.
 *
 * @param x screen x
 * @param y screen y
 * @param count number of tabs
 */
export function isTitleTap(x: number, y: number, count: number): boolean {
	return y < 60 && x < tabLeft(0, Math.max(1, count)) - 4;
}

/**
 * Which floor tab a screen position hits.
 *
 * @param x screen x
 * @param y screen y
 * @param count number of tabs
 * @returns tab index or -1
 */
export function tabAt(x: number, y: number, count: number): number {
	if (y < 12 || y > 52) {
		return -1;
	}
	for (let i = 0; i < Math.min(count, MAX_FLOORS); i++) {
		const left = tabLeft(i, count);
		if (x >= left - 4 && x < left + TAB_WIDTH + 4) {
			return i;
		}
	}
	return -1;
}

/**
 * Builds the messages that draw the rooms of one floor (the header is sent separately).
 *
 * @param rooms rooms of the shown floor with their current state
 */
/**
 * Cuts a rectangle at the edge of the drawing area.
 *
 * @param rect rectangle
 */
export function fitRect(rect: Rect): Rect {
	const [x, y] = rect;
	return [x, y, Math.max(1, Math.min(rect[2], PLAN_WIDTH - x)), Math.max(1, Math.min(rect[3], PLAN_HEIGHT - y))];
}

/**
 * Fill of a lit room: a dark shade of the accent color.
 *
 * @param accent color like "#FF6B2C"
 */
export function roomOnFill(accent: string): string {
	if (accent.toUpperCase() === DEFAULT_THEME.accent) {
		return ROOM_ON_FILL;
	}
	const mix = [1, 3, 5].map(start => {
		const part = parseInt(accent.slice(start, start + 2), 16);
		const back = parseInt(DEFAULT_THEME.bg.slice(start, start + 2), 16);
		return Math.round(back + (part - back) * ROOM_ON_SHARE)
			.toString(16)
			.padStart(2, '0');
	});
	return `#${mix.join('').toUpperCase()}`;
}

/** where the temperature of a room stands: large or small below the name, beside it, or nowhere */
export type TempPlace = 'large' | 'small' | 'beside' | 'none';

const TEMP_RANK: Record<TempPlace, number> = { large: 3, small: 2, beside: 1, none: 0 };

function tempPlace([, , w, h]: Rect, name: string): TempPlace {
	if (w >= TEMP_MIN_WIDTH && h >= TEMP_MIN_HEIGHT) {
		return 'large';
	}
	if (w >= TEMP_MIN_WIDTH && h >= TEMP_SMALL_HEIGHT) {
		return 'small';
	}
	const beside = textWidth(name, FONT.body) + NAME_MARGIN / 2 + TEMP_BESIDE_WIDTH + TEMP_BESIDE_RIGHT;
	return h >= TEMP_BESIDE_HEIGHT && w >= beside ? 'beside' : 'none';
}

/**
 * Temperature as the floor plan shows it, e.g. "21,5°".
 *
 * @param value value of the datapoint
 * @returns the text, empty if it is no number
 */
export function roomTempText(value: unknown): string {
	const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
	return typeof number === 'number' && Number.isFinite(number) ? `${decimal(number.toFixed(1))}°` : '';
}

/**
 * Where the text of a room goes: the rectangle with the most space for it. A rectangle that holds name and
 * temperature wins, then one that holds the name, between equals the larger one.
 *
 * @param rects rectangles of the room
 * @param name name of the room
 * @param hasTemp the room shows a temperature
 * @returns index of the rectangle, and where the temperature stands in it
 */
export function roomLabel(rects: Rect[], name: string, hasTemp: boolean): { index: number; temp: TempPlace } {
	const fitsName = ([, , w]: Rect): boolean => w >= textWidth(name, FONT.body) + NAME_MARGIN;
	const score = (rect: Rect): number[] => [
		fitsName(rect) && hasTemp ? TEMP_RANK[tempPlace(rect, name)] : 0,
		fitsName(rect) ? 1 : 0,
		rect[2] * rect[3],
	];
	let index = 0;
	rects.forEach((rect, i) => {
		const [a, b] = [score(rect), score(rects[index])];
		const first = a.findIndex((value, part) => value !== b[part]);
		if (first >= 0 && a[first] > b[first]) {
			index = i;
		}
	});
	return { index, temp: hasTemp ? tempPlace(rects[index], name) : 'none' };
}

/**
 * Does the name of a room fit where it is written?
 *
 * @param rects rectangles of the room
 * @param name name of the room
 * @param hasTemp the room shows a temperature
 */
export function nameFits(rects: Rect[], name: string, hasTemp: boolean): boolean {
	const fitted = rects.map(fitRect);
	return fitted[roomLabel(fitted, name, hasTemp).index][2] >= textWidth(name, FONT.body) + NAME_MARGIN;
}

export function floorplanMessages(rooms: RoomView[], accent: string = DEFAULT_THEME.accent): string[] {
	const idle = hexToRgb565(DEFAULT_THEME.tile);
	const lit = hexToRgb565(roomOnFill(accent));
	const idleBorder = hexToRgb565(DEFAULT_THEME.tileAlt);
	const litBorder = hexToRgb565(accent);
	const messages = ['fp~clr'];
	for (const room of rooms) {
		const pageTile = room.page !== undefined;
		const fill = room.dim ? hexToRgb565(DEFAULT_THEME.bg) : room.active ? (pageTile ? litBorder : lit) : idle;
		const border = room.dim ? idle : room.active ? litBorder : idleBorder;
		// rooms drawn for the old, wider area are cut at the visible edge
		const rects = room.rects.map(fitRect);
		const label = roomLabel(rects, room.name, room.temp !== '');
		// the panel writes name, temperature and the dots into the first rectangle it gets
		const ordered = [rects[label.index], ...rects.filter((_, index) => index !== label.index)];
		ordered.forEach(([x, y, w, h], index) => {
			const first = index === 0;
			const name = first ? clean(room.name) : '';
			const temp = first && label.temp === 'large' ? clean(room.temp) : '';
			const light = first && room.active ? 1 : 0;
			const window = first && room.window ? 1 : 0;
			const dim = room.dim ? '~~1' : '';
			const tail = first && room.page ? `${room.page.icon + 1}~${clean(room.page.status)}` : dim;
			messages.push(`fp~r~${x}~${y}~${w}~${h}~${fill}~${border}~${name}~${temp}~${light}~${window}~${tail}`);
		});
		for (const [x, y, w, h] of seamBridges(room.rects)) {
			messages.push(`fp~b~${x}~${y}~${w}~${h}~${fill}`);
		}
		// the panel itself only knows the large temperature: the smaller one is drawn on top of the tile
		if (room.name && (label.temp === 'small' || label.temp === 'beside')) {
			const [x, y, w, h] = rects[label.index];
			const small = label.temp === 'small';
			const left = DRAW_LEFT + x + (small ? NAME_MARGIN / 2 : w - TEMP_BESIDE_RIGHT - TEMP_BESIDE_WIDTH);
			const top = DRAW_TOP + y + (small ? Math.max(NAME_BOTTOM, h - 4 - TEMP_SMALL_BOX) : 6);
			const width = small ? w - NAME_MARGIN : TEMP_BESIDE_WIDTH;
			const color = hexToRgb565(room.dim ? DEFAULT_THEME.muted : DEFAULT_THEME.text);
			messages.push(
				`dr~t~${left}~${top}~${width}~${TEMP_SMALL_BOX}~${color}~${fill}~${TEMP_SMALL_FONT}~${small ? 0 : 2}~${clean(room.temp)}`,
			);
		}
	}
	messages.push('fp~done');
	return messages;
}

/**
 * Finds the room under a tap.
 *
 * @param rooms rooms in drawing order
 * @param x tap position inside the drawing area
 * @param y tap position inside the drawing area
 * @returns index of the room, or -1
 */
export function hitTest(rooms: { rects: Rect[] }[], x: number, y: number): number {
	const inside = ([rx, ry, w, h]: Rect): boolean => x >= rx && x < rx + w && y >= ry && y < ry + h;
	return rooms.findIndex(room => room.rects.some(inside) || seamBridges(room.rects).some(inside));
}
