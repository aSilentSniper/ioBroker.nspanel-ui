/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Shutter page after the design: filter bar with commands for all, below 2 x 2 tiles with the single shutters.
import type { ShuttersConfig } from './pages';
import { FONT, lettersFor } from './draw';
import { clean, BACK_TAP_WIDTH } from './protocol';
import type { StateValue } from './roompage';
import { t } from './i18n';

/** design coordinates inside the safe area x 20..460, y 64..304 */
const LEFT = 20;
const TILE_WIDTH = 216;
const TILE_HEIGHT = 83;
const TILE_GAP = 8;
const BAR_TOP = 64;
const BAR_HEIGHT = 58;
const GRID_TOP = 130;
const CHIP = { left: 27, step: 64, width: 58 };
const BAR_BUTTONS = { left: 297, step: 54, width: 48 };
/** the two buttons of a tile, measured from its left edge */
const TILE_BUTTONS = [114, 164];
const TILE_BUTTON_WIDTH = 44;
const HEADER_BOTTOM = 60;
const BACK_WIDTH = BACK_TAP_WIDTH;
const PAGER_LEFT = 334;

/** shutters on one page of the panel */
export const SHUTTER_TILES = 4;
/** groups in the filter bar, besides ALLE */
export const MAX_SHUTTER_GROUPS = 3;
/** letters of the name in a tile, the panel cuts off the rest (100 px, small font) */
export const SHUTTER_NAME_LETTERS = lettersFor(100, FONT.small);
/** a shutter counts as moving for this long after its position changed */
export const MOVING_MS = 4000;

export const DIRECTION = { none: 0, up: 1, down: 2 } as const;
export type Direction = (typeof DIRECTION)[keyof typeof DIRECTION];
export type ShutterCommand = 'up' | 'down' | 'stop';

/** color of the status text on the panel */
const ROLE = { text: 0, info: 1, muted: 2, accent: 3 } as const;

export interface ShutterItem {
	/** position in the settings */
	index: number;
	name: string;
	group: string;
	/** text below the name */
	text: string;
	role: number;
	moving: Direction;
	/** a stop datapoint exists */
	canStop: boolean;
}

export interface ShuttersPage {
	title: string;
	/** names of the groups in the filter bar */
	groups: string[];
	items: ShutterItem[];
}

/** what the panel shows right now */
export interface ShutterView {
	/** 0 = ALLE, then the groups */
	filter: number;
	page: number;
}

export type ShutterTap =
	| { kind: 'back' }
	| { kind: 'next' }
	| { kind: 'filter'; filter: number }
	| { kind: 'command'; items: number[]; command: ShutterCommand };

function toNumber(value: StateValue): number | undefined {
	const number = typeof value === 'string' ? Number(value) : value;
	return typeof number === 'number' && Number.isFinite(number) ? number : undefined;
}

/**
 * How far a shutter is open, 100 = open, whatever its datapoint counts.
 *
 * @param value value of the position datapoint
 * @param invert the datapoint counts 100 = closed
 */
export function openPercent(value: StateValue, invert: boolean | undefined): number | undefined {
	const number = toNumber(value);
	if (number === undefined) {
		return undefined;
	}
	const percent = Math.round(Math.min(100, Math.max(0, number)));
	return invert ? 100 - percent : percent;
}

/**
 * Direction of a shutter from two positions in a row.
 *
 * @param before position before, in percent open
 * @param now position now
 */
export function directionOf(before: number | undefined, now: number | undefined): Direction {
	if (before === undefined || now === undefined || before === now) {
		return DIRECTION.none;
	}
	return now > before ? DIRECTION.up : DIRECTION.down;
}

/**
 * Datapoints the page shows.
 *
 * @param config settings of the page
 */
export function shutterIds(config: ShuttersConfig | undefined): string[] {
	return (config?.items ?? []).flatMap(item => [item.levelId, item.tiltId ?? '']).filter(id => !!id);
}

