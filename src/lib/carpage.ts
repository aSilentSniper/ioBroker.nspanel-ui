/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Car page: any car with own datapoints, or a BYD that is read from the folder of its adapter.
import {
	ALIGN,
	AREA,
	Canvas,
	clamp,
	FONT,
	fontFor,
	numberOf,
	textWidth,
	type DrawnPage,
	type Font,
	type Getter,
	type StateValue,
	type Theme,
	type Write,
} from './draw';
import { decimal, language, t } from './i18n';
import { CAR_SLOTS, type CarColor, type CarConfig, type CarModel, type CarSlot } from './pages';
import { hexToRgb565, HMI_CENTERED } from './protocol';
import { formatValue, type PageTileInfo } from './roompage';
import { symbolGlyph, type SymbolName } from './symbols';

/** up to this charge the battery is shown in red */
const LOW_LEVEL = 15;
/** tyres below this pressure are yellow, in bar */
const LOW_PRESSURE = 2.3;
/** values below the car on the page with own datapoints */
export const CAR_VALUES = 4;
/** the second tap that unlocks has to come within this time */
export const CAR_ASK_MS = 4000;
/** a command goes through the cloud to the car: so long the button waits for the answer */
export const CAR_BUSY_MS = 45_000;
/** and so long at least, for commands the car does not answer */
export const CAR_SENT_MS = 3000;

const COLOR = {
	red: hexToRgb565('#E53528'),
	gray: hexToRgb565('#4A515D'),
	glass: hexToRgb565('#17324A'),
	ink: hexToRgb565('#14171C'),
	rim: hexToRgb565('#C5D6E2'),
} as const;

/** first car picture of the display software: Sealion 7, then the neutral BYD, five colors each */
const FIRST_PICTURE = 44;
export const CAR_COLORS: readonly CarColor[] = ['silver', 'white', 'black', 'blue'];

type CarValueKey = 'inside' | 'outside' | 'consumption';
type CarKey = Exclude<CarSlot, CarValueKey | 'none'>;

/** what the page remembers between two taps */
export interface CarMemory {
	/** unlocking was tapped once, until this time the second tap counts */
	ask?: number;
	/** command on its way: which button, since when, and whether it switches on */
	busy?: { key: CarKey; since: number; on: boolean };
	/** climate settings of the panel, before the first change the ones of the adapter count */
	temperature?: number;
	minutes?: number;
	/** climate started here */
	run?: { temperature: number; minutes: number; since: number };
}

export function newCarMemory(): CarMemory {
	return {};
}

// ---------------------------------------------------------------- BYD adapter

const DOORS = ['leftFrontDoor', 'rightFrontDoor', 'leftRearDoor', 'rightRearDoor'] as const;
const LOCKS = DOORS.map(door => `${door}Lock`);
const WINDOWS = ['leftFrontWindow', 'rightFrontWindow', 'leftRearWindow', 'rightRearWindow', 'skylight'] as const;
const TIRES = ['leftFront', 'rightFront', 'leftRear', 'rightRear'].map(tire => `${tire}Tirepressure`);

const B = {
	model: 'general.modelName',
	level: 'status.elecPercent',
	range: 'status.enduranceMileage',
	mileage: 'status.totalMileage',
	charge: 'status.chargeState',
	hours: 'status.fullHour',
	minutes: 'status.fullMinute',
	hoursLeft: 'status.remainingHours',
	minutesLeft: 'status.remainingMinutes',
	inside: 'status.tempInCar',
	outside: 'status.tempOutCar',
	consumption: 'status.nearestEnergyConsumption',
	// state of the climate unit: 0 when the car sent no data of it
	climateData: 'status.status',
	trunk: 'status.trunkLid',
	tireUnit: 'status.tirePressUnit',
	// 1 on, 2 off. Not status.status and not remote.climate: the adapter takes 2 for on there
	climate: 'status.airRunState',
	seat: 'status.mainSeatHeatState',
	battery: 'status.batteryHeatState',
	// not in the adapter yet: with them the page has its own view for the climate
	temperature: 'remote.climateTemperature',
	duration: 'remote.climateDuration',
} as const;

const REMOTE: Record<CarKey, string> = {
	lock: 'remote.lock',
	climate: 'remote.climate',
	seat: 'remote.seatHeat',
	battery: 'remote.batteryHeat',
	windows: 'remote.closeWindows',
	find: 'remote.findCar',
	flash: 'remote.flash',
	refresh: 'remote.refresh',
};

/**
 * The folder of a car, from any datapoint in it.
 *
 * @param id datapoint or folder
 */
export function carBase(id: string): string {
	return id.replace(/\.(?:status|remote|general|location|gps)(?:\..*)?$/, '').replace(/\.+$/, '');
}

