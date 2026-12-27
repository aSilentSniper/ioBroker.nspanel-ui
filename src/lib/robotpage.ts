/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Robot vacuum page: any robot with own datapoints, or a robot with Valetudo that is read from its MQTT folder.
import {
	ALIGN,
	AREA,
	Canvas,
	clamp,
	FONT,
	fontFor,
	headerTitle,
	numberOf,
	textWidth,
	type DrawnPage,
	type Getter,
	type StateValue,
	type Theme,
	type Write,
} from './draw';
import { t } from './i18n';
import type { RobotConfig } from './pages';
import { buttonValue } from './roompage';
import { symbolGlyph } from './symbols';

export type RobotState = 'docked' | 'idle' | 'cleaning' | 'paused' | 'returning' | 'error' | 'offline';

/** what the page remembers between two taps */
export interface RobotMemory {
	/** page of the rooms */
	page: number;
	/** chosen rooms in their order (Valetudo) */
	selected: string[];
	/** rooms of the running cleaning, as far as it was started through ioBroker */
	running: string[];
	/** room that was started last */
	last?: string;
	care: boolean;
	/** button of the care view that was tapped just now */
	done?: 'empty' | 'find';
	/** a cleaning is under way */
	busy: boolean;
}

export interface RobotRoom {
	key: string;
	name: string;
}

/** a command for a tile of the kind "button" */
export interface RobotCommand {
	name: string;
	symbol: string;
	id: string;
	/** none: true */
	value?: string;
}

export const ROOMS_PER_PAGE = 8;
/** up to so many rooms get large tiles */
const LARGE_ROOMS = 6;
const GAP = 8;
const ERROR_TRACK = 0x88e2;
/** the symbol font before HMI_CENTERED draws play too far to the left, like the arrows of the shutter page */
const PLAY_SHIFT = 8;

export function newRobotMemory(): RobotMemory {
	return { page: 0, selected: [], running: [], care: false, busy: false };
}

export function isValetudo(config: RobotConfig | undefined): boolean {
	return config?.kind === 'valetudo';
}

// ---------------------------------------------------------------- Valetudo

/** parts of the robot in Valetudo that have datapoints of their own */
const NODE = /^(.+?)\.(?:[A-Za-z]+(?:Capability|StateAttribute)|MapData|\$[a-z]+)(?:\.|$)/;

/**
 * The folder of a robot, from any datapoint in it.
 *
 * @param id datapoint or folder
 */
export function valetudoBase(id: string): string {
	return (NODE.exec(id)?.[1] ?? id).replace(/\.+$/, '');
}

const V = {
	state: '$state',
	nodes: '$nodes',
	status: 'StatusStateAttribute.status',
	error: 'StatusStateAttribute.error_description',
	level: 'BatteryStateAttribute.level',
	charge: 'BatteryStateAttribute.status',
	dock: 'DockStatusStateAttribute.status',
	segments: 'MapData.segments',
	clean: 'MapSegmentationCapability.clean.set',
	operation: 'BasicControlCapability.operation.set',
	area: 'CurrentStatisticsCapability.area',
	time: 'CurrentStatisticsCapability.time',
	empty: 'AutoEmptyDockManualTriggerCapability.trigger',
	locate: 'LocateCapability.locate',
} as const;

type PresetKey = 'mode' | 'fan' | 'water';
/** settings of a cleaning; the robot tells its steps in $format, these are the usual ones */
const PRESETS: { key: PresetKey; path: string; usual: string[]; label: string }[] = [
	{
		key: 'mode',
		path: 'OperationModeControlCapability.preset',
		usual: ['vacuum', 'mop', 'vacuum_and_mop'],
		get label(): string {
			return t('Modus');
		},
	},
	{
		key: 'fan',
		path: 'FanSpeedControlCapability.preset',
		usual: ['low', 'medium', 'high', 'max'],
		get label(): string {
			return t('Saugkraft');
		},
	},
	{
		key: 'water',
		path: 'WaterUsageControlCapability.preset',
		usual: ['low', 'medium', 'high'],
		get label(): string {
			return t('Wasser');
		},
	},
];

/** parts that wear out, with their usual life in hours: robots send the time that is left */
const CONSUMABLES: { path: string; hours: number; label: string }[] = [
	{
		path: 'brush-main',
		hours: 300,
		get label(): string {
			return t('Hauptbürste');
		},
	},
	...['brush-side_right', 'brush-side_left'].map(path => ({
		path,
		hours: 200,
		get label(): string {
			return t('Seitenbürste');
		},
	})),
	...['filter-main', 'filter', 'filter-all'].map(path => ({
		path,
		hours: 150,
		get label(): string {
			return t('Filter');
		},
	})),
	...['cleaning-sensor', 'sensor-all', 'sensor'].map(path => ({
		path,
		hours: 30,
		get label(): string {
			return t('Sensoren');
		},
	})),
	...['mop-main', 'mop-all', 'mop'].map(path => ({
		path,
		hours: 80,
		get label(): string {
			return t('Mopp');
		},
	})),
	{
		path: 'filter-secondary',
		hours: 150,
		get label(): string {
			return t('Zweiter Filter');
		},
	},
	{
		path: 'cleaning-wheel',
		hours: 30,
		get label(): string {
			return t('Räder');
		},
	},
	...['cleaning-dock', 'filter-dock'].map(path => ({
		path,
		hours: 30,
		get label(): string {
			return t('Station');
		},
	})),
	...['detergent-dock', 'detergent'].map(path => ({
		path,
		hours: 100,
		get label(): string {
			return t('Reinigungsmittel');
		},
	})),
	...['bin-dock', 'bin'].map(path => ({
		path,
		hours: 100,
		get label(): string {
			return t('Staubbeutel');
		},
	})),
];
const CARE = 'ConsumableMonitoringCapability';

