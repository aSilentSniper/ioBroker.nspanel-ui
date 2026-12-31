/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// The departure board, fed by the adapters dbtimetables (Deutsche Bahn) or public-transport (HAFAS, EFA, ...).
import type { DeparturesConfig } from './pages';
import { clean, DEFAULT_THEME, hexToRgb565 } from './protocol';
import type { StateValue } from './roompage';
import { ALIGN, Canvas, fit, FONT, fontFor, HEADER_TITLE, headerTitle, textWidth, themeOf, type Font } from './draw';
import { language, t } from './i18n';

export interface DepartureRow {
	/** line as shown in the badge, e.g. "RE 5" */
	line: string;
	direction: string;
	/** RGB565 color of the badge */
	color: number;
	/** minutes until the departure, 0 = now */
	minutes: number;
	/** delay in minutes, 0 = none */
	delay: number;
	cancelled: boolean;
	/** "Gleis 2 · 17:05" or "Fällt aus" */
	sub: string;
	/** text on the right: "6 min", "jetzt" or the time when it is far away */
	when: string;
}

export interface DeparturesPage {
	title: string;
	/** "ab Hauptbahnhof" for the chip in the header */
	chip: string;
	rows: DepartureRow[];
}

/** what a departure looks like after reading, whatever adapter it came from */
interface Reading {
	line: string;
	direction: string;
	product: string;
	planned: number | undefined;
	actual: number | undefined;
	delaySeconds: number | undefined;
	platform: string;
	cancelled: boolean;
}

export const SOURCES = ['dbtimetables', 'public-transport'] as const;
export const DEFAULT_ROWS = 4;
const MIN_ROWS = 3;
const MAX_ROWS = 4;
/** rows are laid out like on the garbage page */
export const ROW_TOP = 64;
export const ROW_STEP = 60;
const FAR_MINUTES = 100;
const DEFAULT_COLOR = '#5A6270';
/** the destination of a row in design coordinates, and the line through it when the trip is cancelled */
const DESTINATION_LEFT = 102;
const DESTINATION_WIDTH = 206;
const STRIKE_TOP = 17;
const STRIKE_HEIGHT = 2;

/**
 * Badge colors by product, see the design: regional red, S-Bahn green. The HMI writes the line in light letters,
 * so every color keeps at least 4.5:1 against them (tram: amber darkened from #D97706).
 */
const COLORS: [RegExp, string][] = [
	[/^(S\d*|suburban)\b/i, '#00764A'],
	[/^(RE|RB|IRE|RS|regional|regionalExpress)/i, '#C8102E'],
	[/^(U\d*|subway)\b/i, '#0067B1'],
	[/^(ICE|IC|EC|TGV|nationalExpress|national)/i, '#5A6270'],
	[/^(bus|BUS)/i, '#7B2D8E'],
	[/^(tram|STR|str)/i, '#B45309'],
];

/**
 * Datapoint with the departure list.
 *
 * @param config settings of the page
 */
export function departuresId(config: DeparturesConfig | undefined): string {
	if (config?.stateId) {
		return config.stateId;
	}
	const instance = config?.instance ?? 0;
	const station = config?.station ?? '0';
	return config?.source === 'public-transport'
		? `public-transport.${instance}.Stations.${station}.json`
		: `dbtimetables.${instance}.DepartureTimetable${station}.JSON`;
}

export type DepartureSource = NonNullable<DeparturesConfig['source']>;

/** letters of the name of the stop that fit in the header */
export const LABEL_LENGTH = 24;

/** a stop that is set up in one of the adapters */
export interface DepartureStop {
	instance: number;
	station: string;
	name: string;
}

/** objects the adapters create for every stop */
export const DEPARTURE_STOPS: Record<DepartureSource, { pattern: string; type: 'folder' | 'channel'; id: RegExp }> = {
	dbtimetables: {
		pattern: 'dbtimetables.*.DepartureTimetable*',
		type: 'channel',
		id: /^dbtimetables\.(\d+)\.DepartureTimetable(\d+)$/,
	},
	'public-transport': {
		pattern: 'public-transport.*.Stations.*',
		type: 'folder',
		// everything after Stations; the departures of a stop lie one level deeper
		id: /^public-transport\.(\d+)\.Stations\.([^.]+)$/,
	},
};

/**
 * The stops of an adapter, sorted by name.
 *
 * @param source the adapter
 * @param objects its objects
 */
