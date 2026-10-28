/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import { clean, DEFAULT_THEME, hexToRgb565 } from './protocol';

/** area on the panel in pixels, see docs/protocol.md */
export const PLAN_WIDTH = 448;
export const PLAN_HEIGHT = 244;
/** width of the room border in pixels, drawn inside each rectangle */
export const BORDER = 2;

/** x, y, width, height relative to the top left corner of the drawing area */
export type Rect = [number, number, number, number];

export interface RoomConfig {
	id: string;
	name: string;
	/** several rectangles make L-shaped or other rooms */
	rects: Rect[];
	/** boolean datapoint the room toggles when tapped (optional) */
	stateId?: string;
}

export interface RoomView {
	name: string;
	rects: Rect[];
	active: boolean;
	value: string;
}

export const DEFAULT_ROOMS: RoomConfig[] = [
	{ id: 'wohnen', name: 'WOHNEN', rects: [[8, 8, 200, 130]], stateId: 'nspanel-ui.0.demo.licht' },
	{ id: 'kueche', name: 'KÜCHE', rects: [[212, 8, 110, 130]], stateId: 'nspanel-ui.0.demo.steckdose' },
	{ id: 'bad', name: 'BAD', rects: [[326, 8, 114, 70]] },
	{ id: 'flur', name: 'FLUR', rects: [[326, 82, 114, 56]] },
	{ id: 'schlafen', name: 'SCHLAFEN', rects: [[8, 142, 200, 94]] },
	{ id: 'kind', name: 'KIND', rects: [[212, 142, 228, 94]] },
];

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
 * Builds the messages that draw the whole floor plan.
 *
 * @param rooms rooms with their current state
 */
export function floorplanMessages(rooms: RoomView[]): string[] {
	const border = hexToRgb565(DEFAULT_THEME.tileAlt);
	const messages = ['fp~clr'];
	for (const room of rooms) {
		const fill = hexToRgb565(room.active ? DEFAULT_THEME.accent : DEFAULT_THEME.tile);
		room.rects.forEach(([x, y, w, h], index) => {
			// name and value only on the first rectangle
			const name = index === 0 ? clean(room.name) : '';
			const value = index === 0 ? clean(room.value) : '';
			messages.push(`fp~r~${x}~${y}~${w}~${h}~${fill}~${border}~${name}~${value}~`);
		});
		for (const [x, y, w, h] of seamBridges(room.rects)) {
			messages.push(`fp~b~${x}~${y}~${w}~${h}~${fill}`);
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