function base(config: RobotConfig | undefined): string {
	return config?.base ? valetudoBase(config.base) : '';
}

function reader(config: RobotConfig | undefined, get: Getter): (path: string) => StateValue | undefined {
	const folder = base(config);
	return path => (folder ? get(`${folder}.${path}`) : undefined);
}

/**
 * Does the robot have this capability? It lists its parts in $nodes; without the list its datapoint tells.
 *
 * @param read reads a datapoint of the robot
 * @param path datapoint in the folder of the robot
 */
function has(read: (path: string) => StateValue | undefined, path: string): boolean {
	const nodes = read(V.nodes);
	return typeof nodes === 'string' && nodes !== ''
		? nodes.split(',').includes(path.split('.')[0])
		: (read(path) ?? null) !== null;
}

/**
 * The rooms Valetudo reports, `{"16":"Kitchen"}`.
 *
 * @param value value of MapData.segments
 */
export function parseSegments(value: StateValue | undefined): RobotRoom[] {
	try {
		const data: unknown = typeof value === 'string' ? JSON.parse(value) : value;
		return data && typeof data === 'object' && !Array.isArray(data)
			? Object.entries(data).map(([key, name]) => ({ key, name: String(name ?? key) }))
			: [];
	} catch {
		return [];
	}
}

/**
 * All rooms of the robot in the chosen order, the hidden ones too.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function allRobotRooms(config: RobotConfig | undefined, get: Getter): RobotRoom[] {
	if (!isValetudo(config)) {
		return (config?.rooms ?? []).map((room, i) => ({ key: String(i), name: room.name }));
	}
	const order = config?.order ?? [];
	const place = (room: RobotRoom): number => (order.includes(room.key) ? order.indexOf(room.key) : order.length);
	return parseSegments(reader(config, get)(V.segments)).sort(
		(a, b) => place(a) - place(b) || a.name.localeCompare(b.name),
	);
}

/**
 * The rooms on the panel.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function robotRooms(config: RobotConfig | undefined, get: Getter): RobotRoom[] {
	return allRobotRooms(config, get).filter(room => !isValetudo(config) || !config?.hidden?.includes(room.key));
}

// ---------------------------------------------------------------- state

const VALETUDO_STATES: Record<string, RobotState> = {
	error: 'error',
	docked: 'docked',
	idle: 'idle',
	returning: 'returning',
	cleaning: 'cleaning',
	paused: 'paused',
	manual_control: 'cleaning',
	moving: 'cleaning',
};

/** numbers of the miIO protocol, e.g. of the adapter mihome-vacuum */
const ROBOROCK_STATES: Record<number, RobotState> = {
	2: 'idle',
	3: 'idle',
	4: 'cleaning',
	5: 'cleaning',
	6: 'returning',
	7: 'cleaning',
	8: 'docked',
	9: 'error',
	10: 'paused',
	11: 'cleaning',
	12: 'error',
	15: 'returning',
	16: 'cleaning',
	17: 'cleaning',
	18: 'cleaning',
	22: 'docked',
	23: 'docked',
	26: 'returning',
	100: 'docked',
};

/** words in the status of all kinds of robots, the first match counts */
const WORDS: [RegExp, RobotState][] = [
	[/error|fehler|stuck|klemmt|fault/i, 'error'],
	[/return|docking|going|rück|rueck|go.?home|to.?dock/i, 'returning'],
	[/paus/i, 'paused'],
	[/dock|charg|station|lädt|laden|full/i, 'docked'],
	[/clean|saug|wisch|reinig|sweep|mop|segment|zone|spot|running|work|vacuum/i, 'cleaning'],
];

function ownState(config: RobotConfig | undefined, value: StateValue | undefined): RobotState | undefined {
	const text = String(value ?? '').trim();
	if (text === '') {
		return undefined;
	}
	if (config?.statusMap === 'roborock') {
		return ROBOROCK_STATES[Number(text)] ?? 'idle';
	}
	if (config?.statusMap === 'own') {
		const values = config.values ?? {};
		return (Object.keys(values) as (keyof typeof values)[]).find(state =>
			(values[state] ?? '')
				.split(/[,;]/)
				.some(entry => entry.trim() !== '' && entry.trim().toLowerCase() === text.toLowerCase()),
		);
	}
	if (typeof value === 'boolean') {
		return value ? 'cleaning' : 'docked';
	}
	return WORDS.find(([pattern]) => pattern.test(text))?.[1] ?? 'idle';
}

/**
 * What the robot does.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 * @returns undefined if nobody knows
 */
export function robotState(config: RobotConfig | undefined, get: Getter): RobotState | undefined {
	if (!isValetudo(config)) {
		return config?.statusId ? ownState(config, get(config.statusId)) : undefined;
	}
	const read = reader(config, get);
	const online = read(V.state);
	return online === 'lost' || online === 'disconnected'
		? 'offline'
		: VALETUDO_STATES[String(read(V.status) ?? '').toLowerCase()];
}

function isBusy(state: RobotState | undefined): boolean {
	return state === 'cleaning' || state === 'paused';
}

