/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Pure geometry and list operations for the floor plan editor in the admin UI.
import { PLAN_HEIGHT, PLAN_WIDTH, type Rect, type RoomConfig } from './floorplan';

export const GRID = 4;
export const MIN_SIZE = 16;

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface RectRef {
	room: number;
	rect: number;
}

/**
 * Rounds to the next grid line.
 *
 * @param value pixel value
 * @param grid grid size, 1 = off
 */
export function snap(value: number, grid = GRID): number {
	return grid > 1 ? Math.round(value / grid) * grid : Math.round(value);
}

/**
 * Keeps a rectangle inside the drawing area without changing its size where possible.
 *
 * @param rect x, y, width, height
 */
export function clampRect(rect: Rect): Rect {
	const w = Math.min(Math.max(rect[2], 1), PLAN_WIDTH);
	const h = Math.min(Math.max(rect[3], 1), PLAN_HEIGHT);
	const x = Math.min(Math.max(rect[0], 0), PLAN_WIDTH - w);
	const y = Math.min(Math.max(rect[1], 0), PLAN_HEIGHT - h);
	return [x, y, w, h];
}

/**
 * Rectangle from two corner points of a drag, snapped and clamped.
 *
 * @param x0 start x
 * @param y0 start y
 * @param x1 end x
 * @param y1 end y
 * @param grid grid size
 */
export function rectFromDrag(x0: number, y0: number, x1: number, y1: number, grid = GRID): Rect {
	const left = snap(Math.min(x0, x1), grid);
	const top = snap(Math.min(y0, y1), grid);
	const right = snap(Math.max(x0, x1), grid);
	const bottom = snap(Math.max(y0, y1), grid);
	return clampRect([left, top, right - left, bottom - top]);
}

/**
 * Moves a rectangle; the position snaps to the grid.
 *
 * @param rect original rectangle
 * @param dx pixels to the right
 * @param dy pixels down
 * @param grid grid size
 */
export function moveRect(rect: Rect, dx: number, dy: number, grid = GRID): Rect {
	return clampRect([snap(rect[0] + dx, grid), snap(rect[1] + dy, grid), rect[2], rect[3]]);
}

/**
 * Drags one handle of a rectangle; the opposite side stays where it is.
 *
 * @param rect original rectangle
 * @param handle which handle is dragged
 * @param dx pixels to the right
 * @param dy pixels down
 * @param grid grid size
 */
export function resizeRect(rect: Rect, handle: Handle, dx: number, dy: number, grid = GRID): Rect {
	let left = rect[0];
	let top = rect[1];
	let right = rect[0] + rect[2];
	let bottom = rect[1] + rect[3];
	if (handle.includes('w')) {
		left = Math.min(snap(left + dx, grid), right - MIN_SIZE);
	}
	if (handle.includes('e')) {
		right = Math.max(snap(right + dx, grid), left + MIN_SIZE);
	}
	if (handle.includes('n')) {
		top = Math.min(snap(top + dy, grid), bottom - MIN_SIZE);
	}
	if (handle.includes('s')) {
		bottom = Math.max(snap(bottom + dy, grid), top + MIN_SIZE);
	}
	left = Math.max(left, 0);
	top = Math.max(top, 0);
	right = Math.min(right, PLAN_WIDTH);
	bottom = Math.min(bottom, PLAN_HEIGHT);
	return [left, top, right - left, bottom - top];
}

/**
 * Positions of the eight resize handles.
 *
 * @param rect rectangle
 */
export function handlePositions(rect: Rect): { handle: Handle; x: number; y: number }[] {
	const [x, y, w, h] = rect;
	const cx = x + w / 2;
	const cy = y + h / 2;
	return [
		{ handle: 'nw', x, y },
		{ handle: 'n', x: cx, y },
		{ handle: 'ne', x: x + w, y },
		{ handle: 'e', x: x + w, y: cy },
		{ handle: 'se', x: x + w, y: y + h },
		{ handle: 's', x: cx, y: y + h },
		{ handle: 'sw', x, y: y + h },
		{ handle: 'w', x, y: cy },
	];
}

/**
 * Topmost rectangle under a point (later rooms and rectangles are drawn on top).
 *
 * @param rooms all rooms
 * @param x point x
 * @param y point y
 */
