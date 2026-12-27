/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Projection screen page after the design: status, up / stop / down and a scene button ("KINOMODUS").
import type { RoomTileConfig } from './floorplan';
import type { PageConfig, SceneValue, ScreenConfig } from './pages';
import { FONT, headerTitle, lettersFor } from './draw';
import { clean, BACK_TAP_WIDTH } from './protocol';
import type { StateValue } from './roompage';
import { t } from './i18n';

/** design coordinates inside the safe area x 20..460, y 64..304 */
const BUTTON_LEFT = 290;
const BUTTON_WIDTH = 170;
const BUTTON_HEIGHT = 51;
const BUTTON_STEP = 59;
/** letters of the scene button, the panel cuts off the rest (380 px wide) */
export const SCENE_TITLE_LETTERS = lettersFor(380, FONT.num24);
export const SCENE_TEXT_LETTERS = lettersFor(380, FONT.small);
const TOP = 64;
const SCENE_TOP = 241;
const SCENE_HEIGHT = 63;
const LEFT = 20;
const WIDTH = 440;
const HEADER_BOTTOM = 60;
const BACK_WIDTH = BACK_TAP_WIDTH;

export const SCREEN_COMMANDS = ['up', 'stop', 'down'] as const;
export type ScreenCommand = (typeof SCREEN_COMMANDS)[number] | 'scene';

export interface ScreenPage {
	title: string;
	/** name of the room in the header */
	chip: string;
	/** OBEN, UNTEN, a position in percent or -- */
	status: string;
	canStop: boolean;
	/** scene button, if it does something */
	scene?: { title: string; text: string };
}

export type ScreenTap = { kind: 'back' } | { kind: 'command'; command: ScreenCommand };

/**
 * Datapoints the page shows.
 *
 * @param config settings of the page
 */
export function screenIds(config: ScreenConfig | undefined): string[] {
	return config?.stateId ? [config.stateId] : [];
}

/**
 * How far down the screen is, 100 = down.
 *
 * @param value value of the status datapoint: true = down, or a position
 * @param invert the datapoint counts the other way round
 */
function downPercent(value: StateValue, invert: boolean | undefined): number | undefined {
	const raw = typeof value === 'boolean' ? (value ? 100 : 0) : typeof value === 'string' ? Number(value) : value;
	if (typeof raw !== 'number' || !Number.isFinite(raw)) {
		return undefined;
	}
	const percent = Math.round(Math.min(100, Math.max(0, raw)));
	return invert ? 100 - percent : percent;
}

/**
 * Status as text.
 *
 * @param value value of the status datapoint
 * @param invert the datapoint counts the other way round
 */
export function screenText(value: StateValue, invert: boolean | undefined): string {
	const down = downPercent(value, invert);
	if (down === undefined) {
		return '--';
	}
	return down === 0 ? t('OBEN') : down === 100 ? t('UNTEN') : `${down}%`;
}

function statusText(config: ScreenConfig | undefined, get: (id: string) => StateValue): string {
	return config?.stateId ? screenText(get(config.stateId), config.invert) : '--';
}

/**
 * Screen tiles that open a page take their datapoint from it, so it is set in one place only.
 *
 * @param tiles tiles of a room or a page
 * @param pages all pages
 */
export function linkScreenTiles(tiles: RoomTileConfig[], pages: PageConfig[]): RoomTileConfig[] {
	return tiles.map(tile => {
		const page = tile.pageId
			? pages.find(entry => entry.id === tile.pageId && entry.type === tile.type)
			: undefined;
		if (page?.type === 'music') {
			return { ...tile, id: page.music?.players?.[0]?.playingId };
		}
		return page ? { ...tile, id: page.screen?.stateId, invert: page.screen?.invert } : tile;
	});
}