function battery(config: RobotConfig | undefined, get: Getter): number | undefined {
	const value = isValetudo(config)
		? numberOf(reader(config, get)(V.level) ?? undefined)
		: config?.batteryId
			? numberOf(get(config.batteryId) ?? undefined)
			: undefined;
	return value === undefined ? undefined : clamp(Math.round(value), 0, 100);
}

/**
 * Datapoints the page reads. A Valetudo robot does not have all of them.
 *
 * @param config settings of the page
 */
export function robotIds(config: RobotConfig | undefined): string[] {
	if (!isValetudo(config)) {
		return [
			config?.statusId,
			config?.batteryId,
			config?.currentId,
			config?.errorId,
			config?.pauseId,
			config?.resumeId,
			config?.stopId,
			config?.homeId,
			...(config?.rooms ?? []).map(room => room.id),
		].filter((id, i, all): id is string => !!id && all.indexOf(id) === i);
	}
	const folder = base(config);
	return folder
		? [
				...Object.values(V),
				...PRESETS.flatMap(({ path }) => [path, `${path}.$format`]),
				...CONSUMABLES.flatMap(({ path }) => [`${CARE}.${path}`, `${CARE}.${path}.$unit`]),
			].map(path => `${folder}.${path}`)
		: [];
}

/**
 * Notes which rooms are cleaned: whoever started them, a tile, a script or this page.
 *
 * @param config settings of the page
 * @param memory what the page remembers
 * @param get current value of a datapoint
 * @param id datapoint that was written
 */
export function robotSeen(config: RobotConfig | undefined, memory: RobotMemory, get: Getter, id: string): void {
	const value = get(id);
	let started: string[] = [];
	if (isValetudo(config)) {
		if (id === `${base(config)}.${V.clean}` && typeof value === 'string') {
			try {
				const ids = (JSON.parse(value) as { segment_ids?: unknown } | null)?.segment_ids;
				started = Array.isArray(ids) ? ids.map(String) : [];
			} catch {
				// no list of rooms
			}
		}
	} else {
		const index = (config?.rooms ?? []).findIndex(
			room => room.id === id && String(buttonValue(room.value, value)) === String(value),
		);
		started = index < 0 ? [] : [String(index)];
	}
	if (started.length > 0) {
		memory.running = started;
		memory.last = started[started.length - 1];
	}
	const state = robotState(config, get);
	if (isBusy(state)) {
		memory.busy = true;
	} else if (memory.busy && state !== undefined && state !== 'error' && state !== 'offline') {
		memory.busy = false;
		memory.running = [];
	}
}

// rooms that are cleaned right now
function activeRooms(config: RobotConfig | undefined, get: Getter, memory: RobotMemory): RobotRoom[] {
	const rooms = allRobotRooms(config, get);
	if (!isValetudo(config) && config?.currentId) {
		const now = String(get(config.currentId) ?? '')
			.trim()
			.toLowerCase();
		return rooms.filter(
			(room, i) => now !== '' && [room.name, config.rooms?.[i].value].some(text => text?.toLowerCase() === now),
		);
	}
	return memory.running.flatMap(key => rooms.find(room => room.key === key) ?? []);
}

function roomsText(rooms: RobotRoom[]): string {
	return rooms.length > 1 ? t('%s Räume', rooms.length) : (rooms[0]?.name ?? '');
}

function stateWord(state: RobotState | undefined): string {
	switch (state) {
		case 'docked':
			return t('STATION');
		case 'cleaning':
			return t('SAUGT');
		case 'paused':
			return t('PAUSE');
		case 'returning':
			return t('RÜCKWEG');
		case 'error':
			return t('FEHLER');
		case 'offline':
			return t('OFFLINE');
		case 'idle':
			return t('BEREIT');
		default:
			return t('UNBEKANNT');
	}
}

function stateColor(theme: Theme, state: RobotState | undefined): number {
	switch (state) {
		case 'docked':
			return theme.ok;
		case 'cleaning':
			return theme.accent;
		case 'paused':
			return theme.warn;
		case 'returning':
			return theme.info;
		case 'error':
			return theme.alarm;
		default:
			return theme.muted;
	}
}

// the small line next to the state
function stateText(config: RobotConfig | undefined, get: Getter, memory: RobotMemory): string {
	const state = robotState(config, get);
	const read = reader(config, get);
	switch (state) {
		case 'docked': {
			if (isValetudo(config)) {
				const dock = read(V.dock);
				if (dock === 'emptying' || dock === 'cleaning' || dock === 'drying') {
					return dock === 'emptying'
						? t('Station saugt ab')
						: dock === 'cleaning'
							? t('Mopp wird gewaschen')
							: t('Mopp trocknet');
				}
			}
			const level = battery(config, get);
			const charging = isValetudo(config) && read(V.charge) === 'charging';
			return level === undefined ? '' : level < 100 && (charging || level < 95) ? t('lädt') : t('geladen');
		}
		case 'cleaning':
		case 'paused': {
			const parts = [roomsText(activeRooms(config, get, memory))];
			const area = isValetudo(config) ? numberOf(read(V.area) ?? undefined) : undefined;
			const seconds = isValetudo(config) ? numberOf(read(V.time) ?? undefined) : undefined;
			parts.push(...statistics(area, seconds));
			return parts.filter(part => part !== '').join(' · ');
		}
		case 'returning':
			return t('fährt zur Station');
		case 'error': {
			const text = isValetudo(config) ? read(V.error) : config?.errorId ? get(config.errorId) : undefined;
			return text ? String(text) : t('Bitte nachsehen');
		}
		case 'offline':
			return t('nicht erreichbar');
		case 'idle':
			return t('nicht in der Station');
		default:
			return t('keine Daten');
	}
}

