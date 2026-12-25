/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Energy page (grid power, phases, today) and wallbox page (charging power, session, button), after the design.
import type { EnergyConfig, HeroColor, WallboxConfig } from './pages';
import { clean } from './protocol';
import { headerTitle } from './draw';
import type { StateValue } from './roompage';
import { decimal, t } from './i18n';

/** colors of a box: theme colors on the panel */
export const BOX_ROLES = { accent: 0, ok: 1, warn: 2, info: 3, tile: 4 } as const;

export type Box =
	| {
			kind: 'hero';
			x: number;
			y: number;
			w: number;
			h: number;
			role: number;
			label: string;
			value: string;
			unit: string;
	  }
	| {
			kind: 'card';
			x: number;
			y: number;
			w: number;
			h: number;
			label: string;
			value: string;
	  }
	| {
			kind: 'row';
			x: number;
			y: number;
			w: number;
			label: string;
			text: string;
			percent: number;
	  }
	| {
			kind: 'button';
			x: number;
			y: number;
			w: number;
			h: number;
			role: number;
			label: string;
	  };

export interface BoxesPage {
	title: string;
	chip: string;
	boxes: Box[];
	/** touch area of the button (design coordinates), if the page has one */
	button?: [number, number, number, number];
}

/**
 * Area below the header (design coordinates). The bezel hides the right edge of the display (visible: columns 0 to
 * about 461, the panel code shifts everything 10 px to the left), so the content keeps 10 px free on both sides
 * of the visible area: panel x 10 to 450.
 */
const LEFT = 20;
const WIDTH = 440;
const TOP = 64;
const HEIGHT = 240;
const GAP = 8;
const CARD_H = 74;
const BUTTON_H = 64;
const DEFAULT_PHASE_MAX = 3700;
/** from this power (watts) the energy page shows kilowatts */
const KILOWATTS_FROM = 10000;
/** above this power (watts) a wallbox without a "charging" datapoint counts as charging */
const CHARGING_WATTS = 100;

function num(value: StateValue | undefined): number | undefined {
	const number = typeof value === 'string' ? Number(value) : value;
	return typeof number === 'number' && Number.isFinite(number) ? number : undefined;
}

/**
 * Number with a fixed count of decimals, in the panel language.
 *
 * @param value number
 * @param decimals decimals
 */
function fixed(value: number, decimals: number): string {
	return decimal(value.toFixed(decimals));
}

/**
 * Whole number with a dot as thousands separator ("1.284").
 *
 * @param value number
 */
