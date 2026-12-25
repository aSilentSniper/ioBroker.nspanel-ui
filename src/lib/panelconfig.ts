import { t } from './i18n';
/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Several panels in one instance: every panel has its own entry and chooses per area
// whether it uses the shared settings or keeps own ones.

/** areas a panel can share or keep for itself */
export const PANEL_GROUPS = {
	plan: {
		get label(): string {
			return t('Grundriss');
		},
		keys: ['rooms', 'floors', 'floorPages', 'planTitle'],
	},
	pages: {
		get label(): string {
			return t('Seiten');
		},
		keys: ['pages'],
	},
	display: {
		get label(): string {
			return t('Anzeige');
		},
		keys: [
			'accent',
			'saverTimeout',
			'homeAfter',
			'dimActive',
			'dimSaver',
			'nightOff',
			'nightFrom',
			'nightTo',
			'nightWake',
			'nightDim',
			'nightLightFirst',
			'noticeRules',
		],
	},
	weather: {
		get label(): string {
			return t('Wetter');
		},
		keys: [
			'weatherSource',
			'weatherInstance',
			'weatherTempId',
			'weatherIconId',
			'weatherTextId',
			'weatherFeelsId',
			'weatherWindId',
			'weatherWindUnit',
			'weatherDays',
		],
	},
} as const;

export type PanelGroup = keyof typeof PANEL_GROUPS;
export const GROUP_NAMES = Object.keys(PANEL_GROUPS) as PanelGroup[];

/** settings as a plain object: the native part of the adapter config */
export type Native = Record<string, any>;

/** one panel of the instance */
export interface PanelEntry {
	/** stable id, part of the datapoint path */
	id: string;
	name: string;
	/** Tasmota topic */
	topic: string;
	/** where the panel starts: "plan", "menu" or "page:<id>" */
	startPage: string;
	/** from before this moved to the display settings, read as long as those have no value */
	homeAfter?: number;
	/** relay a button switches: none, 1 or 2 */
	button1Target: string;
	button2Target: string;
	/** press that switches it: single, double or long */
	button1Gesture: string;
	button2Gesture: string;
	/** foreign state a button toggles, empty = none */
	button1State: string;
	button2State: string;
	/** the buttons act at once (Tasmota SetOption13): no waiting for a second press, only single presses */
	buttonsImmediate?: boolean;
	/** added to the temperature sensor of the panel, it sits behind the display and reads high */
	tempOffset?: number;
	/** added to every tap in pixels, from the touch measurement */
	touchX?: number;
	touchY?: number;
	/** own settings by area; an area that is missing uses the shared settings */
	own: Partial<Record<PanelGroup, Native>>;
}

const DEFAULT_TOPIC = 'nspanel_dev';

/**
 * Datapoint path of a panel.
 *
 * @param id panel id
 */
export function panelPath(id: string): string {
	return `panels.${id}`;
}

/**
 * Touch correction in x a new panel starts with: every NSPanel measured so far reports taps 36 px too far right.
 * Panels that are already set up keep their value, a missing one means 0.
 */
export const DEFAULT_TOUCH_X = -36;

function entryOf(data: Partial<PanelEntry> & { id: string }): PanelEntry {
	return {
		name: data.id,
		topic: '',
		startPage: 'plan',
		button1Target: 'none',
		button2Target: 'none',
		button1Gesture: 'single',
		button2Gesture: 'single',
		button1State: '',
		button2State: '',
		own: {},
		...data,
	};
}

/**
 * The panels of the instance. Settings from before the panel list become the first panel.
 *
 * @param native adapter settings
 */
export function panelsOf(native: Native): PanelEntry[] {
	if (Array.isArray(native.panels) && native.panels.length > 0) {
		return (native.panels as PanelEntry[]).filter(panel => !!panel?.id).map(entryOf);
	}
	return [
		entryOf({
			id: 'panel1',
			name: t('Panel 1'),
			topic: native.panelTopic || DEFAULT_TOPIC,
			touchX: DEFAULT_TOUCH_X,
			button1Target: native.button1Target ?? 'none',
			button2Target: native.button2Target ?? 'none',
			button1Gesture: native.button1Gesture ?? 'single',
			button2Gesture: native.button2Gesture ?? 'single',
			button1State: native.button1State ?? '',
			button2State: native.button2State ?? '',
		}),
	];
}

/**
 * Area a setting belongs to.
 *
 * @param attr name of the setting
 */
export function groupOf(attr: string): PanelGroup | undefined {
	return GROUP_NAMES.find(group => (PANEL_GROUPS[group].keys as readonly string[]).includes(attr));
}

/**
 * Settings as one panel sees them: the shared ones, covered by what it keeps for itself.
 *
 * @param native adapter settings
 * @param panel the panel
 */
export function settingsFor(native: Native, panel: PanelEntry): Native {
	return Object.assign({}, native, ...GROUP_NAMES.map(group => panel.own[group] ?? {}));
}

/**
 * Turns own settings of an area on or off. On starts with a copy of the shared settings, off forgets them.
 *
 * @param native adapter settings
 * @param panel the panel
 * @param group the area
 * @param on keep own settings
 */
