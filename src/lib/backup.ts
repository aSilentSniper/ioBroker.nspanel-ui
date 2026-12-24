/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Backup of the settings as a file: everything that was set up, without the connection, passwords and the PIN.
// What is imported is checked completely before a single setting changes.
import { parseRooms } from './floorplan';
import { parsePages } from './pages';
import { GROUP_NAMES, PANEL_GROUPS, panelsOf, SEASON_KEYS, type Native } from './panelconfig';
import { t } from './i18n';

const FORMAT = 'nspanel-ui-backup';
const VERSION = 1;
const BACKUP_KEYS: string[] = [
	'panels',
	'panelLanguage',
	...SEASON_KEYS,
	...GROUP_NAMES.flatMap(group => [...PANEL_GROUPS[group].keys]),
];
const NUMBER_KEYS = ['saverTimeout', 'homeAfter', 'dimActive', 'dimSaver', 'nightWake', 'nightDim', 'weatherInstance'];
const LIST_KEYS = {
	get floors(): string {
		return t('Etagen');
	},
	get noticeRules(): string {
		return t('Meldungen');
	},
	get weatherDays(): string {
		return t('Wetter');
	},
	get seasonSkipped(): string {
		return t('Jahreszeiten');
	},
};

export interface ParsedBackup {
	/** settings to take over, only when everything is fine */
	settings?: Native;
	/** what is in it, for the question before the import */
	summary?: string;
	error?: string;
}

/**
 * Pages without the passwords that older versions kept in them.
 *
 * @param pages JSON text of the pages
 */
function withoutPasswords(pages: unknown): unknown {
	if (typeof pages !== 'string' || pages.trim() === '') {
		return pages;
	}
	const { pages: list, error } = parsePages(pages);
	if (error) {
		return pages;
	}
	const clean = list.map(page =>
		page.network ? { ...page, network: { ...page.network, password: undefined } } : page,
	);
	return JSON.stringify(clean);
}

/**
 * The backup file.
 *
 * @param native adapter settings
 */
export function buildBackup(native: Native): string {
	const settings: Native = {};
	for (const key of BACKUP_KEYS) {
		if (native[key] !== undefined) {
			settings[key] = native[key];
		}
	}
	if (settings.pages !== undefined) {
		settings.pages = withoutPasswords(settings.pages);
	}
	settings.panels = panelsOf(native).map(panel =>
		panel.own.pages
			? { ...panel, own: { ...panel.own, pages: { pages: withoutPasswords(panel.own.pages.pages) } } }
			: panel,
	);
	return JSON.stringify({ format: FORMAT, version: VERSION, settings }, null, '\t');
}

function plural(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

/**
 * Problem with the floor plan and the pages of a part of the settings.
 *
 * @param settings the settings or the own settings of a panel
 * @param prefix says where the problem is
 */
function contentProblem(settings: Native, prefix: string): string | undefined {
	if (settings.rooms !== undefined) {
		const { error } = parseRooms(String(settings.rooms));
		if (error) {
			return `${prefix}Grundriss: ${error}`;
		}
	}
	if (settings.pages !== undefined) {
		const { error } = parsePages(String(settings.pages));
		if (error) {
			return `${prefix}Seiten: ${error}`;
		}
	}
	return undefined;
}

function settingsProblem(settings: Native): string | undefined {
	for (const [key, label] of Object.entries(LIST_KEYS)) {
		if (settings[key] !== undefined && !Array.isArray(settings[key])) {
			return t('%s: Liste erwartet.', label);
		}
	}
	const number = NUMBER_KEYS.find(key => settings[key] !== undefined && !Number.isFinite(settings[key]));
	if (number) {
		return t('%s: Zahl erwartet.', number);
	}
	const panels: unknown = settings.panels;
	if (panels === undefined) {
		return contentProblem(settings, '');
	}
	if (!Array.isArray(panels)) {
		return t('Panels: Liste erwartet.');
	}
	for (const panel of panels as Native[]) {
		if (typeof panel?.id !== 'string' || panel.id === '') {
			return t('Panels: Jedes Panel braucht eine ID.');
		}
		for (const own of Object.values((panel.own ?? {}) as Record<string, Native>)) {
			const problem = contentProblem(own, `${String(panel.name ?? panel.id)}, `);
			if (problem) {
				return problem;
			}
		}
	}
	return contentProblem(settings, '');
}

function summaryOf(settings: Native): string {
	const parts: string[] = [];
	if (typeof settings.rooms === 'string' && settings.rooms.trim() !== '') {
		parts.push(plural(parseRooms(settings.rooms).rooms.length, t('Kachel'), t('Kacheln')));
	}
	if (typeof settings.pages === 'string' && settings.pages.trim() !== '') {
		parts.push(plural(parsePages(settings.pages).pages.length, t('Seite'), t('Seiten')));
	}
	if (Array.isArray(settings.panels)) {
		parts.push(plural(settings.panels.length, t('Panel'), t('Panels')));
	}
	return parts.join(', ');
}

/**
 * Reads and checks a backup. Also takes the list of rooms the export of older versions wrote.
 *
 * @param text content of the file
 */
export function parseBackup(text: string): ParsedBackup {
	if (text.trim() === '') {
		return { error: t('Noch nichts zum Prüfen.') };
	}
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch (error) {
		return { error: t('Kein gültiges JSON: %s', (error as Error).message) };
	}
	let settings: Native = {};
	if (Array.isArray(data)) {
		settings = { rooms: text };
	} else {
		const backup = data as { format?: unknown; version?: unknown; settings?: Native } | null;
		if (backup?.format !== FORMAT || typeof backup.settings !== 'object' || backup.settings === null) {
			return { error: t('Das ist keine Sicherung von NSPanel UI.') };
		}
		if (Number(backup.version) > VERSION) {
			return { error: t('Die Sicherung stammt aus einer neueren Version.') };
		}
		for (const key of BACKUP_KEYS) {
			if (backup.settings[key] !== undefined) {
				settings[key] = backup.settings[key];
			}
		}
	}
	const error = settingsProblem(settings);
	return error ? { error } : { settings, summary: summaryOf(settings) };
}