export function findRectAt(rooms: RoomConfig[], x: number, y: number): RectRef | null {
	for (let room = rooms.length - 1; room >= 0; room--) {
		const rects = rooms[room].rects;
		for (let rect = rects.length - 1; rect >= 0; rect--) {
			const [rx, ry, w, h] = rects[rect];
			if (x >= rx && x < rx + w && y >= ry && y < ry + h) {
				return { room, rect };
			}
		}
	}
	return null;
}

/**
 * Next unused id and name for a new room.
 *
 * @param rooms existing rooms
 */
export function nextRoomIdentity(rooms: RoomConfig[]): { id: string; name: string } {
	let n = rooms.length + 1;
	const ids = new Set(rooms.map(r => r.id));
	while (ids.has(`raum${n}`)) {
		n++;
	}
	return { id: `raum${n}`, name: `RAUM ${n}` };
}

/**
 * Adds a new room with one rectangle.
 *
 * @param rooms existing rooms
 * @param rect first rectangle
 */
export function addRoom(rooms: RoomConfig[], rect: Rect): RoomConfig[] {
	return [...rooms, { ...nextRoomIdentity(rooms), rects: [rect] }];
}

/**
 * Adds a rectangle to an existing room, e.g. to build an L shape.
 *
 * @param rooms existing rooms
 * @param room room index
 * @param rect new rectangle
 */
export function addRect(rooms: RoomConfig[], room: number, rect: Rect): RoomConfig[] {
	return rooms.map((r, i) => (i === room ? { ...r, rects: [...r.rects, rect] } : r));
}

/**
 * Replaces one rectangle.
 *
 * @param rooms existing rooms
 * @param ref which rectangle
 * @param rect new geometry
 */
export function setRect(rooms: RoomConfig[], ref: RectRef, rect: Rect): RoomConfig[] {
	return rooms.map((r, i) =>
		i === ref.room ? { ...r, rects: r.rects.map((old, j) => (j === ref.rect ? rect : old)) } : r,
	);
}

/**
 * Deletes a rectangle; the room disappears with its last rectangle.
 *
 * @param rooms existing rooms
 * @param ref which rectangle
 */
export function deleteRect(rooms: RoomConfig[], ref: RectRef): RoomConfig[] {
	const room = rooms[ref.room];
	if (!room) {
		return rooms;
	}
	if (room.rects.length <= 1) {
		return rooms.filter((_, i) => i !== ref.room);
	}
	return rooms.map((r, i) => (i === ref.room ? { ...r, rects: r.rects.filter((_, j) => j !== ref.rect) } : r));
}

/**
 * Changes fields of one room.
 *
 * @param rooms existing rooms
 * @param room room index
 * @param patch new values
 */
export function patchRoom(
	rooms: RoomConfig[],
	room: number,
	patch: Partial<Pick<RoomConfig, 'name' | 'stateId' | 'tempId' | 'windowIds' | 'humId' | 'opens' | 'tiles'>>,
): RoomConfig[] {
	return rooms.map((r, i) => {
		if (i !== room) {
			return r;
		}
		const next = { ...r, ...patch };
		if (!next.stateId) {
			delete next.stateId;
		}
		if (!next.tempId) {
			delete next.tempId;
		}
		if (!next.windowIds || next.windowIds.length === 0) {
			delete next.windowIds;
		}
		if (!next.humId) {
			delete next.humId;
		}
		if (!next.opens) {
			delete next.opens;
		}
		if (!next.tiles || next.tiles.length === 0) {
			delete next.tiles;
		}
		return next;
	});
}

/**
 * Moves a room in the drawing order (later = on top, also first in tap order).
 *
 * @param rooms existing rooms
 * @param room room index
 * @param direction -1 = backward, 1 = forward
 */
export function reorderRoom(rooms: RoomConfig[], room: number, direction: -1 | 1): RoomConfig[] {
	const target = room + direction;
	if (target < 0 || target >= rooms.length) {
		return rooms;
	}
	const copy = [...rooms];
	[copy[room], copy[target]] = [copy[target], copy[room]];
	return copy;
}

/**
 * Writes rooms as JSON with one room per line, so the text stays readable.
 *
 * @param rooms rooms to store
 */
export function serializeRooms(rooms: RoomConfig[]): string {
	if (rooms.length === 0) {
		return '[]';
	}
	return `[\n${rooms.map(room => `  ${JSON.stringify(room)}`).join(',\n')}\n]`;
}

/** distance in pixels within which edges jump to the edges of other rectangles of the same room */
export const MAGNET = 8;