function thousands(value: number): string {
	return Math.round(value)
		.toString()
		.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Power on the big tile: watts, from five digits on kilowatts, they would run into the unit.
 *
 * @param watts power, the sign is shown by the title
 */
function gridPower(watts: number | undefined): { value: string; unit: string } {
	if (watts === undefined) {
		return { value: '--', unit: 'W' };
	}
	const power = Math.abs(watts);
	return power >= KILOWATTS_FROM
		? { value: fixed(power / 1000, 1), unit: 'kW' }
		: { value: thousands(power), unit: 'W' };
}

function heroRole(color: HeroColor | undefined, fallback: HeroColor): number {
	return BOX_ROLES[color ?? fallback] ?? BOX_ROLES[fallback];
}

/**
 * Datapoints the energy page reads.
 *
 * @param config settings
 */
export function energyIds(config: EnergyConfig | undefined): string[] {
	if (config?.view && config.view !== 'grid') {
		return [
			config.pvId,
			config.batteryId,
			config.socId,
			config.gridId,
			config.houseId,
			config.carId,
			config.pvTodayId,
			config.todayId,
			config.carTodayId,
			config.feedTodayId,
		].filter((id): id is string => !!id);
	}
	return [
		config?.gridId,
		config?.todayId,
		config?.costId,
		...(config?.phases ?? []).slice(0, 3).map(phase => phase.id),
	].filter((id): id is string => !!id);
}

/**
 * Power from the grid in watts, negative = feed-in.
 *
 * @param config settings
 * @param get current value of a datapoint
 */
function gridWatts(config: EnergyConfig | undefined, get: (id: string) => StateValue | undefined): number | undefined {
	const value = config?.gridId ? num(get(config.gridId)) : undefined;
	return value === undefined
		? undefined
		: value * (config?.powerUnit === 'kW' ? 1000 : 1) * (config?.gridInvert ? -1 : 1);
}

/**
 * Everything the energy page shows.
 *
 * @param config settings
 * @param get current value of a datapoint
 */
export function buildEnergyPage(
	config: EnergyConfig | undefined,
	get: (id: string) => StateValue | undefined,
): BoxesPage {
	const grid = gridWatts(config, get);
	const factor = config?.powerUnit === 'kW' ? 1000 : 1;
	const phases = (config?.phases ?? []).filter(phase => phase.id).slice(0, 3);
	const today = config?.todayId ? num(get(config.todayId)) : undefined;
	let cost = config?.costId ? num(get(config.costId)) : undefined;
	if (cost === undefined && today !== undefined && config?.price !== undefined) {
		cost = today * config.price;
	}
	const bottom: { label: string; value: string }[] = [];
	if (config?.todayId) {
		bottom.push({ label: t('Heute'), value: today === undefined ? '--' : `${fixed(today, 1)} kWh` });
	}
	if (config?.costId || config?.price !== undefined) {
		const currency = (config?.currency ?? 'EUR').trim();
		bottom.push({
			label: t('Kosten heute'),
			value: cost === undefined ? '--' : `ca. ${fixed(cost, 2)}${currency ? ` ${currency}` : ''}`,
		});
	}
	const topHeight = bottom.length > 0 ? HEIGHT - CARD_H - GAP : HEIGHT;
	const heroWidth = phases.length > 0 ? 220 : WIDTH;
	const boxes: Box[] = [
		{
			kind: 'hero',
			x: LEFT,
			y: TOP,
			w: heroWidth,
			h: topHeight,
			role: heroRole(config?.color, 'warn'),
			// a page without any datapoint says so instead of looking broken
			label:
				energyIds({ ...config, view: 'grid' }).length === 0
					? t('NOCH KEINE DATENPUNKTE')
					: grid !== undefined && grid < 0
						? t('EINSPEISUNG JETZT')
						: t('NETZBEZUG JETZT'),
			...gridPower(grid),
		},
	];
	if (phases.length > 0) {
		const x = LEFT + heroWidth + GAP;
		const w = WIDTH - heroWidth - GAP;
		boxes.push({ kind: 'card', x, y: TOP, w, h: topHeight, label: '', value: '' });
		const max = config?.phaseMax && config.phaseMax > 0 ? config.phaseMax : DEFAULT_PHASE_MAX;
		const step = Math.floor((topHeight - 24) / 3);
		phases.forEach((phase, i) => {
			const power = num(get(phase.id));
			const watts = power === undefined ? undefined : power * factor;
			boxes.push({
				kind: 'row',
				x: x + 14,
				y: TOP + 12 + i * step,
				w: w - 28,
				label: (phase.name ?? '').trim() || `L${i + 1}`,
				text: watts === undefined ? '--' : `${thousands(watts)} W`,
				percent:
					watts === undefined ? 0 : Math.min(100, Math.max(0, Math.round((Math.abs(watts) / max) * 100))),
			});
		});
	}
	bottom.forEach((card, i) => {
		const w = (WIDTH - (bottom.length - 1) * GAP) / bottom.length;
		boxes.push({ kind: 'card', x: LEFT + i * (w + GAP), y: TOP + topHeight + GAP, w, h: CARD_H, ...card });
	});
	return { title: t('ENERGIE'), chip: '', boxes };
}

/**
 * Short status for the menu and floor plan tiles.
 *
 * @param config settings
 * @param get current value of a datapoint
 */
export function energyStatus(
	config: EnergyConfig | undefined,
	get: (id: string) => StateValue | undefined,
): { status: string; attention: boolean } {
	const grid = gridWatts(config, get);
	if (grid === undefined) {
		return { status: t('keine Daten'), attention: false };
	}
	return { status: `${grid < 0 ? t('Einspeisung') : t('Bezug')} ${thousands(Math.abs(grid))} W`, attention: false };
}

/**
 * Datapoints the wallbox page reads.
 *
 * @param config settings
 */
export function wallboxIds(config: WallboxConfig | undefined): string[] {
	return [
		config?.powerId,
		config?.chargingId,
		config?.connectedId,
		config?.stateId,
		config?.energyId,
		config?.durationId,
		config?.enableId,
	].filter((id): id is string => !!id);
}

export type WallboxState = 'none' | 'ready' | 'waiting' | 'charging' | 'paused' | 'error';

/** states of the Weidmüller AC SMART (register 302, list 2933050000/02): 0 to 15 */
const WEIDMUELLER_STATES: WallboxState[] = [
	'none',
	'ready', // cable is being locked
	'ready', // cable is being unlocked
	'waiting', // waits for the authorization
	'ready', // self-test
	'ready', // B1
	'ready', // B2
	'ready', // wakeup
	'ready',
	'ready',
	'ready',
	'charging', // C2
	'paused', // C1
	'none', // cable pulled
	'error',
	'error',
];

const IEC_STATES: Record<string, WallboxState> = {
	A: 'none',
	B: 'ready',
	C: 'charging',
	D: 'charging',
	E: 'error',
	F: 'error',
};

/**
 * What the state datapoint of a wallbox means.
 *
 * @param config settings
 * @param value value of the datapoint
 * @returns undefined without a value or with an unknown one
 */
export function wallboxStateOf(
	config: WallboxConfig | undefined,
	value: StateValue | undefined,
): WallboxState | undefined {
	const text = String(value ?? '')
		.trim()
		.toUpperCase();
	if (text === '') {
		return undefined;
	}
	if (config?.stateMap === 'weidmueller') {
		return WEIDMUELLER_STATES[Number(text)];
	}
	if (config?.stateMap === 'iec') {
		// letters like C or C2, or their ASCII number 67
		const code = Number(text);
		return IEC_STATES[Number.isFinite(code) ? String.fromCharCode(code) : text[0]];
	}
	const has = (list: string | undefined): boolean =>
		(list ?? '').split(/[,;\s]+/).some(entry => entry !== '' && entry.toUpperCase() === text);
	if (has(config?.errorValues)) {
		return 'error';
	}
	if (has(config?.chargingValues)) {
		return 'charging';
	}
	return has(config?.connectedValues) ? 'ready' : 'none';
}

/**
 * What the wallbox does.
 *
 * @param config settings
 * @param get current value of a datapoint
 */
export function wallboxState(
	config: WallboxConfig | undefined,
	get: (id: string) => StateValue | undefined,
): { kilowatts: number | undefined; state: WallboxState; charging: boolean; connected: boolean } {
	const raw = config?.powerId ? num(get(config.powerId)) : undefined;
	const kilowatts = raw === undefined ? undefined : config?.powerUnit === 'kW' ? raw : raw / 1000;
	const known = config?.stateId ? wallboxStateOf(config, get(config.stateId)) : undefined;
	if (known) {
		return { kilowatts, state: known, charging: known === 'charging', connected: known !== 'none' };
	}
	const charging = config?.chargingId
		? get(config.chargingId) === true
		: kilowatts !== undefined && kilowatts * 1000 > CHARGING_WATTS;
	const connected = config?.connectedId ? get(config.connectedId) === true || charging : charging;
	return { kilowatts, state: charging ? 'charging' : connected ? 'ready' : 'none', charging, connected };
}

/**
 * Label of the big tile.
 *
 * @param state state of the wallbox
 */
function stateLabel(state: WallboxState): string {
	switch (state) {
		case 'charging':
			return t('LÄDT');
		case 'paused':
			return t('PAUSIERT');
		case 'waiting':
			return t('FREIGABE FEHLT');
		case 'error':
			return t('FEHLER');
		case 'ready':
			return t('BEREIT');
		default:
			return t('NICHT VERBUNDEN');
	}
}

/** parts of a kWh by unit */
const ENERGY_PARTS = { kWh: 1, Wh: 1000, mWh: 1_000_000 } as const;

/**
 * Everything the wallbox page shows.
 *
 * @param config settings
 * @param get current value of a datapoint
 */
export function buildWallboxPage(
	config: WallboxConfig | undefined,
	get: (id: string) => StateValue | undefined,
): BoxesPage {
	const { kilowatts, state, charging, connected } = wallboxState(config, get);
	const cards: { label: string; value: string }[] = [];
	if (config?.energyId) {
		const raw = num(get(config.energyId));
		const kwh = raw === undefined ? undefined : raw / ENERGY_PARTS[config.energyUnit ?? 'kWh'];
		cards.push({ label: t('Geladen'), value: kwh === undefined ? '--' : `${fixed(kwh, 1)} kWh` });
	}
	if (config?.durationId) {
		const raw = num(get(config.durationId));
		const minutes = raw === undefined ? undefined : Math.floor(config.durationUnit === 's' ? raw / 60 : raw);
		cards.push({
			label: t('Dauer'),
			value:
				minutes === undefined
					? '--'
					: t('%s:%s h', Math.floor(minutes / 60), String(minutes % 60).padStart(2, '0')),
		});
	}
	const hasButton = !!config?.enableId;
	const rowHeight = HEIGHT - (hasButton ? BUTTON_H + GAP : 0);
	const heroWidth = cards.length > 0 ? WIDTH - 150 - GAP : WIDTH;
	const boxes: Box[] = [
		{
			kind: 'hero',
			x: LEFT,
			y: TOP,
			w: heroWidth,
			h: rowHeight,
			role:
				state === 'error'
					? BOX_ROLES.warn
					: charging
						? BOX_ROLES.ok
						: connected
							? BOX_ROLES.info
							: BOX_ROLES.tile,
			label: stateLabel(state),
			value: kilowatts === undefined ? '--' : fixed(kilowatts, 1),
			unit: 'kW',
		},
	];
	const cardHeight = (rowHeight - (cards.length - 1) * GAP) / Math.max(1, cards.length);
	cards.forEach((card, i) => {
		boxes.push({
			kind: 'card',
			x: LEFT + heroWidth + GAP,
			y: TOP + i * (cardHeight + GAP),
			w: WIDTH - heroWidth - GAP,
			h: cardHeight,
			...card,
		});
	});
	let button: BoxesPage['button'];
	if (hasButton) {
		const on = isEnabled(get(config.enableId!));
		button = [LEFT, TOP + HEIGHT - BUTTON_H, WIDTH, BUTTON_H];
		boxes.push({
			kind: 'button',
			x: button[0],
			y: button[1],
			w: button[2],
			h: button[3],
			role: BOX_ROLES.accent,
			label: on ? t('LADEN STOPPEN') : t('LADEN STARTEN'),
		});
	}
	const chip = state === 'error' ? t('Fehler') : connected ? t('Verbunden') : t('Kein Auto');
	return { title: t('WALLBOX'), chip, boxes, button };
}

/**
 * Short status for the menu and floor plan tiles; attention while charging.
 *
 * @param config settings
 * @param get current value of a datapoint
 */
export function wallboxStatus(
	config: WallboxConfig | undefined,
	get: (id: string) => StateValue | undefined,
): { status: string; attention: boolean } {
	const { kilowatts, state, charging, connected } = wallboxState(config, get);
	if (state === 'error') {
		return { status: t('Fehler'), attention: true };
	}
	if (charging) {
		return {
			status: kilowatts === undefined ? t('lädt') : t('lädt %s kW', fixed(kilowatts, 1)),
			attention: true,
		};
	}
	if (state === 'waiting') {
		return { status: t('Freigabe fehlt'), attention: false };
	}
	if (state === 'paused') {
		return { status: t('pausiert'), attention: false };
	}
	return { status: connected ? t('bereit') : t('kein Auto'), attention: false };
}

/**
 * Is charging allowed? Numbers above 0 count, like a current or 1.
 *
 * @param value value of the datapoint
 */
function isEnabled(value: StateValue | undefined): boolean {
	return typeof value === 'number' ? value > 0 : value === true;
}

/**
 * The button of the wallbox page switches charging on or off.
 *
 * @param config settings
 * @param get current value of a datapoint
 * @returns the write, none without the datapoint
 */
export function wallboxToggle(
	config: WallboxConfig | undefined,
	get: (id: string) => StateValue | undefined,
): { id: string; value: boolean | number }[] {
	if (!config?.enableId) {
		return [];
	}
	const now = get(config.enableId);
	const next = !isEnabled(now);
	return [{ id: config.enableId, value: typeof now === 'number' ? (next ? (config.enableValue ?? 1) : 0) : next }];
}

/**
 * Header message (same as the other pages).
 *
 * @param page what is shown
 */
export function boxesHeaderMessage(page: BoxesPage): string {
	return `rm~hdr~${clean(headerTitle(page.title))}~${clean(page.chip)}`;
}

/**
 * Messages that draw the boxes below the header.
 *
 * @param page what is shown
 */
export function boxesMessages(page: BoxesPage): string[] {
	const round = (n: number): number => Math.round(n);
	const messages = page.boxes.map(box => {
		switch (box.kind) {
			case 'hero':
				return `bx~h~${round(box.x)}~${round(box.y)}~${round(box.w)}~${round(box.h)}~${box.role}~${clean(box.label)}~${clean(box.value)}~${clean(box.unit)}~${box.unit.length * 18 + 6}`;
			case 'card':
				return `bx~c~${round(box.x)}~${round(box.y)}~${round(box.w)}~${round(box.h)}~${clean(box.label)}~${clean(box.value)}`;
			case 'row':
				return `bx~r~${round(box.x)}~${round(box.y)}~${round(box.w)}~${clean(box.label)}~${clean(box.text)}~${box.percent}`;
			default:
				return `bx~k~${round(box.x)}~${round(box.y)}~${round(box.w)}~${round(box.h)}~${box.role}~${clean(box.label)}`;
		}
	});
	return ['fp~clr', ...messages];
}
