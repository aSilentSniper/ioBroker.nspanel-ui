// Schedule page: switching times the adapter runs itself; they can be changed on the panel.
import { ALIGN, AREA, Canvas, clamp, FONT, type DrawnPage, type StateValue, type Theme, type Write } from './draw';
import type { ScheduleConfig, ScheduleItem } from './pages';
import { sceneValue } from './screenpage';
import { t } from './i18n';

const ROWS = 4;
const ROW = { step: 60, height: 54 };
const SWITCH = { x: 384, width: 68 };
const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const DAY_LABELS = {
	get all(): string {
		return t('Täglich');
	},
	get work(): string {
		return t('Mo bis Fr');
	},
	get weekend(): string {
		return t('Sa und So');
	},
};
const WORK_DAYS = [0, 1, 2, 3, 4];
const STEP_MINUTES = 15;
const MINUTES_OF_DAY = 1440;

/** changes made on the panel, by page id and row */
export type ScheduleChanges = Record<string, Record<number, Partial<ScheduleItem>>>;

/**
 * Reads the changes made on the panel.
 *
 * @param value value of the datapoint
 */
export function parseScheduleChanges(value: StateValue | undefined): ScheduleChanges {
	try {
		const data: unknown = JSON.parse(String(value ?? '{}'));
		return data && typeof data === 'object' ? (data as ScheduleChanges) : {};
	} catch {
		return {};
	}
}

/**
 * Switching times of a page with what was changed on the panel.
 *
 * @param id page id
 * @param config settings of the page
 * @param changes changes made on the panel
 */
export function scheduleItems(
	id: string,
	config: ScheduleConfig | undefined,
	changes: ScheduleChanges,
): ScheduleItem[] {
	return (config?.items ?? []).map((item, index) => ({ ...item, ...changes[id]?.[index] }));
}

function daysText(days: number[] | undefined): string {
	const list = [...(days ?? [])].sort();
	if (list.length === 0 || list.length === DAY_NAMES.length) {
		return DAY_LABELS.all;
	}
	if (list.join() === WORK_DAYS.join()) {
		return DAY_LABELS.work;
	}
	return list.join() === '5,6' ? DAY_LABELS.weekend : list.map(day => t(DAY_NAMES[day])).join(' ');
}

/**
 * Status of the page for the menu and for floor plan tiles.
 *
 * @param items the switching times
 * @param now current time
 */
export function scheduleStatus(items: ScheduleItem[], now: Date): { status: string; attention: boolean } {
	const minutes = now.getHours() * 60 + now.getMinutes();
	const next = items
		.filter(item => item.active !== false)
		.map(item => {
			const [hours, mins] = item.time.split(':').map(Number);
			return { time: item.time, at: (hours * 60 + mins - minutes + MINUTES_OF_DAY) % MINUTES_OF_DAY };
		})
		.sort((a, b) => a.at - b.at)[0];
	return { status: next ? t('nächste %s', next.time) : t('keine aktiv'), attention: false };
}

/**
 * The page.
 *
 * @param theme colors of the panel
 * @param title name of the page
 * @param items the switching times
 * @param page shown page of the list
 */
export function buildSchedulePage(theme: Theme, title: string, items: ScheduleItem[], page: number): DrawnPage {
	const canvas = new Canvas(theme);
	const pages = Math.max(1, Math.ceil(items.length / ROWS));
	const at = Math.min(page, pages - 1);
	const shown = items.slice(at * ROWS, (at + 1) * ROWS);
	if (shown.length === 0) {
		canvas.text(40, 160, 400, 40, t('Keine Schaltzeiten eingerichtet'), {
			color: theme.muted,
			bg: theme.bg,
			align: ALIGN.center,
		});
	}
	shown.forEach((item, i) => {
		const index = at * ROWS + i;
		const y = AREA.top + i * ROW.step;
		const on = item.active !== false;
		canvas.part().box(AREA.left, y, AREA.width, ROW.height);
		canvas.text(32, y + 4, 92, 46, item.time, { font: FONT.num32, color: on ? theme.text : theme.muted });
		canvas.text(130, y + 4, 244, 26, item.name, { color: on ? theme.text : theme.muted });
		canvas.text(130, y + 30, 244, 20, daysText(item.days), { font: FONT.small, color: theme.muted });
		canvas.hit(AREA.left, y, SWITCH.x - AREA.left, ROW.height, `row:${index}`);
		canvas.button(SWITCH.x, y + 8, SWITCH.width, ROW.height - 16, on ? t('AN') : t('AUS'), `switch:${index}`, on);
	});
	if (pages > 1) {
		canvas.hit(330, 0, 150, 60, 'next');
	}
	return canvas.build(title, pages > 1 ? `${at + 1} / ${pages}` : '');
}

/**
 * Detail of one switching time: the time and the days.
 *
 * @param theme colors of the panel
 * @param item the switching time
 */
export function buildScheduleDetail(theme: Theme, item: ScheduleItem): DrawnPage {
	const canvas = new Canvas(theme);
	canvas.box(AREA.left, 64, AREA.width, 120);
	canvas.text(160, 92, 160, 64, item.time, { font: FONT.num48, align: ALIGN.center });
	canvas.part();
	[t('-1 H'), '-15', '+15', t('+1 H')].forEach((label, i) => {
		const x = i < 2 ? AREA.left + i * 72 : 316 + (i - 2) * 72;
		canvas.button(x, 94, 64, 60, label, `time:${i}`, false, FONT.small);
	});
	const days = item.days ?? [];
	const all = days.length === 0;
	DAY_NAMES.forEach((name, day) => {
		canvas.part();
		canvas.button(AREA.left + day * 63, 192, 62, 52, t(name), `day:${day}`, all || days.includes(day));
	});
	canvas.part();
	canvas.button(
		AREA.left,
		252,
		AREA.width,
		52,
		item.active === false ? t('AUS') : t('AN'),
		'toggle',
		item.active !== false,
	);
	return canvas.build(item.name);
}

function shiftTime(time: string, minutes: number): string {
	const [hours, mins] = time.split(':').map(Number);
	const total = (hours * 60 + mins + minutes + MINUTES_OF_DAY) % MINUTES_OF_DAY;
	return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * What a tap on the detail changes.
 *
 * @param item the switching time
 * @param action what was tapped
 */
export function scheduleChange(item: ScheduleItem, action: string): Partial<ScheduleItem> {
	const time = /^time:(\d)$/.exec(action);
	if (time) {
		const shift = [-60, -STEP_MINUTES, STEP_MINUTES, 60][clamp(Number(time[1]), 0, 3)];
		return { time: shiftTime(item.time, shift) };
	}
	const day = /^day:(\d)$/.exec(action);
	if (day) {
		const number = Number(day[1]);
		const days = item.days?.length ? item.days : DAY_NAMES.map((_, i) => i);
		const next = days.includes(number) ? days.filter(entry => entry !== number) : [...days, number];
		// no day at all would be the same as every day
		return next.length > 0 ? { days: [...next].sort() } : {};
	}
	return action === 'toggle' ? { active: item.active === false } : {};
}

/**
 * Datapoints that are due at this minute.
 *
 * @param items the switching times
 * @param now current time
 */
export function dueWrites(items: ScheduleItem[], now: Date): Write[] {
	const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
	// the days count from Monday, Date from Sunday
	const day = (now.getDay() + 6) % 7;
	return items
		.filter(item => item.active !== false && item.time === time && !!item.id)
		.filter(item => !item.days?.length || item.days.includes(day))
		.map(item => ({ id: item.id, value: sceneValue(String(item.value ?? 'true')) }));
}