// area in cm² and time in seconds as texts
function statistics(area: number | undefined, seconds: number | undefined): string[] {
	return [
		...(area === undefined ? [] : [`${Math.round(area / 10_000)} m²`]),
		...(seconds === undefined ? [] : [`${Math.round(seconds / 60)} min`]),
	];
}

/**
 * Status for the menu and for page tiles.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function robotStatus(config: RobotConfig | undefined, get: Getter): { status: string; attention: boolean } {
	const state = robotState(config, get);
	const level = battery(config, get);
	const charge = level === undefined ? '' : ` ${level}%`;
	switch (state) {
		case 'docked':
			return { status: `${t('Station')}${charge}`, attention: false };
		case 'cleaning':
			return { status: `${t('saugt')}${charge}`, attention: true };
		case 'paused':
			return { status: `${t('Pause')}${charge}`, attention: false };
		case 'returning':
			return { status: t('fährt zur Station'), attention: false };
		case 'error':
			return { status: t('Fehler'), attention: true };
		case 'offline':
			return { status: t('nicht erreichbar'), attention: false };
		case 'idle':
			return { status: `${t('bereit')}${charge}`, attention: false };
		default:
			return { status: '--', attention: false };
	}
}

// ---------------------------------------------------------------- commands

type Command = 'pause' | 'resume' | 'stop' | 'home';
const OPERATIONS: Record<Command | 'start', string> = {
	start: 'START',
	resume: 'START',
	pause: 'PAUSE',
	stop: 'STOP',
	home: 'HOME',
};

function command(config: RobotConfig | undefined, what: Command): { id: string; value?: string } | undefined {
	if (isValetudo(config)) {
		return config?.base ? { id: `${base(config)}.${V.operation}`, value: OPERATIONS[what] } : undefined;
	}
	const id = config?.[`${what}Id`];
	if (id) {
		return { id, value: config?.[`${what}Value`] };
	}
	// many robots have one datapoint that pauses and goes on
	return what === 'resume' && config?.pauseId ? { id: config.pauseId, value: config.pauseValue } : undefined;
}

function roomCommand(config: RobotConfig | undefined, keys: string[]): { id: string; value?: string } | undefined {
	if (!isValetudo(config)) {
		const room = config?.rooms?.[Number(keys[0])];
		return room?.id ? { id: room.id, value: room.value } : undefined;
	}
	const segments = { segment_ids: keys, ...(keys.length > 1 ? { customOrder: true } : {}) };
	return config?.base && keys.length > 0
		? { id: `${base(config)}.${V.clean}`, value: JSON.stringify(segments) }
		: undefined;
}

/**
 * Everything the robot can be told, for tiles of the kind "button".
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function robotCommands(config: RobotConfig | undefined, get: Getter): RobotCommand[] {
	const list: RobotCommand[] = robotRooms(config, get).flatMap(room => {
		const start = roomCommand(config, [room.key]);
		return start ? [{ name: room.name, symbol: 'robot-vacuum', ...start }] : [];
	});
	const names: [Command, string, string][] = [
		['pause', t('Pause'), 'pause'],
		['resume', isValetudo(config) ? t('Start oder weiter') : t('Weiter'), 'play'],
		['stop', t('Stop'), 'close'],
		['home', t('Zur Station'), 'home'],
	];
	for (const [what, name, symbol] of names) {
		const found = what === 'resume' && !isValetudo(config) && !config?.resumeId ? undefined : command(config, what);
		if (found) {
			list.push({ name, symbol, ...found });
		}
	}
	return list;
}

function presetOf(
	config: RobotConfig | undefined,
	get: Getter,
	key: PresetKey,
): { path: string; value: string; steps: string[] } | undefined {
	const preset = PRESETS.find(entry => entry.key === key)!;
	const read = reader(config, get);
	const value = read(preset.path);
	if (typeof value !== 'string' || value === '') {
		return undefined;
	}
	const format = read(`${preset.path}.$format`);
	return {
		path: preset.path,
		value,
		steps: typeof format === 'string' && format !== '' ? format.split(',') : preset.usual,
	};
}

// in this mode the setting does nothing
function presetIdle(config: RobotConfig | undefined, get: Getter, key: PresetKey): boolean {
	const mode = presetOf(config, get, 'mode')?.value;
	return (key === 'fan' && mode === 'mop') || (key === 'water' && mode === 'vacuum');
}

function presetText(key: PresetKey, value: string): string {
	const fan = key === 'fan';
	switch (value) {
		case 'vacuum':
			return t('Saugen');
		case 'mop':
			return t('Wischen');
		case 'vacuum_and_mop':
			return t('Beides');
		case 'vacuum_then_mop':
			return t('Nacheinander');
		case 'off':
			return t('aus');
		case 'min':
			return t('minimal');
		case 'low':
			return fan ? t('leise') : t('wenig');
		case 'medium':
			return fan ? t('normal') : t('mittel');
		case 'high':
			return fan ? t('stark') : t('viel');
		case 'max':
			return t('max');
		case 'turbo':
			return t('turbo');
		case 'custom':
			return t('eigene');
		default:
			return value;
	}
}

/**
 * What a tap does.
 *
 * @param config settings of the page
 * @param memory what the page remembers, it is changed here
 * @param action what was tapped
 * @param get current value of a datapoint
 * @returns datapoints to write, and which of them go back to false like a button that is let go
 */