export function withOwnGroup(native: Native, panel: PanelEntry, group: PanelGroup, on: boolean): PanelEntry {
	const own = { ...panel.own };
	delete own[group];
	if (on) {
		const copy: Native = {};
		for (const key of PANEL_GROUPS[group].keys) {
			if (native[key] !== undefined) {
				copy[key] = JSON.parse(JSON.stringify(native[key]));
			}
		}
		own[group] = copy;
	}
	return { ...panel, own };
}

/**
 * Sorts changed settings to where they are stored: the area the panel keeps for itself, or the shared settings.
 *
 * @param panels all panels
 * @param panelId the panel being edited, undefined for the shared settings
 * @param entries changed settings
 * @returns changes for the native settings, the panel list comes along if it changed
 */
export function routeChanges(
	panels: PanelEntry[],
	panelId: string | undefined,
	entries: [string, any][],
): [string, any][] {
	const panel = panels.find(entry => entry.id === panelId);
	const shared: [string, any][] = [];
	const own: Partial<Record<PanelGroup, Native>> = { ...panel?.own };
	let touched = false;
	for (const [attr, value] of entries) {
		const group = groupOf(attr);
		if (group && own[group]) {
			own[group] = { ...own[group], [attr]: value };
			touched = true;
		} else {
			shared.push([attr, value]);
		}
	}
	if (!touched || !panel) {
		return shared;
	}
	return [...shared, ['panels', panels.map(entry => (entry.id === panel.id ? { ...entry, own } : entry))]];
}

/**
 * First unused panel id.
 *
 * @param panels all panels
 */
export function nextPanelId(panels: PanelEntry[]): string {
	let number = 1;
	while (panels.some(panel => panel.id === `panel${number}`)) {
		number++;
	}
	return `panel${number}`;
}

/**
 * A new panel: empty, or a copy of another one without its topic.
 *
 * @param panels all panels
 * @param from panel to copy
 */
export function newPanel(panels: PanelEntry[], from?: PanelEntry): PanelEntry {
	const id = nextPanelId(panels);
	return from
		? { ...entryOf(JSON.parse(JSON.stringify(from))), id, name: t('%s Kopie', from.name), topic: '' }
		: entryOf({ id, name: t('Panel %s', panels.length + 1), touchX: DEFAULT_TOUCH_X });
}

/**
 * Panels that cannot run: a missing topic or one that an earlier panel already uses.
 *
 * @param panels all panels
 * @returns message by panel id
 */
export function panelProblems(panels: PanelEntry[]): Record<string, string> {
	const problems: Record<string, string> = {};
	panels.forEach((panel, index) => {
		if (!panel.topic.trim()) {
			problems[panel.id] = t('Topic fehlt');
		} else if (panels.slice(0, index).some(other => other.topic === panel.topic)) {
			// the first one with this topic keeps running
			problems[panel.id] = t('Topic wird schon benutzt');
		}
	});
	return problems;
}

/** seasonal decoration: the same for all panels */
export const SEASON_KEYS = [
	'seasonMode',
	'seasonFixed',
	'seasonSkipped',
	'seasonBoot',
	'seasonSaver',
	'seasonWinter',
	'seasonPauseEvery',
	'seasonPauseSeconds',
	'seasonMidnight',
	'seasonMidnightAtNight',
];

/** settings outside the panel areas, by admin section */
const SECTION_KEYS: Record<string, string[]> = {
	connection: ['mqttSource', 'mqttInstance', 'mqttUrl', 'mqttUser', 'mqttPassword', 'updateHost', 'updatePort'],
	pages: ['wifiPasswords'],
	display: ['pinCode', 'panelLanguage', ...SEASON_KEYS],
};

/**
 * Admin sections with changes that are not saved yet. A change to what a panel keeps for itself
 * counts for its area, everything else of a panel for "panels".
 *
 * @param native settings as edited
 * @param saved settings as stored
 */
export function unsavedSections(native: Native, saved: Native): string[] {
	const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
	const found = new Set<string>();
	for (const attr of new Set([...Object.keys(native), ...Object.keys(saved)])) {
		if (attr === 'panels' || same(native[attr], saved[attr])) {
			continue;
		}
		const section = groupOf(attr) ?? Object.keys(SECTION_KEYS).find(key => SECTION_KEYS[key].includes(attr));
		if (section) {
			found.add(section);
		}
	}
	if (!same(native.panels, saved.panels)) {
		const before = new Map(panelsOf(saved).map(panel => [panel.id, panel]));
		for (const panel of panelsOf(native)) {
			const old = before.get(panel.id);
			const { own, ...rest } = panel;
			if (!old) {
				found.add('panels');
				continue;
			}
			const { own: oldOwn, ...oldRest } = old;
			if (!same(rest, oldRest)) {
				found.add('panels');
			}
			for (const group of GROUP_NAMES) {
				if (!same(own[group], oldOwn[group])) {
					found.add(group);
					if (!own[group] !== !oldOwn[group]) {
						found.add('panels');
					}
				}
			}
		}
		if (before.size !== panelsOf(native).length) {
			found.add('panels');
		}
	}
	return [...found];
}