export function isByd(config: CarConfig | undefined): boolean {
	return config?.kind === 'byd';
}

function reader(config: CarConfig | undefined, get: Getter): (path: string) => StateValue | undefined {
	const folder = config?.base ? carBase(config.base) : '';
	return path => (folder ? (get(`${folder}.${path}`) ?? undefined) : undefined);
}

/**
 * Model name the adapter reports.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function carModelName(config: CarConfig | undefined, get: Getter): string {
	return String(reader(config, get)(B.model) ?? '');
}

/**
 * The picture of the car: chosen in the admin, otherwise from the model name.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function carModel(config: CarConfig | undefined, get: Getter): CarModel {
	const chosen = config?.model;
	return chosen && chosen !== 'auto'
		? chosen
		: /sealion\s*0?7/i.test(carModelName(config, get))
			? 'sealion7'
			: 'neutral';
}

/**
 * What the six places beside the car show. The Sealion 7 has no battery heating the app could start, so by default
 * it shows the inside temperature there.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function carSlots(config: CarConfig | undefined, get: Getter): CarSlot[] {
	const usual: CarSlot[] = [
		'lock',
		'climate',
		'seat',
		carModel(config, get) === 'sealion7' ? 'inside' : 'battery',
		'windows',
		'find',
	];
	return usual.map((slot, i) => {
		const chosen = config?.slots?.[i];
		return chosen && CAR_SLOTS.includes(chosen) ? chosen : slot;
	});
}

/**
 * Datapoints the page reads.
 *
 * @param config settings of the page
 */
export function carIds(config: CarConfig | undefined): string[] {
	if (isByd(config)) {
		const folder = config?.base ? carBase(config.base) : '';
		return folder
			? [...Object.values(B), ...DOORS, ...LOCKS, ...WINDOWS, ...TIRES].map(path =>
					path.includes('.') ? `${folder}.${path}` : `${folder}.status.${path}`,
				)
			: [];
	}
	return [
		config?.levelId,
		config?.rangeId,
		config?.chargingId,
		config?.pluggedId,
		config?.powerId,
		config?.remainingId,
		config?.lockId,
		...(config?.values ?? []).slice(0, CAR_VALUES).map(value => value.id),
	].filter((id, i, all): id is string => !!id && all.indexOf(id) === i);
}

// ---------------------------------------------------------------- state

/** what is known of the car, whatever its kind */
interface CarState {
	/** charge in percent, undefined: no data */
	level?: number;
	range?: number;
	charging: boolean;
	plugged?: boolean;
	/** minutes until the battery is full */
	fullIn?: number;
	/** power in watts */
	power?: number;
	locked?: boolean;
	/** something is open: what the panel says */
	open?: string;
}

function flag(value: StateValue | undefined, match?: string): boolean | undefined {
	if (value === undefined || value === null) {
		return undefined;
	}
	if (match) {
		return match.split(/[,;]/).some(entry => entry.trim().toLowerCase() === String(value).trim().toLowerCase());
	}
	return value === true || value === 'true' || (numberOf(value) ?? 0) > 0;
}

function levelOf(value: StateValue | undefined): number | undefined {
	const level = numberOf(value);
	return level === undefined ? undefined : clamp(Math.round(level), 0, 100);
}

export function carState(config: CarConfig | undefined, get: Getter): CarState {
	if (isByd(config)) {
		const read = reader(config, get);
		const number = (path: string): number | undefined => numberOf(read(path));
		const locks = LOCKS.map(lock => number(`status.${lock}`));
		// -1: the car does not tell
		const left = (hours: number | undefined, minutes: number | undefined): number | undefined =>
			hours !== undefined && minutes !== undefined && hours >= 0 && minutes >= 0 && hours + minutes > 0
				? hours * 60 + minutes
				: undefined;
		return {
			level: levelOf(read(B.level)),
			range: number(B.range),
			charging: number(B.charge) === 1,
			plugged: (number(B.charge) ?? 0) > 0,
			fullIn:
				left(number(B.hours), number(B.minutes)) ??
				left(number(B.hoursLeft), number(B.minutesLeft)) ??
				undefined,
			locked: locks.includes(1) ? false : locks.includes(2) ? true : undefined,
			open: DOORS.some(door => number(`status.${door}`) === 1)
				? t('Tür offen')
				: number(B.trunk) === 1
					? t('Klappe offen')
					: WINDOWS.some(pane => number(`status.${pane}`) === 2)
						? t('Fenster offen')
						: undefined,
		};
	}
	const own = (id: string | undefined): StateValue | undefined => (id ? (get(id) ?? undefined) : undefined);
	const remaining = numberOf(own(config?.remainingId));
	return {
		level: levelOf(own(config?.levelId)),
		range: numberOf(own(config?.rangeId)),
		charging: flag(own(config?.chargingId), config?.chargingValue) ?? false,
		plugged: flag(own(config?.pluggedId)),
		fullIn:
			remaining === undefined || remaining <= 0
				? undefined
				: Math.round(config?.remainingUnit === 'h' ? remaining * 60 : remaining),
		power: numberOf(own(config?.powerId)),
		locked: flag(own(config?.lockId)),
	};
}

