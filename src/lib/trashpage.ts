/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// The garbage collection page, fed by the trashschedule adapter.
// Layout (see the design "Müllabfuhr"): a big card on the left for the bin that goes out today or tomorrow,
// the next dates as rows on the right; without a card the rows use the full width.
import type { Rect } from './floorplan';
import type { TrashConfig } from './pages';
import { fit, FONT, headerTitle, textWidth, type Font } from './draw';
import { BACK_TAP_WIDTH, clean, hexToRgb565 } from './protocol';
import type { StateValue, Write } from './roompage';
import { t } from './i18n';

/** one bin as the trashschedule adapter lists it (type.json) */
interface RawEntry {
	name?: unknown;
	daysLeft?: unknown;
	nextDate?: unknown;
	_completed?: unknown;
	_color?: unknown;
}

export interface TrashRow {
	name: string;
	/** RGB565 */
	color: number;
	daysLeft: number;
	completed: boolean;
	/** "heute", "morgen", "in 3 T" */
	when: string;
	/** "Mo 03.11." */
	date: string;
}

export interface TrashCard {
	/** "HEUTE" or "MORGEN" */
	top: string;
	/** bins going out, joined with " + " */
	title: string;
	/** "Mi 28.10. · bis 06:00 raus" */
	sub: string;
	color: number;
	/** the title is short enough for the big font (longest word up to 7 letters) */
	big: boolean;
	/** text of the button, empty for none */
	button: string;
	/** the trashschedule button that marks the bins as put out */
	action: 'completedToday' | 'completedTomorrow';
}

export interface TrashPage {
	title: string;
	/** today, shown in the chip of the header */
	date: string;
	card?: TrashCard;
	rows: TrashRow[];
}

const DEFAULT_COLOR = '#888888';
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MAX_ROWS = 4;
const MIN_ROWS = 3;
export const DEFAULT_REMIND_FROM = '18:00';
export const DEFAULT_OUT_BY = '06:00';

/** rows start here; a row is 54 high with 6 between */
export const ROW_TOP = 64;
export const ROW_STEP = 60;
export const ROW_HEIGHT = 54;
/** the card and the list start here (x, width) */
export const CARD_RECT: Rect = [20, 64, 192, 240];
export const LIST_WITH_CARD: [number, number] = [220, 240];
export const LIST_FULL: [number, number] = [20, 440];
/** touch area of the button in the card (a little bigger than drawn) */
export const CARD_BUTTON: Rect = [28, 240, 176, 60];

/**
 * Datapoint with the list of the bins.
 *
 * @param config settings of the page
 */
export function trashJsonId(config: TrashConfig | undefined): string {
	return `trashschedule.${config?.instance ?? 0}.type.json`;
}

/**
 * Datapoint of one of the "put out" buttons.
 *
 * @param config settings of the page
 * @param action which button
 */
export function trashActionId(config: TrashConfig | undefined, action: TrashCard['action']): string {
	return `trashschedule.${config?.instance ?? 0}.type.${action}`;
}

/**
 * Describes the days left in short words.
 *
 * @param days days left
 */
export function whenText(days: number): string {
	if (days <= 0) {
		return t('heute');
	}
	return days === 1 ? t('morgen') : t('in %s T', days);
}

const pad = (n: number): string => String(n).padStart(2, '0');

/**
 * "Mo 03.11."
 *
 * @param date day
 */
export function dateText(date: Date): string {
	return `${t(WEEKDAYS[date.getDay()])} ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`;
}

/**
 * Reads the list of the trashschedule adapter.
 *
 * @param value content of type.json
 * @param config settings of the page
 */
export function parseTrashEntries(value: StateValue | undefined, config: TrashConfig | undefined): TrashRow[] {
	let data: unknown;
	try {
		data = typeof value === 'string' ? JSON.parse(value) : undefined;
	} catch {
		data = undefined;
	}
	if (!Array.isArray(data)) {
		return [];
	}
	const wanted = (config?.types ?? []).map(name => name.toLowerCase());
	const rows: TrashRow[] = [];
	for (const entry of data as RawEntry[]) {
		if (typeof entry?.name !== 'string' || typeof entry.daysLeft !== 'number') {
			continue;
		}
		if (wanted.length > 0 && !wanted.includes(entry.name.toLowerCase())) {
			continue;
		}
		const color =
			typeof entry._color === 'string' && /^#[0-9a-f]{6}$/i.test(entry._color) ? entry._color : DEFAULT_COLOR;
		rows.push({
			name: entry.name,
			color: hexToRgb565(color),
			daysLeft: entry.daysLeft,
			completed: entry._completed === true,
			when: whenText(entry.daysLeft),
			date: typeof entry.nextDate === 'number' ? dateText(new Date(entry.nextDate)) : '',
		});
	}
	return rows.sort((a, b) => a.daysLeft - b.daysLeft);
}

/**
 * Is it time to remind of tomorrow's collection?
 *
 * @param now current time
 * @param from "HH:MM" from which on the day before counts
 */
function reminding(now: Date, from: string): boolean {
	const match = /^(\d{1,2}):(\d{2})$/.exec(from);
	const minutes = match ? Number(match[1]) * 60 + Number(match[2]) : 18 * 60;
	return now.getHours() * 60 + now.getMinutes() >= minutes;
}

/**
 * Bins that need to be put out: today's, or tomorrow's from the reminder time on, and not done yet.
 *
 * @param entries all bins, sorted
 * @param config settings of the page
 * @param now current time
 */