export function robotTap(
	config: RobotConfig | undefined,
	memory: RobotMemory,
	action: string,
	get: Getter,
): { writes: Write[]; release: Write[] } {
	const send = (found: { id: string; value?: string } | undefined): { writes: Write[]; release: Write[] } => {
		if (!found) {
			return { writes: [], release: [] };
		}
		const value = buttonValue(found.value, get(found.id));
		return {
			writes: [{ id: found.id, value }],
			release: value === true && !/^scene\.\d+\./.test(found.id) ? [{ id: found.id, value: false }] : [],
		};
	};
	const [kind, key] = action.split(':');
	switch (kind) {
		case 'page':
			memory.page = (memory.page + 1) % Math.max(1, Math.ceil(robotRooms(config, get).length / ROOMS_PER_PAGE));
			break;
		case 'care':
			memory.care = !memory.care;
			break;
		case 'room':
			if (!isValetudo(config)) {
				return send(roomCommand(config, [key]));
			}
			memory.selected = memory.selected.includes(key)
				? memory.selected.filter(entry => entry !== key)
				: [...memory.selected, key];
			break;
		case 'start': {
			const known = robotRooms(config, get).map(room => room.key);
			const keys = memory.selected.filter(entry => known.includes(entry));
			memory.selected = [];
			memory.page = 0;
			return send(roomCommand(config, keys));
		}
		case 'all':
			return send(config?.base ? { id: `${base(config)}.${V.operation}`, value: OPERATIONS.start } : undefined);
		case 'pause':
		case 'resume':
		case 'stop':
		case 'home':
			return send(command(config, kind));
		case 'mode':
		case 'fan':
		case 'water': {
			const preset = presetOf(config, get, kind);
			if (preset && !presetIdle(config, get, kind)) {
				const next = preset.steps[(preset.steps.indexOf(preset.value) + 1) % preset.steps.length];
				return send({ id: `${base(config)}.${preset.path}.set`, value: next });
			}
			break;
		}
		case 'empty':
		case 'find':
			memory.done = kind;
			return send({ id: `${base(config)}.${kind === 'empty' ? V.empty : V.locate}.set`, value: 'PERFORM' });
	}
	return { writes: [], release: [] };
}

// ---------------------------------------------------------------- drawing

// a chip in the header, wider for the finger than it looks
function headerChip(canvas: Canvas, x: number, w: number, label: string, action: string, arrow = false): void {
	const { theme } = canvas;
	const glyph = arrow ? symbolGlyph('chevron-right') : undefined;
	canvas.box(x, 16, w, 32, theme.tileAlt, 10);
	canvas.text(x + 6, 20, w - 12 - (glyph ? 24 : 0), 24, label, {
		font: FONT.small,
		bg: theme.tileAlt,
		align: ALIGN.center,
	});
	if (glyph) {
		canvas.text(x + w - 32, 17, 26, 30, glyph, { font: FONT.mdi, color: theme.accent, bg: theme.tileAlt });
	}
	canvas.hit(x, 6, w, 54, action);
}

function titleFor(title: string, end: number): string {
	return headerTitle(title.toUpperCase(), end);
}

// a circle; the panel draws it as a box with round corners
function circle(canvas: Canvas, x: number, y: number, r: number, color: number): void {
	canvas.box(x - r, y - r, 2 * r + 2, 2 * r + 2, color, r);
}

function robotPicture(canvas: Canvas, x: number, y: number, r: number, bg: number, light: number): void {
	const { theme } = canvas;
	circle(canvas, x, y, r, theme.tileAlt);
	circle(canvas, x, y, r - 5, bg);
	circle(canvas, x, y, r - 9, theme.tileAlt);
	circle(canvas, x, Math.round(y - r * 0.28), Math.round(r * 0.2), light);
}

function shownRooms(rooms: RobotRoom[], memory: RobotMemory): { pages: number; page: number; list: RobotRoom[] } {
	const pages = Math.max(1, Math.ceil(rooms.length / ROOMS_PER_PAGE));
	const page = Math.min(memory.page, pages - 1);
	return { pages, page, list: rooms.slice(page * ROOMS_PER_PAGE, (page + 1) * ROOMS_PER_PAGE) };
}

function roomTile(
	canvas: Canvas,
	rect: [number, number, number, number],
	room: RobotRoom,
	sub: string,
	on: boolean,
	tap: boolean,
): void {
	const { theme } = canvas;
	const [x, y, w, h] = rect;
	const bg = on ? theme.accent : theme.tile;
	const ink = on ? theme.onAccent : theme.text;
	const middle = y + Math.round(h / 2);
	const pad = w < 120 ? 6 : 10;
	const inner = w - 2 * pad;
	const font = fontFor(room.name, inner, [FONT.text, FONT.small]);
	canvas.part().box(x, y, w, h, bg);
	canvas.text(x + pad, sub ? middle - 22 : middle - 11, inner, 22, room.name, { font, color: ink, bg });
	if (sub) {
		canvas.text(x + pad, middle + 2, inner, 18, sub, {
			font: FONT.small,
			color: on ? theme.onAccent : theme.muted,
			bg,
		});
	}
	if (tap) {
		canvas.hit(x, y, w, h, `room:${room.key}`);
	}
}