function statusOf(open: number | undefined, moving: Direction): { text: string; role: number } {
	if (open === undefined) {
		return { text: '--', role: ROLE.muted };
	}
	if (moving !== DIRECTION.none) {
		return { text: `${open}%`, role: ROLE.accent };
	}
	if (open === 0) {
		return { text: t('ZU'), role: ROLE.muted };
	}
	return { text: `${open}%`, role: open === 100 ? ROLE.text : ROLE.info };
}

/**
 * Content of the page.
 *
 * @param title name of the page
 * @param config settings of the page
 * @param get current value of a datapoint
 * @param moving direction a position datapoint is moving in
 */
export function buildShuttersPage(
	title: string,
	config: ShuttersConfig | undefined,
	get: (id: string) => StateValue,
	moving: (id: string) => Direction = () => DIRECTION.none,
): ShuttersPage {
	const items = (config?.items ?? []).map((item, index): ShutterItem => {
		const direction = moving(item.levelId);
		return {
			index,
			name: item.name,
			group: (item.group ?? '').trim(),
			moving: direction,
			canStop: !!item.stopId,
			...statusOf(openPercent(get(item.levelId), item.invert), direction),
		};
	});
	const groups = [...new Set(items.map(item => item.group).filter(group => group !== ''))];
	return { title, groups: groups.slice(0, MAX_SHUTTER_GROUPS), items };
}

/**
 * Status of the page for the menu and for floor plan tiles.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function shuttersStatus(
	config: ShuttersConfig | undefined,
	get: (id: string) => StateValue,
): { status: string; attention: boolean } {
	const items = config?.items ?? [];
	if (items.length === 0) {
		return { status: t('keine Rollos'), attention: false };
	}
	const open = items.filter(item => (openPercent(get(item.levelId), item.invert) ?? 0) > 0).length;
	return { status: open === 0 ? t('alle zu') : t('%s von %s offen', open, items.length), attention: false };
}

function filtered(page: ShuttersPage, view: ShutterView): ShutterItem[] {
	const group = page.groups[view.filter - 1];
	return group === undefined ? page.items : page.items.filter(item => item.group === group);
}

/**
 * Shutters of the shown filter and page.
 *
 * @param page content of the page
 * @param view what is shown
 * @returns the shutters, and the number of pages and the page, kept in range
 */
export function shownShutters(
	page: ShuttersPage,
	view: ShutterView,
): { items: ShutterItem[]; pages: number; at: number } {
	const all = filtered(page, view);
	const pages = Math.max(1, Math.ceil(all.length / SHUTTER_TILES));
	const at = Math.min(view.page, pages - 1);
	return { items: all.slice(at * SHUTTER_TILES, (at + 1) * SHUTTER_TILES), pages, at };
}

/**
 * The next page of shutters; after the last one the first again.
 *
 * @param page content of the page
 * @param view what is shown
 */
export function nextShutterPage(page: ShuttersPage, view: ShutterView): ShutterView {
	const { pages, at } = shownShutters(page, view);
	return { ...view, page: (at + 1) % pages };
}

/**
 * Header of the page: the title, and with several pages the pager. It clears the screen.
 *
 * @param page content of the page
 * @param view what is shown
 */
export function shuttersHeaderMessage(page: ShuttersPage, view: ShutterView): string {
	const { pages, at } = shownShutters(page, view);
	return `rm~hdr~${clean(page.title)}~${pages > 1 ? `${at + 1} / ${pages}` : ''}`;
}

/**
 * Everything below the header; always the same number of messages, so single tiles can be redrawn.
 *
 * @param page content of the page
 * @param view what is shown
 */
export function shuttersMessages(page: ShuttersPage, view: ShutterView): string[] {
	const filters = [t('ALLE'), ...page.groups].map(name => clean(name.toUpperCase()));
	const { items } = shownShutters(page, view);
	const tiles = Array.from({ length: SHUTTER_TILES }, (_, slot) => {
		const item = items[slot];
		return item
			? `rl~t~${slot}~${clean(item.name)}~${clean(item.text)}~${item.role}~${item.moving}~${item.canStop ? 1 : 0}`
			: `rl~t~${slot}~`;
	});
	return [`rl~bar~${filters.join('|')}~${view.filter}`, ...tiles];
}