export function departureStops(
	source: DepartureSource,
	objects: Record<string, { common?: { name?: unknown } } | null | undefined>,
): DepartureStop[] {
	return Object.entries(objects)
		.flatMap(([id, object]) => {
			const match = DEPARTURE_STOPS[source].id.exec(id);
			if (!match) {
				return [];
			}
			const given = object?.common?.name;
			const names = (typeof given === 'object' && given ? given : {}) as Record<string, unknown>;
			const name = text(typeof given === 'string' ? given : (names[language()] ?? names.en ?? names.de))
				// dbtimetables: "Departure Timetable #0 - name of the stop"
				.replace(/^Departure Timetable #\d+( - )?/, '')
				.trim();
			return [{ instance: Number(match[1]), station: match[2], name: name || match[2] }];
		})
		.sort((a, b) => a.name.localeCompare(b.name) || a.instance - b.instance);
}

function text(value: unknown): string {
	return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

function time(value: unknown): number | undefined {
	if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
		return value;
	}
	if (typeof value === 'string' && value !== '') {
		const ms = Date.parse(value);
		return Number.isNaN(ms) ? undefined : ms;
	}
	return undefined;
}

/**
 * Reads one entry of the list. Understands the dbtimetables format (line, destination, plannedTime, actualTime,
 * delayMinutes, platform, cancelled, category) and the HAFAS format of public-transport (line.name, direction,
 * plannedWhen, when, delay in seconds, platform, cancelled, line.product).
 *
 * @param entry one entry of the JSON list
 */
function readEntry(entry: Record<string, unknown>): Reading | undefined {
	const line = entry.line;
	const lineObject = line && typeof line === 'object' ? (line as Record<string, unknown>) : undefined;
	const name = lineObject ? text(lineObject.name) : text(line) || text(entry.Name) || text(entry.name);
	if (name === '') {
		return undefined;
	}
	const delayMinutes = typeof entry.delayMinutes === 'number' ? entry.delayMinutes : undefined;
	return {
		line: name,
		direction: text(entry.direction) || text(entry.destination) || text(entry.Direction),
		product: (lineObject ? text(lineObject.product) || text(lineObject.mode) : '') || text(entry.category) || name,
		planned: time(entry.plannedWhen ?? entry.plannedTime ?? entry.DeparturePlanned),
		actual: time(entry.when ?? entry.actualTime ?? entry.Departure),
		delaySeconds:
			typeof entry.delay === 'number' ? entry.delay : delayMinutes !== undefined ? delayMinutes * 60 : undefined,
		platform: text(entry.platform) || text(entry.Platform),
		cancelled: entry.cancelled === true || entry.Cancelled === true,
	};
}

/**
 * Badge color for a product or line name.
 *
 * @param product category, product key or line name
 * @param line
 */
export function productColor(product: string, line = ''): number {
	// the product first, then the line name ("S5", "RE 5") when the product is missing or unknown
	const match = COLORS.find(([pattern]) => pattern.test(product)) ?? COLORS.find(([pattern]) => pattern.test(line));
	return hexToRgb565(match ? match[1] : DEFAULT_COLOR);
}

const pad = (n: number): string => String(n).padStart(2, '0');

function clock(ms: number): string {
	const date = new Date(ms);
	return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Departures from the JSON of the adapter, the next ones first.
 *
 * @param value content of the JSON datapoint
 * @param now current time
 */
export function parseDepartures(value: StateValue | undefined, now: Date): DepartureRow[] {
	let data: unknown;
	try {
		data = typeof value === 'string' && value !== '' ? JSON.parse(value) : undefined;
	} catch {
		data = undefined;
	}
	if (!Array.isArray(data)) {
		return [];
	}
	const rows: { at: number; row: DepartureRow }[] = [];
	for (const entry of data as unknown[]) {
		const reading = entry && typeof entry === 'object' ? readEntry(entry as Record<string, unknown>) : undefined;
		const planned = reading?.planned ?? reading?.actual;
		if (!reading || planned === undefined) {
			continue;
		}
		const actual = reading.actual ?? planned + (reading.delaySeconds ?? 0) * 1000;
		const delay = Math.max(0, Math.round((actual - planned) / 60_000));
		const minutes = Math.max(0, Math.ceil((actual - now.getTime()) / 60_000));
		if (actual < now.getTime() - 60_000) {
			continue;
		}
		const platform = reading.platform === '' ? '' : t('Gleis %s · ', reading.platform);
		rows.push({
			at: actual,
			row: {
				line: reading.line,
				direction: reading.direction,
				color: productColor(reading.product, reading.line),
				minutes,
				delay,
				cancelled: reading.cancelled,
				sub: reading.cancelled ? t('Fällt aus') : `${platform}${clock(actual)}`,
				when: minutes === 0 ? 'jetzt' : minutes >= FAR_MINUTES ? clock(actual) : `${minutes} min`,
			},
		});
	}
	return rows.sort((a, b) => a.at - b.at).map(entry => entry.row);
}

/**
 * Everything the departure page shows.
 *
 * @param config settings of the page
 * @param value content of the JSON datapoint
 * @param now current time
 */
export function buildDeparturesPage(
	config: DeparturesConfig | undefined,
	value: StateValue | undefined,
	now: Date,
): DeparturesPage {
	const limit = Math.min(MAX_ROWS, Math.max(MIN_ROWS, config?.rows ?? DEFAULT_ROWS));
	const label = (config?.label ?? '').trim();
	return {
		title: t('ABFAHRTEN'),
		chip: label === '' ? '' : t('ab %s', label),
		rows: parseDepartures(value, now).slice(0, limit),
	};
}

/**
 * Short status for the menu and floor plan tiles, e.g. "S 1 in 6 min".
 *
 * @param config settings of the page
 * @param value content of the JSON datapoint
 * @param now current time
 */
export function departuresStatus(
	config: DeparturesConfig | undefined,
	value: StateValue | undefined,
	now: Date,
): { status: string; attention: boolean } {
	const next = parseDepartures(value, now).find(row => !row.cancelled);
	if (!next) {
		return { status: t('keine Abfahrt'), attention: false };
	}
	return {
		status: `${next.line} ${next.minutes === 0 ? t('jetzt') : next.when.includes(':') ? t('um %s', next.when) : t('in %s', next.when)}`,
		attention: false,
	};
}

/** the chip of the header, right end and usual width */
const CHIP = { right: 460, y: 16, w: 126, h: 30, padding: 12 } as const;

/**
 * Place of the name of the stop when it is too long for the usual chip: it grows to the left up to the title.
 *
 * @param page what is shown
 */
export function wideChip(page: DeparturesPage): { x: number; w: number; font: Font; text: string } | undefined {
	if (textWidth(page.chip, FONT.body) + 8 <= CHIP.w) {
		return undefined;
	}
	const title = textWidth(headerTitle(page.title), FONT.num32);
	const room = CHIP.right - (HEADER_TITLE.left + title + CHIP.padding) - 2 * CHIP.padding;
	const font = fontFor(page.chip, room, [FONT.body, FONT.text, FONT.small]);
	const text = fit(page.chip, room, font);
	const w = Math.max(CHIP.w, Math.ceil(textWidth(text, font)) + 2 * CHIP.padding);
	return { x: CHIP.right - w, w, font, text };
}

function chipMessages(page: DeparturesPage): string[] {
	const chip = wideChip(page);
	if (!chip) {
		return [];
	}
	const { x, w, font, text: label } = chip;
	return new Canvas(themeOf(DEFAULT_THEME.accent))
		.box(x, CHIP.y, w, CHIP.h, undefined, 9)
		.text(x + 4, CHIP.y, w - 8, CHIP.h, label, { font, align: ALIGN.center })
		.build('')
		.groups.flat();
}

/**
 * Header message (same as the other pages).
 *
 * @param page what is shown
 */
export function departuresHeaderMessage(page: DeparturesPage): string {
	// a wide chip is part of the content, the panel only draws the usual one
	return `rm~hdr~${clean(headerTitle(page.title))}~${wideChip(page) ? '' : clean(page.chip)}`;
}

/** place of the minutes in a row message, everything else stays when only the time runs on */
const WHEN_FIELD = 8;

/**
 * A smaller message when only the minutes of a row changed: the row stays, only the cell is drawn again.
 *
 * @param before message of the row so far
 * @param after new message of the row
 */
export function departureChange(before: string, after: string): string | undefined {
	const [old, next] = [before.split('~'), after.split('~')];
	if (old[1] !== 'r' || next[1] !== 'r' || old.length !== next.length) {
		return undefined;
	}
	const same = next.every((field, i) => i === WHEN_FIELD || field === old[i]);
	return same ? `ab~w~${next[2]}~${next[WHEN_FIELD]}~${next[next.length - 1]}` : undefined;
}

/**
 * Width of a destination on the panel.
 *
 * @param text the destination
 */
export function destinationWidth(text: string): number {
	return Math.min(DESTINATION_WIDTH, textWidth(clean(text), FONT.text));
}

/**
 * The line through the destination of a cancelled trip; the panel has no crossed out text.
 *
 * @param direction the destination
 * @param y top of the row
 */
function strikeMessage(direction: string, y: number): string {
	const color = hexToRgb565(DEFAULT_THEME.muted);
	return `dr~f~${DESTINATION_LEFT}~${y + STRIKE_TOP}~${destinationWidth(direction)}~${STRIKE_HEIGHT}~${color}`;
}

/**
 * Messages that draw the rows.
 *
 * @param page what is shown
 */
export function departuresMessages(page: DeparturesPage): string[] {
	if (page.rows.length === 0) {
		return ['fp~clr', ...chipMessages(page), `ab~e~${t('Keine Abfahrten')}`];
	}
	const rows = page.rows.flatMap((row, i) => {
		const y = ROW_TOP + i * ROW_STEP;
		const message = `ab~r~${y}~${row.color}~${clean(row.line)}~${clean(row.direction)}~${clean(row.sub)}~${row.delay > 0 ? `+${row.delay}` : ''}~${clean(row.when)}~${row.cancelled ? 1 : 0}`;
		return row.cancelled ? [message, strikeMessage(row.direction, y)] : [message];
	});
	return ['fp~clr', ...chipMessages(page), ...rows];
}