export interface Edges {
	left?: boolean;
	right?: boolean;
	top?: boolean;
	bottom?: boolean;
}

/**
 * Value of the candidate closest to `value`, if it is within the threshold.
 *
 * @param value own edge position
 * @param candidates edge positions of the other rectangles
 * @param threshold largest allowed distance
 */
function nearest(value: number, candidates: number[], threshold: number): number | undefined {
	let best: number | undefined;
	for (const c of candidates) {
		if (Math.abs(c - value) <= threshold && (best === undefined || Math.abs(c - value) < Math.abs(best - value))) {
			best = c;
		}
	}
	return best;
}

/**
 * Lets the chosen edges of a rectangle jump to edges of other rectangles of the same room,
 * so parts of an L shape touch exactly.
 *
 * @param rect rectangle after snapping to the grid
 * @param others other rectangles of the room
 * @param edges which edges may move
 * @param threshold magnet distance
 */
export function snapEdges(rect: Rect, others: Rect[], edges: Edges, threshold = MAGNET): Rect {
	const xs = others.flatMap(r => [r[0], r[0] + r[2]]);
	const ys = others.flatMap(r => [r[1], r[1] + r[3]]);
	let left = rect[0];
	let right = rect[0] + rect[2];
	let top = rect[1];
	let bottom = rect[1] + rect[3];
	if (edges.left) {
		const x = nearest(left, xs, threshold);
		if (x !== undefined && right - x >= MIN_SIZE) {
			left = x;
		}
	}
	if (edges.right) {
		const x = nearest(right, xs, threshold);
		if (x !== undefined && x - left >= MIN_SIZE) {
			right = x;
		}
	}
	if (edges.top) {
		const y = nearest(top, ys, threshold);
		if (y !== undefined && bottom - y >= MIN_SIZE) {
			top = y;
		}
	}
	if (edges.bottom) {
		const y = nearest(bottom, ys, threshold);
		if (y !== undefined && y - top >= MIN_SIZE) {
			bottom = y;
		}
	}
	return [left, top, right - left, bottom - top];
}

/**
 * Edges a resize handle moves.
 *
 * @param handle dragged handle
 */
export function handleEdges(handle: Handle): Edges {
	return {
		left: handle.includes('w'),
		right: handle.includes('e'),
		top: handle.includes('n'),
		bottom: handle.includes('s'),
	};
}

/**
 * Shifts a rectangle so one of its sides lines up with a side of another rectangle of the room.
 *
 * @param rect moved rectangle
 * @param others other rectangles of the room
 * @param threshold magnet distance
 */
export function snapMove(rect: Rect, others: Rect[], threshold = MAGNET): Rect {
	const xs = others.flatMap(r => [r[0], r[0] + r[2]]);
	const ys = others.flatMap(r => [r[1], r[1] + r[3]]);
	const shift = (start: number, end: number, candidates: number[]): number => {
		const a = nearest(start, candidates, threshold);
		const b = nearest(end, candidates, threshold);
		const da = a === undefined ? Infinity : a - start;
		const db = b === undefined ? Infinity : b - end;
		if (da === Infinity && db === Infinity) {
			return 0;
		}
		return Math.abs(da) <= Math.abs(db) ? da : db;
	};
	return clampRect([
		rect[0] + shift(rect[0], rect[0] + rect[2], xs),
		rect[1] + shift(rect[1], rect[1] + rect[3], ys),
		rect[2],
		rect[3],
	]);
}

/** size of a tile made without drawing it */
export const DEFAULT_RECT_SIZE: [number, number] = [100, 64];

/**
 * A free place for a new tile, the first one from the top left that overlaps nothing.
 * Without free room it lies on the top left corner.
 *
 * @param rooms existing rooms
 * @param size width and height
 */
export function freeRect(rooms: RoomConfig[], size: [number, number] = DEFAULT_RECT_SIZE): Rect {
	const [w, h] = size;
	const taken = rooms.flatMap(room => room.rects);
	const overlaps = (x: number, y: number): boolean =>
		taken.some(([rx, ry, rw, rh]) => x < rx + rw && x + w > rx && y < ry + rh && y + h > ry);
	for (let y = 0; y + h <= PLAN_HEIGHT; y += GRID) {
		for (let x = 0; x + w <= PLAN_WIDTH; x += GRID) {
			if (!overlaps(x, y)) {
				return [x, y, w, h];
			}
		}
	}
	return [0, 0, w, h];
}