/**
 * The shutter at a place, for the long press.
 *
 * @param page content of the page
 * @param view what is shown
 * @param x design x
 * @param y design y
 */
export function shutterAt(page: ShuttersPage, view: ShutterView, x: number, y: number): number | undefined {
	if (y < GRID_TOP) {
		return undefined;
	}
	const column = x < LEFT + TILE_WIDTH + TILE_GAP ? 0 : 1;
	const row = y < GRID_TOP + TILE_HEIGHT + TILE_GAP ? 0 : 1;
	return shownShutters(page, view).items[row * 2 + column]?.index;
}

function inside(x: number, left: number, width: number): boolean {
	return x >= left && x < left + width;
}

/**
 * What a tap hits.
 *
 * @param page content of the page
 * @param view what is shown
 * @param x design x
 * @param y design y
 */
export function shutterTapAt(page: ShuttersPage, view: ShutterView, x: number, y: number): ShutterTap | undefined {
	const { items, pages } = shownShutters(page, view);
	if (y < HEADER_BOTTOM) {
		if (x < BACK_WIDTH) {
			return { kind: 'back' };
		}
		return pages > 1 && x >= PAGER_LEFT ? { kind: 'next' } : undefined;
	}
	if (y >= BAR_TOP && y < BAR_TOP + BAR_HEIGHT) {
		for (let filter = 0; filter <= page.groups.length; filter++) {
			if (inside(x, CHIP.left + filter * CHIP.step, CHIP.width)) {
				return { kind: 'filter', filter };
			}
		}
		const commands: ShutterCommand[] = ['up', 'stop', 'down'];
		const hit = commands.findIndex((_, i) => inside(x, BAR_BUTTONS.left + i * BAR_BUTTONS.step, BAR_BUTTONS.width));
		if (hit < 0) {
			return undefined;
		}
		const all = filtered(page, view);
		const targets = commands[hit] === 'stop' ? all.filter(item => item.canStop) : all;
		return { kind: 'command', items: targets.map(item => item.index), command: commands[hit] };
	}
	if (y < GRID_TOP) {
		return undefined;
	}
	const column = x < LEFT + TILE_WIDTH + TILE_GAP ? 0 : 1;
	const row = y < GRID_TOP + TILE_HEIGHT + TILE_GAP ? 0 : 1;
	const item = items[row * 2 + column];
	if (!item) {
		return undefined;
	}
	const tileLeft = LEFT + column * (TILE_WIDTH + TILE_GAP);
	if (inside(x, tileLeft + TILE_BUTTONS[0], TILE_BUTTON_WIDTH)) {
		return { kind: 'command', items: [item.index], command: 'up' };
	}
	if (inside(x, tileLeft + TILE_BUTTONS[1], TILE_BUTTON_WIDTH)) {
		const stops = item.canStop && item.moving !== DIRECTION.none;
		return { kind: 'command', items: [item.index], command: stops ? 'stop' : 'down' };
	}
	return undefined;
}

/**
 * Datapoints a command writes.
 *
 * @param config settings of the page
 * @param indices shutters in the settings
 * @param command what to do
 */
export function shutterWrites(
	config: ShuttersConfig | undefined,
	indices: number[],
	command: ShutterCommand,
): { id: string; value: number | boolean }[] {
	return indices.flatMap((index): { id: string; value: number | boolean }[] => {
		const item = config?.items?.[index];
		if (!item) {
			return [];
		}
		if (command === 'stop') {
			return item.stopId ? [{ id: item.stopId, value: true }] : [];
		}
		const open = command === 'up';
		return [{ id: item.setId || item.levelId, value: open !== !!item.invert ? 100 : 0 }];
	});
}