function emptyText(canvas: Canvas, x: number, y: number, w: number, text: string): void {
	const { theme } = canvas;
	canvas.part().text(x, y, w, 24, text, { font: FONT.small, color: theme.muted, bg: theme.bg, align: ALIGN.center });
}

// The page of any robot: the robot on the left, its rooms on the right.
function buildOwn(
	theme: Theme,
	title: string,
	config: RobotConfig | undefined,
	get: Getter,
	memory: RobotMemory,
): DrawnPage {
	const canvas = new Canvas(theme);
	const rooms = robotRooms(config, get);
	const { pages, page, list } = shownRooms(rooms, memory);
	const state = robotState(config, get);
	const level = battery(config, get);
	const active = activeRooms(config, get, memory);
	const error = state === 'error';
	const busy = isBusy(state);
	// without a status only the taps on this panel are known
	const blind = !config?.statusId;
	const bg = error ? theme.alarm : theme.tile;
	const soft = error ? theme.text : theme.muted;
	const center = { bg, align: ALIGN.center };

	canvas.box(AREA.left, AREA.top, 168, 240, bg);
	robotPicture(canvas, 104, 108, 34, bg, error ? theme.text : blind ? theme.muted : stateColor(theme, state));
	const last = allRobotRooms(config, get).find(room => room.key === memory.last)?.name;
	if (blind) {
		canvas.text(28, 154, 152, 18, last ? t('ZULETZT') : t('Raum antippen'), {
			...center,
			font: FONT.small,
			color: theme.muted,
		});
		canvas.text(28, 174, 152, 22, last ?? '', center);
	} else {
		canvas.text(28, 150, 152, 24, stateWord(state), { ...center, font: FONT.num24 });
		canvas.text(28, 175, 152, 18, stateText(config, get, memory), { ...center, font: FONT.small, color: soft });
	}
	if (level !== undefined) {
		const filled = Math.round((144 * level) / 100);
		const track = error ? ERROR_TRACK : theme.tileAlt;
		if (filled > 0) {
			canvas.fill(32, 202, filled, 8, error ? theme.text : level < 20 ? theme.warn : theme.ok);
		}
		if (filled < 144) {
			canvas.fill(32 + filled, 202, 144 - filled, 8, track);
		}
		canvas.text(28, 219, 152, 18, t('Akku %s%', level), { ...center, font: FONT.small, color: soft });
	}
	const turn: Command = state === 'paused' ? 'resume' : 'pause';
	const buttons = [turn, 'stop' as const, 'home' as const].filter(what => command(config, what));
	const button = (x: number, y: number, w: number, h: number, what: Command, label = ''): void => {
		const works =
			blind || (what === 'home' ? state !== 'docked' : busy || (what === 'stop' && state === 'returning'));
		const ink = works ? theme.text : theme.muted;
		// pause and stop are drawn: the panel font has no stop symbol, and pause is off center there
		const glyph = what === 'home' ? symbolGlyph('home') : what === 'resume' ? symbolGlyph('play') : undefined;
		const middle = y + Math.round(h / 2);
		canvas.box(x, y, w, h, theme.tileAlt, 10);
		if (glyph) {
			const shift = what === 'resume' && !theme.centered ? PLAY_SHIFT : 0;
			canvas.text(x + 4 + shift, middle - 16, w - 8 - shift, 32, glyph, {
				font: FONT.mdi,
				color: ink,
				bg: theme.tileAlt,
				align: ALIGN.center,
			});
		} else if (what === 'pause') {
			const left = x + Math.round(w / 2);
			canvas.fill(left - 8, middle - 9, 6, 18, ink);
			canvas.fill(left + 2, middle - 9, 6, 18, ink);
		} else {
			const left = label ? 46 : Math.round(w / 2) - 7;
			canvas.fill(x + left, middle - 7, 14, 14, ink);
			if (label) {
				canvas.text(x + 70, middle - 12, w - 76, 24, label, {
					font: FONT.num24,
					color: ink,
					bg: theme.tileAlt,
				});
			}
		}
		if (works) {
			canvas.hit(x, y, w, h, what);
		}
	};
	if (blind && level === undefined && buttons.length === 1 && buttons[0] === 'stop') {
		button(28, 232, 152, 64, 'stop', t('STOP'));
	} else {
		const width = Math.floor((152 - (buttons.length - 1) * 7) / Math.max(1, buttons.length));
		buttons.forEach((what, i) => button(28 + i * (width + 7), 248, width, 48, what));
	}

	const rows = rooms.length > LARGE_ROOMS ? 4 : 3;
	const height = Math.floor((240 - (rows - 1) * GAP) / rows);
	list.forEach((room, i) => {
		const on = busy && active.some(entry => entry.key === room.key);
		roomTile(
			canvas,
			[196 + (i % 2) * 136, AREA.top + Math.round((Math.floor(i / 2) * (240 + GAP)) / rows), 128, height],
			room,
			on ? (state === 'cleaning' ? t('saugt') : t('Pause')) : t('Tippen: Start'),
			on,
			true,
		);
	});
	if (rooms.length === 0) {
		emptyText(canvas, 196, 172, 264, t('Kein Raum eingerichtet'));
	}
	if (pages > 1) {
		canvas.part();
		headerChip(canvas, 370, 90, `${page + 1} / ${pages}`, 'page', true);
	}
	return canvas.build(titleFor(title, pages > 1 ? 360 : AREA.left + AREA.width));
}

interface CareItem {
	label: string;
	percent: number;
	left: string;
}