function thousands(value: number): string {
	return String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, language() === 'de' ? '.' : ',');
}

function kilometers(value: number | undefined): string {
	return value === undefined ? '-- km' : `${thousands(value)} km`;
}

function clock(minutes: number): string {
	return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

function chargeText(state: CarState): string {
	return state.fullIn === undefined ? t('Lädt') : t('voll in %s', clock(state.fullIn));
}

function levelText(state: CarState): string {
	return state.level === undefined ? '--' : `${state.level}%`;
}

function levelColor(theme: Theme, level: number | undefined): number {
	return level === undefined ? COLOR.gray : level <= LOW_LEVEL ? COLOR.red : theme.ok;
}

/**
 * Status for the menu and the floor plan; attention while charging.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function carStatus(config: CarConfig | undefined, get: Getter): { status: string; attention: boolean } {
	const state = carState(config, get);
	if (state.level === undefined) {
		return { status: '--', attention: false };
	}
	const more = state.open ?? (state.charging ? chargeText(state) : state.range && kilometers(state.range));
	return { status: [levelText(state), more].filter(part => part).join(' · '), attention: state.charging };
}

/**
 * What a page tile shows of the car.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function carTile(
	config: CarConfig | undefined,
	get: Getter,
): Pick<PageTileInfo, 'status' | 'attention' | 'charge'> {
	const state = carState(config, get);
	const known = state.level !== undefined;
	return {
		status: !known
			? t('keine Daten')
			: (state.open ??
				(state.charging ? chargeText(state) : state.range === undefined ? '' : kilometers(state.range))),
		attention: known && state.charging ? 'accent' : 'none',
		charge: {
			level: state.level,
			low: known && state.level! <= LOW_LEVEL,
			alert: known && !!state.open,
			unlocked: known && state.locked === false,
		},
	};
}

// ---------------------------------------------------------------- commands

function remoteOn(config: CarConfig | undefined, get: Getter, key: CarKey): boolean {
	const read = reader(config, get);
	switch (key) {
		case 'climate':
			return numberOf(read(B.climate)) === 1;
		case 'seat':
			// 1 is off
			return (numberOf(read(B.seat)) ?? 0) >= 2;
		case 'battery':
			return (numberOf(read(B.battery)) ?? 0) > 0;
		case 'lock':
			return carState(config, get).locked === true;
		case 'windows':
			// true: they are closed
			return !WINDOWS.some(pane => numberOf(read(`status.${pane}`)) === 2);
		case 'find':
		case 'flash':
		case 'refresh':
			// the car does not answer these
			return true;
	}
}

// the command that is still on its way
function busyKey(config: CarConfig | undefined, memory: CarMemory, get: Getter, now: number): CarKey | undefined {
	const busy = memory.busy;
	if (!busy) {
		return undefined;
	}
	const age = now - busy.since;
	return age < CAR_SENT_MS || (age < CAR_BUSY_MS && remoteOn(config, get, busy.key) !== busy.on)
		? busy.key
		: undefined;
}

export const CAR_TEMPERATURE = { min: 15, max: 31 } as const;
export const CAR_MINUTES = [10, 15, 20, 25, 30] as const;

/**
 * Can the adapter set temperature and time? Then the climate button opens its own view.
 *
 * @param config settings of the page
 * @param get current value of a datapoint
 */
export function hasCarClimate(config: CarConfig | undefined, get: Getter): boolean {
	const read = reader(config, get);
	return isByd(config) && numberOf(read(B.temperature)) !== undefined && numberOf(read(B.duration)) !== undefined;
}

interface Climate {
	temperature: number;
	minutes: number;
	on: boolean;
	/** started here: minutes left, and whether the settings were changed since */
	run?: { temperature: number; left: number; changed: boolean };
}

function climateOf(config: CarConfig | undefined, memory: CarMemory, get: Getter, now: number): Climate {
	const read = reader(config, get);
	const temperature = clamp(
		Math.round(memory.temperature ?? numberOf(read(B.temperature)) ?? 21),
		CAR_TEMPERATURE.min,
		CAR_TEMPERATURE.max,
	);
	const wished = memory.minutes ?? numberOf(read(B.duration)) ?? CAR_MINUTES[0];
	const minutes = CAR_MINUTES.find(entry => entry >= wished) ?? CAR_MINUTES[CAR_MINUTES.length - 1];
	const on = remoteOn(config, get, 'climate');
	const { run } = memory;
	const left = run ? Math.ceil(run.minutes - (now - run.since) / 60_000) : 0;
	return {
		temperature,
		minutes,
		on,
		run:
			on && run && left > 0
				? {
						temperature: run.temperature,
						left,
						changed: run.temperature !== temperature || run.minutes !== minutes,
					}
				: undefined,
	};
}

/**
 * A datapoint of the car changed: a climate that is off again was not started here any more.
 *
 * @param config settings of the page
 * @param memory what the page remembers, it is changed here
 * @param get current value of a datapoint
 * @param now current time in milliseconds
 */
export function carSeen(config: CarConfig | undefined, memory: CarMemory, get: Getter, now: number): void {
	if (memory.run && !remoteOn(config, get, 'climate') && busyKey(config, memory, get, now) !== 'climate') {
		memory.run = undefined;
	}
}

export interface CarTapResult {
	writes: Write[];
	/** opens the climate view */
	climate?: boolean;
	/** unlocking needs the PIN first; then the action "unlock" does it */
	pin?: boolean;
}

/**
 * What a tap does.
 *
 * @param config settings of the page
 * @param memory what the page remembers, it is changed here
 * @param action what was tapped
 * @param get current value of a datapoint
 * @param now current time in milliseconds
 */
export function carTap(
	config: CarConfig | undefined,
	memory: CarMemory,
	action: string,
	get: Getter,
	now: number,
): CarTapResult {
	const none: CarTapResult = { writes: [] };
	if (!isByd(config) || !config?.base || carState(config, get).level === undefined) {
		return none;
	}
	const folder = carBase(config.base);
	const send = (key: CarKey, on: boolean, value = on, before: Write[] = []): CarTapResult => {
		memory.busy = { key, since: now, on };
		return { writes: [...before, { id: `${folder}.${REMOTE[key]}`, value }] };
	};
	const climate = climateOf(config, memory, get, now);
	const asked = memory.ask !== undefined && now < memory.ask;
	if (busyKey(config, memory, get, now)) {
		return none;
	}
	memory.ask = undefined;
	const [kind, value] = action.split(':');
	switch (kind) {
		case 'lock':
			if (carState(config, get).locked !== true) {
				return send('lock', true);
			}
			if (config.pin) {
				return { writes: [], pin: true };
			}
			if (!asked) {
				memory.ask = now + CAR_ASK_MS;
				return none;
			}
			return send('lock', false);
		case 'unlock':
			return send('lock', false);
		case 'climate':
			if (hasCarClimate(config, get)) {
				return { writes: [], climate: true };
			}
			memory.run = undefined;
			return send('climate', !climate.on);
		case 'seat':
		case 'battery':
			return send(kind, !remoteOn(config, get, kind));
		case 'windows':
		case 'find':
		case 'flash':
		case 'refresh':
			return send(kind, true);
		case 'colder':
		case 'warmer':
			memory.temperature = clamp(
				climate.temperature + (kind === 'warmer' ? 1 : -1),
				CAR_TEMPERATURE.min,
				CAR_TEMPERATURE.max,
			);
			return none;
		case 'minutes':
			memory.minutes = Number(value);
			return none;
		case 'go': {
			if (climate.on && !climate.run?.changed) {
				memory.run = undefined;
				return send('climate', false);
			}
			const { temperature, minutes } = climate;
			memory.run = { temperature, minutes, since: now };
			return send('climate', true, true, [
				{ id: `${folder}.${B.temperature}`, value: temperature },
				{ id: `${folder}.${B.duration}`, value: minutes },
			]);
		}
	}
	return none;
}

// ---------------------------------------------------------------- drawing

function centered(
	canvas: Canvas,
	x: number,
	y: number,
	w: number,
	text: string,
	font: Font,
	color: number,
	bg: number,
): void {
	const h = font === FONT.num48 ? 48 : font === FONT.mdi ? 32 : font === FONT.small ? 18 : 24;
	canvas.text(Math.round(x - w / 2), y - h / 2, w, h, text, { font, color, bg, align: ALIGN.center });
}

// a bar with round ends; the filled part is at least as long as it is high
function chargeBar(canvas: Canvas, x: number, y: number, w: number, level: number | undefined): void {
	canvas.box(x, y, w, 8, canvas.theme.tileAlt, 4);
	if (level !== undefined) {
		canvas.box(x, y, Math.max(8, Math.round((w * level) / 100)), 8, levelColor(canvas.theme, level), 4);
	}
}

const PICTURE = { x: 70, y: 68 } as const;
/** x of a door line on the left half; the right half is mirrored at the middle of the car */
const MIDDLE = 126;

function openDoors(canvas: Canvas, read: (path: string) => StateValue | undefined): void {
	DOORS.forEach((door, i) => {
		if (numberOf(read(`status.${door}`)) !== 1) {
			return;
		}
		const x = (left: number): number => (i % 2 === 0 ? left : 2 * MIDDLE - left);
		const y = i < 2 ? 157 : 191;
		for (let line = 0; line < 5; line++) {
			canvas.line(x(86), y + line, x(58), y + 26 + line, COLOR.red);
			canvas.line(x(84 + line), y, x(84 + line), y + 33, COLOR.red);
		}
	});
	if (numberOf(read(B.trunk)) === 1) {
		canvas.fill(MIDDLE - 30, 294, 60, 5, COLOR.red);
	}
}

/** unit of the tyre pressure: text, how much one bar is, digits */
const PRESSURE_UNITS: Record<number, [string, number, number]> = {
	1: ['bar', 1, 1],
	2: ['psi', 14.5, 0],
	3: ['kPa', 100, 0],
};
const TIRE_PLACES: [number, number][] = [
	[47, 102],
	[205, 102],
	[47, 240],
	[205, 240],
];

interface CarButton {
	label: string;
	symbol: SymbolName;
	color?: number;
	ink?: number;
}

function bydButton(theme: Theme, config: CarConfig | undefined, get: Getter, key: CarKey, asked: boolean): CarButton {
	const state = carState(config, get);
	const locked = state.level === undefined ? undefined : state.locked;
	const on = remoteOn(config, get, key) ? { color: theme.accent, ink: theme.onAccent } : {};
	switch (key) {
		case 'lock':
			return asked
				? { label: t('Nochmal'), symbol: 'lock', color: theme.warn, ink: COLOR.ink }
				: locked === undefined
					? { label: t('Schloss'), symbol: 'lock' }
					: locked
						? { label: t('Zu'), symbol: 'lock' }
						: { label: t('Offen'), symbol: 'lock-open', color: COLOR.red, ink: theme.text };
		case 'climate':
			return { label: t('Klima'), symbol: 'fan', ...on };
		case 'seat':
			return { label: t('Sitze'), symbol: 'fire', ...on };
		case 'battery':
			return { label: t('Akku'), symbol: 'battery-charging', ...on };
		case 'windows':
			return { label: t('Fenster'), symbol: 'window-closed' };
		case 'find':
			return { label: t('Suchen'), symbol: 'bell' };
		case 'flash':
			return { label: t('Blinken'), symbol: 'alarm-light' };
		case 'refresh':
			return { label: t('Neu laden'), symbol: 'clock-outline' };
	}
}

function bydValue(read: (path: string) => StateValue | undefined, key: CarValueKey): { label: string; text: string } {
	const reported = numberOf(read(B[key]));
	// without data of the climate unit the adapter writes 0 as outside temperature; a real 0° comes with a state
	const missing = key === 'outside' && reported === 0 && numberOf(read(B.climateData)) === 0;
	const value = missing ? undefined : reported;
	const degrees = value === undefined ? '--' : `${Math.round(value)}°`;
	switch (key) {
		case 'inside':
			return { label: t('Innen'), text: degrees };
		case 'outside':
			return { label: t('Außen'), text: degrees };
		case 'consumption':
			return {
				label: 'kWh/100',
				text: value === undefined || value <= 0 ? '--' : decimal(value.toFixed(1)),
			};
	}
}

type Rect = [number, number, number, number];

/**
 * Place beside the car of a BYD: left, top, width, height.
 *
 * @param index number of the place, from 0
 */
export function carSlotRect(index: number): Rect {
	return [240 + (index % 3) * 76, 144 + Math.floor(index / 3) * 84, 68, 76];
}

/**
 * Tile of a value below the car: left, top, width, height. Fewer values share the room.
 *
 * @param index number of the value, from 0
 * @param count how many values there are
 */
export function carValueRect(index: number, count: number): Rect {
	const width = Math.floor((AREA.width - 8 * (count - 1)) / Math.max(1, count));
	return [AREA.left + index * (width + 8), 222, width, 82];
}

function buildByd(
	theme: Theme,
	title: string,
	config: CarConfig | undefined,
	get: Getter,
	memory: CarMemory,
	now: number,
): DrawnPage {
	const canvas = new Canvas(theme);
	const read = reader(config, get);
	const state = carState(config, get);
	const off = state.level === undefined;

	canvas.box(AREA.left, AREA.top, 212, 240, theme.tile, 16);
	if (theme.centered) {
		const color = off ? CAR_COLORS.length : Math.max(0, CAR_COLORS.indexOf(config?.color ?? 'silver'));
		const model = carModel(config, get) === 'sealion7' ? 0 : CAR_COLORS.length + 1;
		canvas.picture(PICTURE.x, PICTURE.y, FIRST_PICTURE + model + color);
	} else {
		// the picture is in the display software
		[t('Bild ab'), t('Display-Software'), HMI_CENTERED].forEach((line, i) =>
			centered(canvas, MIDDLE, 152 + i * 20, 120, line, FONT.small, theme.muted, theme.tile),
		);
	}
	if (!off) {
		openDoors(canvas, read);
		const [unit, perBar, digits] = PRESSURE_UNITS[numberOf(read(B.tireUnit)) ?? 1] ?? PRESSURE_UNITS[1];
		TIRES.forEach((tire, i) => {
			const pressure = numberOf(read(`status.${tire}`)) ?? 0;
			if (pressure <= 0) {
				return;
			}
			const [x, y] = TIRE_PLACES[i];
			const color = pressure < LOW_PRESSURE * perBar ? theme.warn : theme.text;
			canvas.part();
			centered(canvas, x, y, 40, decimal(pressure.toFixed(digits)), FONT.num24, color, theme.tile);
			centered(canvas, x, y + 18, 40, unit, FONT.small, theme.muted, theme.tile);
		});
	}

	canvas.part().box(240, 64, 220, 72);
	const percent = levelText(state);
	const right = 252 + textWidth(percent, FONT.num48) + 8;
	const side = (y: number, text: string, color: number, fonts: readonly Font[]): void => {
		const font = fontFor(text, 448 - right, fonts);
		canvas.text(right, y - 11, 448 - right, 22, text, { font, color, align: ALIGN.right });
	};
	canvas.text(252, 66, right - 252, 48, percent, { font: FONT.num48 });
	if (off) {
		side(82, t('keine Daten'), theme.muted, [FONT.text, FONT.small]);
	} else {
		side(82, kilometers(state.range), theme.text, [FONT.text, FONT.small]);
		if (state.charging) {
			side(103, chargeText(state), theme.accent, [FONT.small]);
		} else {
			side(103, kilometers(numberOf(read(B.mileage))), theme.muted, [FONT.small]);
		}
	}
	chargeBar(canvas, 252, 118, 196, state.level);

	const busy = busyKey(config, memory, get, now);
	const asked = memory.ask !== undefined && now < memory.ask;
	for (const [i, slot] of carSlots(config, get).entries()) {
		const [x, y] = carSlotRect(i);
		if (slot === 'none') {
			continue;
		}
		canvas.part();
		if (slot === 'inside' || slot === 'outside' || slot === 'consumption') {
			const { label, text } = bydValue(read, slot);
			const shown = off ? '--' : text;
			canvas.box(x, y, 68, 76);
			centered(
				canvas,
				x + 34,
				y + 26,
				64,
				shown,
				fontFor(shown, 64, [FONT.num48, FONT.num32, FONT.num24]),
				off ? COLOR.gray : theme.text,
				theme.tile,
			);
			centered(canvas, x + 34, y + 58, 64, label, FONT.small, off ? COLOR.gray : theme.muted, theme.tile);
			continue;
		}
		const button = bydButton(theme, config, get, slot, asked);
		const color = off ? theme.tile : (button.color ?? theme.tile);
		const ink = off ? COLOR.gray : (button.ink ?? theme.text);
		canvas.box(x, y, 68, 76, color);
		centered(canvas, x + 34, y + 28, 32, symbolGlyph(button.symbol) ?? '', FONT.mdi, ink, color);
		centered(canvas, x + 34, y + 58, 64, busy === slot ? t('sendet') : button.label, FONT.small, ink, color);
		if (!off) {
			canvas.hit(x, y, 68, 76, slot);
		}
	}
	return canvas.build(title, off ? '' : (state.open ?? (state.charging ? t('Lädt') : t('Alles zu'))));
}

// the car from the side, filled up to its charge; made of strips, so it needs no picture
function sideCar(canvas: Canvas, x: number, y: number, w: number, level: number, color: number): void {
	const { round } = Math;
	const k = w / 92;
	const limit = x + (w * level) / 100;
	const at = (n: number): number => round(y + n * k);
	for (let i = 0; i < 16; i++) {
		const left = round(x + (24 - i * 0.7) * k);
		const right = round(x + (62 + i * 0.8) * k);
		const end = clamp(round(limit), left, right);
		const height = at(i + 1) - at(i);
		if (end > left) {
			canvas.fill(left, at(i), end - left, height, color);
		}
		if (end < right) {
			canvas.fill(end, at(i), right - end, height, COLOR.gray);
		}
	}
	const radius = round(7 * k);
	const body = round(20 * k);
	canvas.box(x, at(15), w, body, COLOR.gray, radius);
	if (level > 0) {
		const filled = round(Math.max(14 * k, (w * level) / 100));
		canvas.box(x, at(15), filled, body, color, radius);
		if (level < 96 && (w * level) / 100 > 16 * k) {
			// the charge ends in a straight edge
			canvas.fill(x + filled - round(8 * k), at(15), round(8 * k), body, color);
		}
	}
	canvas.fill(round(x + 27 * k), at(3), round(16 * k), round(11 * k), COLOR.glass);
	canvas.fill(round(x + 46 * k), at(3), round(15 * k), round(11 * k), COLOR.glass);
	for (const wheel of [19, 74]) {
		for (const [size, ink] of [
			[9, COLOR.ink],
			[4, COLOR.rim],
		]) {
			const r = round(size * k);
			canvas.box(round(x + wheel * k) - r, at(35) - r, 2 * r + 2, 2 * r + 2, ink, r);
		}
	}
}

function ownLine(state: CarState): { text: string; ink: 'red' | 'accent' | 'muted' } {
	if (state.level === undefined) {
		return { text: t('Auto meldet sich nicht'), ink: 'muted' };
	}
	if (state.charging) {
		const full = state.fullIn === undefined ? t('Lädt') : `${chargeText(state)} h`;
		return {
			text: state.power === undefined ? full : `${full} · ${formatValue(state.power, 'W', undefined)}`,
			ink: 'accent',
		};
	}
	if (state.level <= LOW_LEVEL) {
		return { text: t('Bald laden'), ink: 'red' };
	}
	return {
		text: state.plugged === undefined ? '' : state.plugged ? t('Angesteckt') : t('Nicht angesteckt'),
		ink: 'muted',
	};
}

function buildOwn(theme: Theme, title: string, config: CarConfig | undefined, get: Getter): DrawnPage {
	const canvas = new Canvas(theme);
	const state = carState(config, get);
	const off = state.level === undefined;
	canvas.box(AREA.left, AREA.top, AREA.width, 150, theme.tile, 16);
	canvas.text(36, 66, 196, 96, levelText(state), { font: FONT.num96 });
	const range = off ? t('Keine Daten') : state.range === undefined ? '' : t('%s Reichweite', kilometers(state.range));
	if (range) {
		canvas.text(36, 155, 196, 22, range, { font: fontFor(range, 196, [FONT.text, FONT.small]) });
	}
	const line = ownLine(state);
	if (line.text) {
		const color = { red: COLOR.red, accent: theme.accent, muted: theme.muted }[line.ink];
		canvas.text(36, 181, 196, 18, line.text, { font: FONT.small, color });
	}
	sideCar(canvas, 236, 92, 204, state.level ?? 0, state.charging ? theme.accent : levelColor(theme, state.level));

	const values = (config?.values ?? []).slice(0, CAR_VALUES);
	for (const [i, entry] of values.entries()) {
		const [x, , width] = carValueRect(i, values.length);
		const value = entry.id ? (get(entry.id) ?? undefined) : undefined;
		const on = value === undefined ? undefined : flag(value);
		const text =
			typeof value === 'boolean' && (value ? entry.onText : entry.offText)
				? value
					? entry.onText!
					: entry.offText!
				: formatValue(value, entry.unit, entry.decimals).replace(/^\d{5,}/, digits =>
						thousands(Number(digits)),
					);
		const alert = on !== undefined && !!entry.alert && on === (entry.alert === 'true');
		const bg = alert ? COLOR.red : theme.tile;
		canvas.part().box(x, 222, width, 82, bg);
		canvas.text(x + 12, 233, width - 16, 18, entry.name, {
			font: FONT.small,
			color: alert ? theme.text : theme.muted,
			bg,
		});
		canvas.text(x + 12, 264, width - 16, 24, text, {
			font: fontFor(text, width - 16, [FONT.num32, FONT.small]),
			bg,
		});
	}
	const chip = off
		? ''
		: state.charging
			? t('Lädt')
			: state.locked === undefined
				? ''
				: state.locked
					? t('Verriegelt')
					: t('Offen');
	return canvas.build(title, chip);
}

/**
 * The car page.
 *
 * @param theme colors of the panel
 * @param title name of the page
 * @param config settings of the page
 * @param get current value of a datapoint
 * @param memory what the page remembers
 * @param now current time in milliseconds
 */
export function buildCarPage(
	theme: Theme,
	title: string,
	config: CarConfig | undefined,
	get: Getter,
	memory: CarMemory = newCarMemory(),
	now: number = Date.now(),
): DrawnPage {
	return isByd(config) ? buildByd(theme, title, config, get, memory, now) : buildOwn(theme, title, config, get);
}

/**
 * The climate of the car: temperature and time, then start.
 *
 * @param theme colors of the panel
 * @param config settings of the page
 * @param get current value of a datapoint
 * @param memory what the page remembers
 * @param now current time in milliseconds
 */
export function buildCarClimate(
	theme: Theme,
	config: CarConfig | undefined,
	get: Getter,
	memory: CarMemory,
	now: number = Date.now(),
): DrawnPage {
	const canvas = new Canvas(theme);
	const read = reader(config, get);
	const off = carState(config, get).level === undefined;
	const busy = busyKey(config, memory, get, now) === 'climate';
	const { temperature, minutes, on, run } = climateOf(config, memory, get, now);
	const { min, max } = CAR_TEMPERATURE;
	const ink = off ? COLOR.gray : theme.text;
	const inside = numberOf(read(B.inside));

	canvas.box(20, 64, 212, 172, theme.tile, 16);
	canvas.text(34, 75, 90, 18, t('Temperatur'), { font: FONT.small, color: theme.muted });
	canvas.text(126, 75, 92, 18, t('innen %s', off || inside === undefined ? '--' : `${Math.round(inside)}°`), {
		font: FONT.small,
		color: theme.muted,
		align: ALIGN.right,
	});
	canvas.text(66, 102, 120, 48, off ? '--' : `${temperature}°`, {
		font: FONT.num48,
		color: ink,
		align: ALIGN.center,
	});
	const warmth = temperature <= 19 ? theme.info : temperature >= 24 ? theme.accent : theme.ok;
	for (let i = 0; i <= max - min; i++) {
		canvas.fill(39 + Math.round(i * 10.3), 158, 7, 6, !off && i <= temperature - min ? warmth : theme.tileAlt);
	}
	const step = (x: number, action: string, works: boolean): void => {
		canvas.box(x, 174, 92, 54, theme.tileAlt);
		const color = works ? ink : COLOR.gray;
		canvas.fill(x + 36, 199, 20, 4, color);
		if (action === 'warmer') {
			canvas.fill(x + 44, 191, 4, 20, color);
		}
		if (!off) {
			canvas.hit(x, 174, 92, 54, action);
		}
	};
	step(30, 'colder', temperature > min);
	step(130, 'warmer', temperature < max);

	canvas.part().box(240, 64, 220, 172, theme.tile, 16);
	canvas.text(254, 75, 192, 18, t('Dauer in Minuten'), { font: FONT.small, color: theme.muted });
	CAR_MINUTES.forEach((entry, i) => {
		const first = i < 3;
		const x = first ? 250 + i * 68 : 250 + (i - 3) * 102;
		const y = first ? 100 : 168;
		const w = first ? 64 : 98;
		const chosen = entry === minutes && !off;
		const bg = chosen ? theme.text : theme.tileAlt;
		canvas.box(x, y, w, 60, bg, 12);
		centered(canvas, x + w / 2, y + 30, w - 8, String(entry), FONT.num32, chosen ? COLOR.ink : ink, bg);
		if (!off) {
			canvas.hit(x, y, w, 60, `minutes:${entry}`);
		}
	});

	const stays = on && !run?.changed;
	const label = off
		? t('Auto meldet sich nicht')
		: busy
			? t('sendet …')
			: !on
				? t('Starten')
				: stays
					? t('Ausschalten')
					: t('Übernehmen');
	const bg = off || (stays && !busy) ? theme.tile : busy ? theme.tileAlt : theme.accent;
	const color = off ? COLOR.gray : bg === theme.accent ? theme.onAccent : theme.text;
	canvas.part().box(20, 244, 440, 60, bg);
	centered(canvas, 46, 274, 32, symbolGlyph('fan') ?? '', FONT.mdi, color, bg);
	canvas.text(72, 263, off ? 374 : 180, 22, label, { font: FONT.text, color, bg });
	if (!off && !busy) {
		const text = !stays
			? `${temperature}° · ${minutes} min`
			: run
				? `${run.temperature}° · ${t('noch %s min', run.left)}`
				: t('über die App gestartet');
		canvas.text(256, 263, 190, 22, text, {
			font: fontFor(text, 190, [FONT.text, FONT.small]),
			color: bg === theme.accent ? theme.onAccent : theme.muted,
			bg,
			align: ALIGN.right,
		});
	}
	if (!off) {
		canvas.hit(20, 244, 440, 60, 'go');
	}
	return canvas.build(
		t('KLIMA'),
		off ? t('Keine Daten') : busy ? t('sendet …') : !on ? t('Aus') : run ? t('noch %s min', run.left) : t('läuft'),
	);
}