function dueEntries(entries: TrashRow[], config: TrashConfig | undefined, now: Date): TrashRow[] {
	const open = entries.filter(entry => !entry.completed);
	const today = open.filter(entry => entry.daysLeft <= 0);
	if (today.length > 0) {
		return today;
	}
	return reminding(now, config?.remindFrom ?? DEFAULT_REMIND_FROM) ? open.filter(entry => entry.daysLeft === 1) : [];
}

/**
 * Everything the garbage page shows.
 *
 * @param config settings of the page
 * @param value content of type.json
 * @param now current time
 */
export function buildTrashPage(config: TrashConfig | undefined, value: StateValue | undefined, now: Date): TrashPage {
	const entries = parseTrashEntries(value, config);
	const due = config?.banner === false ? [] : dueEntries(entries, config, now);
	let card: TrashCard | undefined;
	if (due.length > 0) {
		const today = due[0].daysLeft <= 0;
		card = {
			top: today ? t('HEUTE') : t('MORGEN'),
			title: due
				.map(entry => entry.name)
				.join(' + ')
				.toUpperCase(),
			sub: `${due[0].date} · ${today ? t('heute raus') : t('bis %s raus', config?.outBy ?? DEFAULT_OUT_BY)}`,
			color: due[0].color,
			big: due.every(entry => entry.name.split(/[\s+]+/).every(word => word.length <= 7)),
			button: config?.button === false ? '' : t('Rausgestellt'),
			action: today ? 'completedToday' : 'completedTomorrow',
		};
	}
	const limit = Math.min(MAX_ROWS, Math.max(MIN_ROWS, config?.rows ?? MAX_ROWS));
	const rows = entries.filter(entry => !due.includes(entry)).slice(0, limit);
	return { title: t('MÜLLABFUHR'), date: dateText(now), card, rows };
}

/**
 * Short status for the menu tile, and whether it needs attention.
 *
 * @param config settings of the page
 * @param value content of type.json
 * @param now current time
 */
export function trashStatus(
	config: TrashConfig | undefined,
	value: StateValue | undefined,
	now: Date,
): { status: string; attention: boolean } {
	const entries = parseTrashEntries(value, config);
	const due = config?.banner === false ? [] : dueEntries(entries, config, now);
	if (due.length > 0) {
		return { status: `${due[0].when}: ${due.map(entry => entry.name).join(' + ')}`, attention: true };
	}
	const next = entries.find(entry => !entry.completed);
	return next
		? { status: `${next.when}: ${next.name}`, attention: false }
		: { status: t('keine Daten'), attention: false };
}

/**
 * Datapoints a garbage page needs.
 *
 * @param config settings of the page
 */
export function trashIds(config: TrashConfig | undefined): string[] {
	return [trashJsonId(config)];
}

/**
 * What a tap on the garbage page does.
 *
 * @param page what is shown
 * @param x screen x
 * @param y screen y
 */
export function trashTapAt(page: TrashPage, x: number, y: number): 'back' | 'done' | undefined {
	if (x < BACK_TAP_WIDTH && y < 60) {
		return 'back';
	}
	const [bx, by, bw, bh] = CARD_BUTTON;
	if (page.card?.button && x >= bx && x < bx + bw && y >= by && y < by + bh) {
		return 'done';
	}
	return undefined;
}

/**
 * Datapoint changes caused by the "put out" button.
 *
 * @param config settings of the page
 * @param page what is shown
 */
export function trashDoneWrites(config: TrashConfig | undefined, page: TrashPage): Write[] {
	return page.card ? [{ id: trashActionId(config, page.card.action), value: true }] : [];
}

/**
 * Header message (same as the tile pages, with today's date in the chip).
 *
 * @param page what is shown
 */
export function trashHeaderMessage(page: TrashPage): string {
	return `rm~hdr~${clean(headerTitle(page.title))}~${clean(page.date)}`;
}

/** the name of a row as it fits beside "when": as wide as possible, smaller font before it gets shortened */
export interface RowName {
	text: string;
	font: Font;
	width: number;
}

/**
 * Name of a row: up to the "when" text on the right, in the normal font, else the small one, else shortened.
 *
 * @param name name of the bin
 * @param when "heute", "in 3 T" …
 * @param width width of the row
 */
export function rowName(name: string, when: string, width: number): RowName {
	// "when" is right-aligned in Barlow 32 within the last 118 px of the row (HMI ls~r)
	const whenWidth = Math.min(108, textWidth(when, FONT.num32));
	const available = width - 20 - 10 - whenWidth - 6;
	const font = textWidth(name, FONT.text) <= available ? FONT.text : FONT.small;
	return { text: fit(name, available, font), font, width: available };
}

/**
 * Messages that draw the card and the rows below the header.
 *
 * @param page what is shown
 */
export function trashMessages(page: TrashPage): string[] {
	const messages: string[] = ['fp~clr'];
	if (page.card) {
		const { top, title, sub, color, button, big } = page.card;
		messages.push(`ls~c~${color}~${clean(top)}~${clean(title)}~${clean(sub)}~${clean(button)}~${big ? 1 : 0}`);
	}
	if (page.rows.length === 0 && !page.card) {
		messages.push(`ls~e~${t('Keine Termine gefunden')}`);
	}
	const [x, w] = page.card ? LIST_WITH_CARD : LIST_FULL;
	const big = page.card ? 0 : 1;
	page.rows.forEach((row, i) => {
		const when = row.completed ? t('erledigt') : row.when;
		// name width and font since HMI 0.5.0; older ones ignore the last two fields
		const name = rowName(row.name, when, w);
		messages.push(
			`ls~r~${x}~${ROW_TOP + i * ROW_STEP}~${w}~${row.color}~${clean(name.text)}~${clean(row.date)}~${clean(when)}~${big}~${name.width}~${name.font}`,
		);
	});
	return messages;
}