function careItems(config: RobotConfig | undefined, get: Getter): CareItem[] {
	const read = reader(config, get);
	const items = CONSUMABLES.flatMap(({ path, hours, label }): CareItem[] => {
		const value = numberOf(read(`${CARE}.${path}`) ?? undefined);
		if (value === undefined) {
			return [];
		}
		// time is sent in seconds, whole minutes: up to 100 only a percentage is possible, except for 0 and 60
		const unit = read(`${CARE}.${path}.$unit`);
		if (unit === '%' || (unit !== 's' && value > 0 && value <= 100 && value !== 60)) {
			return [{ label, percent: clamp(Math.round(value), 0, 100), left: `${Math.round(value)}%` }];
		}
		const rest = Math.max(0, Math.round(value / 3600));
		return [{ label, percent: clamp(Math.round((rest / hours) * 100), 0, 100), left: `${rest} h` }];
	});
	// four fit: the most worn ones, in their usual order
	const worn = [...items].sort((a, b) => a.percent - b.percent).slice(0, 4);
	return items.filter(item => worn.includes(item));
}

// what the care view has to show
function careParts(
	config: RobotConfig | undefined,
	get: Getter,
): { items: CareItem[]; empty: boolean; find: boolean; last: string } {
	const read = reader(config, get);
	const last = statistics(numberOf(read(V.area) ?? undefined), numberOf(read(V.time) ?? undefined)).join(' · ');
	return { items: careItems(config, get), empty: has(read, V.empty), find: has(read, V.locate), last };
}

function hasCare(config: RobotConfig | undefined, get: Getter): boolean {
	const { items, empty, find, last } = careParts(config, get);
	return items.length > 0 || empty || find || last !== '';
}

function buildCare(theme: Theme, config: RobotConfig | undefined, get: Getter, memory: RobotMemory): DrawnPage {
	const canvas = new Canvas(theme);
	const { items, empty, find, last } = careParts(config, get);
	const right = empty || find || last !== '';
	const width = right ? 284 : AREA.width;
	items.forEach((item, i) => {
		const y = AREA.top + i * 62;
		const low = item.percent < 15;
		const filled = Math.round(((width - 28) * item.percent) / 100);
		canvas.part().box(AREA.left, y, width, 54);
		canvas.text(34, y + 10, 124, 18, item.label, { font: FONT.small });
		canvas.text(160, y + 10, width - 154, 18, low ? t('bald wechseln') : t('noch %s', item.left), {
			font: FONT.small,
			color: low ? theme.accent : theme.muted,
			align: ALIGN.right,
		});
		canvas.fill(34, y + 36, width - 28, 8, theme.tileAlt);
		if (filled > 0) {
			canvas.fill(34, y + 36, filled, 8, low ? theme.accent : theme.ok);
		}
	});
	const x = items.length > 0 ? 312 : AREA.left;
	const w = AREA.left + AREA.width - x;
	let y: number = AREA.top;
	const button = (label: string, sub: string, action: string): void => {
		canvas.part().box(x, y, w, 74, theme.tileAlt);
		canvas.text(x + 6, y + 16, w - 12, 24, label, { font: FONT.num24, bg: theme.tileAlt, align: ALIGN.center });
		canvas.text(x + 6, y + 45, w - 12, 18, sub, {
			font: FONT.small,
			color: theme.muted,
			bg: theme.tileAlt,
			align: ALIGN.center,
		});
		canvas.hit(x, y, w, 74, action);
		y += 82;
	};
	if (empty) {
		const running = memory.done === 'empty' || reader(config, get)(V.dock) === 'emptying';
		button(running ? t('LÄUFT') : t('LEEREN'), t('Staub absaugen'), 'empty');
	}
	if (find) {
		button(memory.done === 'find' ? t('PIEPST') : t('SUCHEN'), t('Roboter meldet sich'), 'find');
	}
	if (last) {
		canvas.part().box(x, y, w, 76);
		canvas.text(x + 14, y + 15, w - 28, 18, isBusy(robotState(config, get)) ? t('Bisher') : t('Zuletzt'), {
			font: FONT.small,
			color: theme.muted,
		});
		canvas.text(x + 14, y + 43, w - 28, 18, last, { font: FONT.small });
	}
	canvas.part();
	headerChip(canvas, 370, 90, t('Räume'), 'care');
	return canvas.build(titleFor(t('PFLEGE'), 360));
}