/**
 * Content of the page.
 *
 * @param title name of the page
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function buildScreenPage(
	title: string,
	config: ScreenConfig | undefined,
	get: (id: string) => StateValue,
): ScreenPage {
	const hasScene = (config?.scene ?? []).some(entry => entry.id);
	return {
		title,
		chip: config?.room ?? '',
		status: statusText(config, get),
		canStop: !!config?.stopId,
		scene: hasScene ? { title: config?.sceneTitle || t('SZENE'), text: config?.sceneText ?? '' } : undefined,
	};
}

/**
 * Status of the page for the menu and for floor plan tiles.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function screenStatus(
	config: ScreenConfig | undefined,
	get: (id: string) => StateValue,
): { status: string; attention: boolean } {
	return { status: statusText(config, get), attention: false };
}

/**
 * Header of the page, it clears the screen.
 *
 * @param page content of the page
 */
export function screenHeaderMessage(page: ScreenPage): string {
	return `rm~hdr~${clean(headerTitle(page.title))}~${clean(page.chip)}`;
}

/**
 * Everything below the header.
 *
 * @param page content of the page
 */
export function screenMessages(page: ScreenPage): string[] {
	return [
		`sc~st~${t('Status')}~${clean(page.status)}`,
		// labels come along: the HMI has no texts of its own (since HMI 0.4.0)
		`sc~b~0~1~${t('HOCH')}`,
		`sc~b~1~${page.canStop ? 1 : 0}~${t('STOPP')}`,
		`sc~b~2~1~${t('RUNTER')}`,
		page.scene ? `sc~k~${clean(page.scene.title)}~${clean(page.scene.text)}` : 'sc~k~',
	];
}

/**
 * What a tap hits.
 *
 * @param page content of the page
 * @param x design x
 * @param y design y
 */
export function screenTapAt(page: ScreenPage, x: number, y: number): ScreenTap | undefined {
	if (y < HEADER_BOTTOM) {
		return x < BACK_WIDTH ? { kind: 'back' } : undefined;
	}
	if (y >= SCENE_TOP && y < SCENE_TOP + SCENE_HEIGHT) {
		return page.scene && x >= LEFT && x < LEFT + WIDTH ? { kind: 'command', command: 'scene' } : undefined;
	}
	if (x < BUTTON_LEFT || x >= BUTTON_LEFT + BUTTON_WIDTH) {
		return undefined;
	}
	const hit = SCREEN_COMMANDS.findIndex((_, i) => {
		const top = TOP + i * BUTTON_STEP;
		return y >= top && y < top + BUTTON_HEIGHT;
	});
	if (hit < 0 || (SCREEN_COMMANDS[hit] === 'stop' && !page.canStop)) {
		return undefined;
	}
	return { kind: 'command', command: SCREEN_COMMANDS[hit] };
}

/**
 * Datapoints a command writes.
 *
 * @param config settings of the page
 * @param command what to do
 * @param get current value of a datapoint
 */
export function screenWrites(
	config: ScreenConfig | undefined,
	command: ScreenCommand,
	get: (id: string) => StateValue,
): { id: string; value: SceneValue }[] {
	if (command === 'scene') {
		return (config?.scene ?? []).filter(entry => entry.id);
	}
	if (command === 'stop') {
		return config?.stopId ? [{ id: config.stopId, value: true }] : [];
	}
	const own = command === 'up' ? config?.upId : config?.downId;
	if (own) {
		return [{ id: own, value: true }];
	}
	if (!config?.stateId) {
		return [];
	}
	const down = (command === 'down') !== !!config.invert;
	const isNumber = typeof get(config.stateId) === 'number';
	return [{ id: config.stateId, value: isNumber ? (down ? 100 : 0) : down }];
}

/**
 * A scene value from a text field: true, false and numbers become those, anything else stays text.
 *
 * @param text what was typed
 */
export function sceneValue(text: string): SceneValue {
	const trimmed = text.trim();
	if (trimmed === 'true' || trimmed === 'false') {
		return trimmed === 'true';
	}
	return trimmed !== '' && Number.isFinite(Number(trimmed)) ? Number(trimmed) : text;
}
