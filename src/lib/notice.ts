/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Notices that lie over everything until somebody confirms them: from scripts (datapoint) or from rules in the settings.
import { AREA, Canvas, FONT, numberOf, wrap, type DrawnPage, type StateValue, type Theme } from './draw';
import { t } from './i18n';

export const NOTICE_LEVELS = ['info', 'warn', 'alarm'] as const;
export type NoticeLevel = (typeof NOTICE_LEVELS)[number];

export interface Notice {
	title: string;
	text: string;
	level: NoticeLevel;
	/** beeps of the panel */
	beep: number;
	/** seconds until it goes away by itself, 0 = stays */
	timeout: number;
}

export interface NoticeRule {
	id: string;
	/** when it fires: true, false or a comparison with value */
	when: 'true' | 'false' | 'above' | 'below' | 'equal';
	value?: string;
	title: string;
	text?: string;
	level?: NoticeLevel;
	beep?: number;
}

/** letters of a line and lines of the text */
const TEXT = { letters: 34, lines: 4, top: 80, step: 30 };
const CARD_HEIGHT = 168;
const LEVEL_ORDER: Record<NoticeLevel, number> = { info: 0, warn: 1, alarm: 2 };
/** more beeps only annoy */
export const MAX_BEEPS = 9;

/**
 * @param value beeps as given
 */
function beeps(value: unknown): number {
	return Math.min(MAX_BEEPS, Math.max(0, Math.round(Number(value)) || 0));
}

/**
 * Reads what a script wrote: plain text or JSON.
 *
 * @param value value of the datapoint
 */
export function parseNotice(value: StateValue | undefined): Notice | undefined {
	if (typeof value !== 'string' || value.trim() === '') {
		return undefined;
	}
	let data: Partial<Notice> = { text: value };
	if (value.trim().startsWith('{')) {
		try {
			data = JSON.parse(value) as Partial<Notice>;
		} catch {
			// not JSON: the text itself is the message
		}
	}
	return {
		title: String(data.title ?? t('HINWEIS')),
		text: String(data.text ?? ''),
		level: NOTICE_LEVELS.includes(data.level as NoticeLevel) ? (data.level as NoticeLevel) : 'info',
		beep: beeps(data.beep),
		timeout: Math.max(0, Number(data.timeout) || 0),
	};
}

/**
 * Sorts a new notice into the waiting ones: the most important first, otherwise in order of arrival.
 *
 * @param queue waiting notices
 * @param notice the new one
 */
export function enqueueNotice(queue: Notice[], notice: Notice): Notice[] {
	if (queue.some(entry => entry.title === notice.title && entry.text === notice.text)) {
		return queue;
	}
	const at = queue.findIndex(entry => LEVEL_ORDER[entry.level] < LEVEL_ORDER[notice.level]);
	return at < 0 ? [...queue, notice] : [...queue.slice(0, at), notice, ...queue.slice(at)];
}

/**
 * Does the rule fire for this value?
 *
 * @param rule the rule
 * @param value value of the datapoint
 */
export function ruleMatches(rule: NoticeRule, value: StateValue | undefined): boolean {
	const limit = numberOf(rule.value);
	const number = numberOf(value);
	switch (rule.when) {
		case 'true':
			return value === true;
		case 'false':
			return value === false;
		case 'above':
			return number !== undefined && limit !== undefined && number > limit;
		case 'below':
			return number !== undefined && limit !== undefined && number < limit;
		default:
			return value !== null && value !== undefined && String(value) === String(rule.value ?? '');
	}
}

/**
 * Reads the rules of the settings.
 *
 * @param value the setting
 */
export function parseRules(value: unknown): NoticeRule[] {
	return Array.isArray(value) ? (value as NoticeRule[]).filter(rule => !!rule?.id && !!rule.title) : [];
}

/**
 * The notice from a rule.
 *
 * @param rule the rule
 */
export function ruleNotice(rule: NoticeRule): Notice {
	return {
		title: rule.title,
		text: rule.text ?? '',
		level: rule.level ?? 'info',
		beep: beeps(rule.beep),
		timeout: 0,
	};
}

/**
 * The page.
 *
 * @param theme colors of the panel
 * @param notice what it says
 * @param waiting how many more wait behind it
 */
export function buildNoticePage(theme: Theme, notice: Notice, waiting: number): DrawnPage {
	const canvas = new Canvas(theme);
	const color = notice.level === 'alarm' ? theme.alarm : theme.tile;
	canvas.box(AREA.left, AREA.top, AREA.width, CARD_HEIGHT, color);
	if (notice.level === 'warn') {
		canvas.fill(AREA.left, AREA.top + 14, 8, CARD_HEIGHT - 28, theme.warn);
	}
	wrap(notice.text, TEXT.letters, TEXT.lines).forEach((line, i) => {
		canvas.text(40, TEXT.top + i * TEXT.step, 400, 28, line, { font: FONT.text, color: theme.text, bg: color });
	});
	canvas.button(AREA.left, 240, AREA.width, 64, 'OK', 'ok', true, FONT.num32);
	return canvas.build(notice.title, waiting > 0 ? `+ ${waiting}` : '');
}