// The page of a robot with Valetudo: choose rooms, set the cleaning, start.
function buildValetudo(
	theme: Theme,
	title: string,
	config: RobotConfig | undefined,
	get: Getter,
	memory: RobotMemory,
): DrawnPage {
	if (memory.care && hasCare(config, get)) {
		return buildCare(theme, config, get, memory);
	}
	const canvas = new Canvas(theme);
	const rooms = robotRooms(config, get);
	const { pages, page, list } = shownRooms(rooms, memory);
	const state = robotState(config, get);
	const level = battery(config, get);
	const busy = isBusy(state);
	const moving = busy || state === 'returning';
	const reachable = state !== undefined && state !== 'offline';
	const error = state === 'error';
	const bg = error ? theme.alarm : theme.tile;

	canvas.box(AREA.left, AREA.top, AREA.width, 44, bg);
	canvas.text(30, 70, 32, 32, symbolGlyph('robot-vacuum') ?? '', {
		font: FONT.mdi,
		color: error ? theme.text : stateColor(theme, state),
		bg,
		align: ALIGN.center,
	});
	const word = stateWord(state);
	const info = Math.max(150, 72 + textWidth(word, FONT.num24) + 14);
	canvas.text(72, 74, info - 76, 24, word, { font: FONT.num24, bg });
	const charge = level === undefined || state === 'offline' ? '' : `${level}%`;
	canvas.text(info, 77, (charge ? 392 : 446) - info, 18, stateText(config, get, memory), {
		font: FONT.small,
		color: error ? theme.text : theme.muted,
		bg,
	});
	if (charge) {
		canvas.text(396, 74, 50, 24, charge, { font: FONT.num24, bg, align: ALIGN.right });
	}

	const selected = memory.selected.filter(key => rooms.some(room => room.key === key));
	const active = busy ? activeRooms(config, get, memory).map(room => room.key) : [];
	const columns = rooms.length > LARGE_ROOMS ? 4 : 3;
	const width = Math.floor((AREA.width - (columns - 1) * GAP) / columns);
	list.forEach((room, i) => {
		const order = moving ? active : selected;
		const at = order.indexOf(room.key);
		// the robot does not tell which of several rooms it is in
		const sub =
			at < 0
				? ''
				: moving && order.length === 1
					? state === 'cleaning'
						? t('saugt')
						: t('Pause')
					: `${at + 1}.`;
		roomTile(
			canvas,
			[
				AREA.left + Math.round(((i % columns) * (AREA.width + GAP)) / columns),
				116 + Math.floor(i / columns) * 72,
				width,
				64,
			],
			room,
			sub,
			at >= 0,
			!moving && reachable,
		);
	});
	if (rooms.length === 0) {
		emptyText(
			canvas,
			AREA.left,
			172,
			AREA.width,
			config?.base ? t('Keine Räume gemeldet') : t('Kein Roboter gewählt'),
		);
	}

	// the buttons change their places: clear below them, one pixel further than they are, round corners reach that far
	const clear = (): void => {
		canvas.part().fill(AREA.left, 260, AREA.width + 2, 46, theme.bg);
	};
	const button = (x: number, w: number, label: string, action: string, works: boolean, accent = false): void => {
		const color = accent && works ? theme.accent : accent ? theme.tile : theme.tileAlt;
		canvas.box(x, 260, w, 44, color);
		canvas.text(x + 6, 270, w - 12, 24, label, {
			font: FONT.num24,
			color: !works ? theme.muted : accent ? theme.onAccent : theme.text,
			bg: color,
			align: ALIGN.center,
		});
		if (works) {
			canvas.hit(x, 260, w, 44, action);
		}
	};
	if (moving) {
		clear();
		button(
			20,
			141,
			state === 'cleaning' ? t('PAUSE') : t('WEITER'),
			state === 'cleaning' ? 'pause' : 'resume',
			true,
			true,
		);
		button(170, 141, t('STOP'), 'stop', true);
		button(319, 141, t('STATION'), 'home', state !== 'returning');
	} else {
		const presets = PRESETS.flatMap(({ key, label }) => {
			const preset = presetOf(config, get, key);
			return preset ? [{ key, label, value: preset.value }] : [];
		});
		// parts of their own: choosing a room only redraws the start button. Another number of parts draws the whole
		// page again, so nothing of the other buttons is left.
		if (presets.length === 0) {
			clear();
		}
		presets.forEach(({ key, label, value }, i) => {
			const x = AREA.left + i * 92;
			const style = { font: FONT.small, bg: theme.tileAlt, align: ALIGN.center };
			const idle = presetIdle(config, get, key);
			canvas.part().box(x, 260, 84, 44, theme.tileAlt);
			canvas.text(x + 4, 264, 76, 18, label, { ...style, color: theme.muted });
			canvas.text(x + 4, 282, 76, 18, idle ? t('aus') : presetText(key, value), style);
			if (reachable && !idle) {
				canvas.hit(x, 260, 84, 44, key);
			}
		});
		const x = AREA.left + presets.length * 92;
		const w = AREA.left + AREA.width - x;
		if (presets.length > 0) {
			canvas.part();
		}
		const away = state === 'idle' || state === 'error';
		if (selected.length > 0) {
			button(x, w, t('START (%s)', selected.length), 'start', reachable, true);
		} else if (away) {
			// it stands somewhere in the flat and nothing is chosen: the way home
			button(x, w, t('ZUR STATION'), 'home', true);
		} else if (rooms.length === 0) {
			button(x, w, t('START'), 'all', reachable, true);
		} else {
			button(x, w, t('RÄUME WÄHLEN'), '', false, true);
		}
	}

	let end: number = AREA.left + AREA.width;
	if (hasCare(config, get)) {
		canvas.part();
		headerChip(canvas, end - 90, 90, t('Pflege'), 'care');
		end -= 98;
	}
	if (pages > 1) {
		canvas.part();
		headerChip(canvas, end - 70, 70, `${page + 1}/${pages}`, 'page', true);
		end -= 78;
	}
	return canvas.build(titleFor(title, end - 2));
}

/**
 * The page.
 *
 * @param theme colors of the panel
 * @param title name of the page
 * @param config settings of the page
 * @param get current value of a datapoint
 * @param memory what the page remembers
 */
export function buildRobotPage(
	theme: Theme,
	title: string,
	config: RobotConfig | undefined,
	get: Getter,
	memory: RobotMemory = newRobotMemory(),
): DrawnPage {
	return (isValetudo(config) ? buildValetudo : buildOwn)(theme, title, config, get, memory);
}
