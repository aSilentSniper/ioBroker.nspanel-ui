/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Energy page with sun, storage, grid, house and car: as a flow of energy, as a drawn house or as tiles.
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
} from './draw';
import { decimal, t } from './i18n';
import type { EnergyConfig, EnergyPart, WallboxConfig } from './pages';
import { wallboxState, type WallboxState } from './powerpage';
import { hexToRgb565, INK_ON_COLOR } from './protocol';
import { symbolGlyph, type SymbolName } from './symbols';

/** less than this counts as nothing: meters never stand still at 0 W */
const IDLE_WATTS = 25;
/** from here on a pipe gets wider */
const MEDIUM_WATTS = 1500;
const HIGH_WATTS = 5000;
/** a storage below this is drawn in red */
const LOW_CHARGE = 15;
/** the dashes on the pipes: length, distance and how far they go with every step */
const DASH = { length: 10, every: 40, step: 10 };
/** place a pipe takes, whatever its width: so it can be drawn anew without leaving anything behind */
const PIPE_SPACE = 10;
/** middle of Germany, if ioBroker does not know where it is */
export const DEFAULT_POSITION = { latitude: 51, longitude: 10 };

export type Sky = 'day' | 'dusk' | 'night';

/** what is not in a datapoint */
export interface EnergyScene {
	/** counts up while the page is shown: the dashes move with it */
	step?: number;
	sky?: Sky;
	/** average of every hour of today, for the chart of the tiles */
	hours?: (number | undefined)[];
	/** settings of the wallbox page the car belongs to */
	wallbox?: WallboxConfig;
	/** worked out before: the preview in the admin also draws devices that are not set up */
	flow?: EnergyFlow;
}

export interface EnergyFlow {
	/** watts; undefined without a value */
	pv?: number;
	/** above 0: from the grid */
	grid?: number;
	/** above 0: the storage is charging */
	battery?: number;
	/** charge of the storage in percent */
	soc?: number;
	car?: number;
	carState?: WallboxState;
	/** without the car */
	house?: number;
	/** share of the consumption that does not come from the grid, in percent */
	autark?: number;
}

/**
 * Which devices are set up.
 *
 * @param config settings
 * @param wallbox settings of the linked wallbox page
 */
export function energyParts(config: EnergyConfig | undefined, wallbox?: WallboxConfig): Record<EnergyPart, boolean> {
	return {
		pv: !!config?.pvId,
		battery: !!config?.batteryId || !!config?.socId,
		grid: !!config?.gridId,
		house: true,
		car: !!config?.carId || !!wallbox,
	};
}

/**
 * Height of the sun over the horizon in degrees, exact to about one degree.
 *
 * @param now current time
 * @param latitude place
 * @param longitude place
 */
export function sunHeight(now: Date, latitude: number, longitude: number): number {
	const rad = Math.PI / 180;
	const start = Date.UTC(now.getUTCFullYear(), 0, 0);
	const day = (now.getTime() - start) / 86_400_000;
	const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10));
	const hours = now.getUTCHours() + now.getUTCMinutes() / 60 + longitude / 15;
	const angle = (hours - 12) * 15;
	return (
		Math.asin(
			Math.sin(latitude * rad) * Math.sin(declination * rad) +
				Math.cos(latitude * rad) * Math.cos(declination * rad) * Math.cos(angle * rad),
		) / rad
	);
}

/**
 * Sky of the drawn house.
 *
 * @param now current time
 * @param position place of ioBroker
 * @param position.latitude latitude
 * @param position.longitude longitude
 */
export function skyAt(now: Date, position: { latitude: number; longitude: number } = DEFAULT_POSITION): Sky {
	const height = sunHeight(now, position.latitude, position.longitude);
	return height > 4 ? 'day' : height > -6 ? 'dusk' : 'night';
}

/**
 * Average of every hour of today.
 *
 * @param entries values of the history adapter
 * @param midnight start of the day in ms
 */
export function hoursOfDay(entries: { ts: number; val: unknown }[], midnight: number): (number | undefined)[] {
	const sums = Array.from({ length: 24 }, () => ({ sum: 0, count: 0 }));
	for (const entry of entries) {
		const value = numberOf(entry.val as StateValue);
		const hour = Math.floor((entry.ts - midnight) / 3_600_000);
		if (value !== undefined && hour >= 0 && hour < 24) {
			sums[hour].sum += value;
			sums[hour].count++;
		}
	}
	return sums.map(({ sum, count }) => (count > 0 ? sum / count : undefined));
}

/**
 * The datapoint whose day the tiles show, if a history adapter is set.
 *
 * @param config settings
 */
export function historyIdOf(config: EnergyConfig | undefined): string | undefined {
	return config?.view === 'tiles' && config.history?.trim()
		? config.pvId || config.houseId || config.gridId || undefined
		: undefined;
}

/**
 * Do the dashes of this page move?
 *
 * @param config settings
 */
export function energyMoves(config: EnergyConfig | undefined): boolean {
	return (config?.view === 'flow' || config?.view === 'house') && config.motion !== false;
}

/**
 * All powers in watts, with what follows from them.
 *
 * @param config settings
 * @param get current value of a datapoint
 * @param wallbox settings of the linked wallbox page
 */
export function energyFlow(config: EnergyConfig | undefined, get: Getter, wallbox?: WallboxConfig): EnergyFlow {
	const factor = config?.powerUnit === 'kW' ? 1000 : 1;
	const watts = (id: string | undefined, invert?: boolean): number | undefined => {
		const value = id ? numberOf(get(id)) : undefined;
		return value === undefined ? undefined : value * factor * (invert ? -1 : 1);
	};
	const pv = watts(config?.pvId);
	const grid = watts(config?.gridId, config?.gridInvert);
	const battery = watts(config?.batteryId, config?.batteryInvert);
	const charge = config?.socId ? numberOf(get(config.socId)) : undefined;
	const box = wallbox ? wallboxState(wallbox, get) : undefined;
	const car = config?.carId ? watts(config.carId) : box?.kilowatts === undefined ? undefined : box.kilowatts * 1000;
	// a datapoint without a value must not count as 0: the result would look right and be wrong
	const carUnknown = car === undefined && !!(config?.carId || wallbox?.powerId);
	const unknown =
		carUnknown ||
		(!!config?.pvId && pv === undefined) ||
		(!!config?.gridId && grid === undefined) ||
		(!!config?.batteryId && battery === undefined);
	let house = watts(config?.houseId);
	if (house !== undefined) {
		house -= config?.houseWithCar ? (car ?? 0) : 0;
	} else if (!config?.houseId && !unknown && (pv !== undefined || grid !== undefined)) {
		house = (pv ?? 0) + (grid ?? 0) - (battery ?? 0) - (car ?? 0);
	}
	house = house === undefined ? undefined : Math.max(0, house);
	const apart = carUnknown && !(config?.houseId && config.houseWithCar);
	const used = house === undefined || apart ? 0 : house + Math.max(0, car ?? 0);
	return {
		pv: pv === undefined ? undefined : Math.max(0, pv),
		grid,
		battery,
		soc: charge === undefined ? undefined : clamp(Math.round(charge), 0, 100),
		car: car === undefined ? undefined : Math.max(0, car),
		carState: box && (wallbox?.stateId || wallbox?.connectedId || wallbox?.chargingId) ? box.state : undefined,
		house,
		autark:
			(config?.pvId || config?.batteryId) && grid !== undefined && used > 0
				? Math.round(100 * (1 - clamp(grid / used, 0, 1)))
				: undefined,
	};
}

/**
 * Watts below 1000, from there on kilowatts.
 *
 * @param watts power, shown without its sign
 */
export function powerText(watts: number | undefined): string {
	if (watts === undefined) {
		return '--';
	}
	const power = Math.round(Math.abs(watts));
	return power >= 1000 ? `${decimal((power / 1000).toFixed(1))} kW` : `${power} W`;
}

const flows = (watts: number | undefined): boolean => Math.abs(watts ?? 0) >= IDLE_WATTS;

/** nothing flows, or nobody knows */
const idle = (watts: number | undefined): string => (watts === undefined ? t('keine Daten') : t('ruht'));

function gridWord(watts: number | undefined): string {
	return !flows(watts) ? t('Netz') : watts! < 0 ? t('speist ein') : t('Bezug');
}

function carWord(flow: EnergyFlow): string {
	if (flow.carState === 'error') {
		return t('Fehler');
	}
	if (flows(flow.car)) {
		return t('lädt');
	}
	return flow.carState === 'none' ? t('kein Auto') : flow.carState ? t('bereit') : t('Auto');
}

/**
 * What a device does right now, in one word.
 *
 * @param flow powers
 * @param part the device
 */
export function energyWord(flow: EnergyFlow, part: EnergyPart): string {
	switch (part) {
		case 'pv':
			return flows(flow.pv) ? t('erzeugt') : idle(flow.pv);
		case 'battery':
			return !flows(flow.battery) ? idle(flow.battery) : flow.battery! > 0 ? t('lädt') : t('liefert');
		case 'grid':
			return flows(flow.grid) ? gridWord(flow.grid) : idle(flow.grid);
		case 'car':
			return carWord(flow) === t('Auto') ? idle(flow.car) : carWord(flow);
		default:
			return flow.house === undefined ? t('keine Daten') : '';
	}
}

/** a page without any device: says what to do instead of looking broken */
function emptyNote(canvas: Canvas, x: number, y: number, bg: number): void {
	const { theme } = canvas;
	word(canvas, x, y, 300, 18, t('Noch keine Datenpunkte'), FONT.small, theme.text, bg);
	word(canvas, x, y + 19, 300, 18, t('Im Admin unter „Seiten“ einrichten'), FONT.small, theme.muted, bg);
}

/** today in kWh, only what has a datapoint */
function today(config: EnergyConfig | undefined, get: Getter): { label: string; value: string }[] {
	const rows: [string, string | undefined][] = [
		[t('Erzeugt'), config?.pvTodayId],
		[t('Verbraucht'), config?.todayId],
		[t('Ins Auto'), config?.carTodayId],
		[t('Eingespeist'), config?.feedTodayId],
	];
	return rows.flatMap(([label, id]) => {
		if (!id) {
			return [];
		}
		const value = numberOf(get(id));
		return [{ label, value: value === undefined ? '--' : `${decimal(value.toFixed(value < 100 ? 1 : 0))} kWh` }];
	});
}

interface Colors {
	pv: number;
	battery: number;
	grid: number;
	car: number;
}
const colorsOf = (theme: Theme): Colors => ({
	pv: theme.warn,
	battery: theme.ok,
	grid: theme.info,
	car: theme.accent,
});

type Point = [x: number, y: number];

/** text around a middle, on its own so it can change alone */
function word(
	canvas: Canvas,
	x: number,
	y: number,
	w: number,
	h: number,
	text: string,
	font: Font,
	color: number,
	bg: number,
): void {
	canvas.part().text(x - w / 2, y - h / 2, w, h, text, { font, color, bg, align: ALIGN.center });
}

function symbol(canvas: Canvas, x: number, y: number, name: SymbolName, color: number, bg: number): void {
	canvas.text(x - 16, y - 16, 32, 32, symbolGlyph(name) ?? '', { font: FONT.mdi, color, bg, align: ALIGN.center });
}

/** the share of the own energy at the top right; the chip of the header would redraw the whole page */
function autarkChip(canvas: Canvas, autark: number | undefined): void {
	if (autark === undefined) {
		return;
	}
	const { theme } = canvas;
	canvas.part().box(334, 16, 126, 32, theme.tile, 10);
	word(canvas, 397, 32, 110, 20, t('%s % autark', autark), FONT.small, theme.text, theme.tile);
}

/**
 * A pipe with one or two straight pieces, from a device to the house. It always paints its whole place.
 *
 * @param canvas where to draw
 * @param points corners, starting at the device; the first piece is horizontal, the second one vertical
 * @param watts power in it
 * @param color color while something flows
 * @param toHouse direction
 * @param step position of the dashes, undefined = arrows that stand still
 * @param bg color around it
 */
function pipe(
	canvas: Canvas,
	points: Point[],
	watts: number,
	color: number,
	toHouse: boolean,
	step: number | undefined,
	bg: number,
): void {
	const power = Math.abs(watts);
	const on = power >= IDLE_WATTS;
	const width = !on ? 2 : power > HIGH_WATTS ? 8 : power > MEDIUM_WATTS ? 6 : 4;
	const half = width / 2;
	const space = PIPE_SPACE / 2;
	const shade = on ? color : canvas.theme.tileAlt;
	const area = (x1: number, y1: number, x2: number, y2: number, fill: number): void => {
		if (x1 !== x2 && y1 !== y2) {
			canvas.fill(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1), fill);
		}
	};
	canvas.part();
	const [[x0, y0], [x1, y1], last] = points;
	const right = Math.sign(x1 - x0);
	if (last) {
		const down = Math.sign(last[1] - y1);
		// the space beside the pipe, then the pipe: no pixel is painted twice, so nothing flickers
		area(x0, y0 - down * space, x1 + right * space, y0 - down * half, bg);
		area(x0, y0 + down * half, x1 - right * half, y0 + down * space, bg);
		area(x1 + right * half, y0 - down * half, x1 + right * space, last[1], bg);
		area(x1 - right * space, y0 + down * space, x1 - right * half, last[1], bg);
		// only this part is sent when the dashes move
		canvas.part();
		area(x0, y0 - half, x1 + right * half, y0 + half, shade);
		area(x1 - half, y0 + down * half, x1 + half, last[1], shade);
	} else {
		area(x0, y0 - space, x1, y0 - half, bg);
		area(x0, y0 + half, x1, y0 + space, bg);
		canvas.part();
		area(x0, y0 - half, x1, y0 + half, shade);
	}
	if (!on) {
		return;
	}
	const first = Math.abs(x1 - x0);
	const second = last ? Math.abs(last[1] - y1) : 0;
	const length = first + second;
	const shift = ((step ?? 0) * DASH.step) % DASH.every;
	const dash = canvas.theme.text;
	for (let i = 0; i < length / DASH.every + 1; i++) {
		const along = i * DASH.every + shift;
		const from = toHouse ? along : length - along - DASH.length;
		if (from < 0 || from + DASH.length > length) {
			continue;
		}
		if (from + DASH.length <= first) {
			const x = x0 + right * from;
			area(x, y0 - half, x + right * DASH.length, y0 + half, dash);
		} else if (last && from >= first + half) {
			const down = Math.sign(last[1] - y1);
			const y = y1 + down * (from - first);
			area(x1 - half, y, x1 + half, y + down * DASH.length, dash);
		}
	}
}

interface Look {
	canvas: Canvas;
	flow: EnergyFlow;
	parts: Record<EnergyPart, boolean>;
	colors: Colors;
	config: EnergyConfig | undefined;
	get: Getter;
	scene: EnergyScene;
	/** a tap on this place opens the page of the device */
	link: (part: EnergyPart, x: number, y: number, w: number, h: number) => void;
}

const NODE = { radius: 52, ring: 4 };
const HOUSE = { x: 240, y: 184, radius: 62 };

/** A: the house in the middle, a pipe to every device */
function drawFlow(look: Look): void {
	const { canvas, flow, parts, colors, config, get, scene, link } = look;
	const { theme } = canvas;
	const left: EnergyPart[] = [];
	const right: EnergyPart[] = [];
	if (parts.pv) {
		left.push('pv');
	}
	if (parts.battery) {
		right.push('battery');
	}
	if (parts.car) {
		right.push('car');
	}
	if (parts.grid) {
		// nothing on the right: sun and grid face each other
		(right.length === 0 && left.length > 0 ? right : left).push('grid');
	}
	const circle = (x: number, y: number, radius: number, color: number): void => {
		canvas.box(x - radius, y - radius, 2 * radius, 2 * radius, color, radius);
	};
	const nodeOf = (part: EnergyPart): { on: boolean; icon: SymbolName; value: string; text: string } => {
		switch (part) {
			case 'pv':
				return { on: flows(flow.pv), icon: 'solar-panel', value: powerText(flow.pv), text: t('Sonne') };
			case 'battery': {
				const on = flows(flow.battery);
				const power = on ? `${flow.battery! > 0 ? '+' : '-'} ${powerText(flow.battery)}` : t('Speicher');
				return {
					on,
					icon: on && flow.battery! > 0 ? 'battery-charging' : 'battery',
					value: config?.socId ? `${flow.soc ?? '--'} %` : powerText(flow.battery),
					text: config?.socId ? power : !on ? power : flow.battery! > 0 ? t('lädt') : t('liefert'),
				};
			}
			case 'car':
				return { on: flows(flow.car), icon: 'car-electric', value: powerText(flow.car), text: carWord(flow) };
			default:
				return {
					on: flows(flow.grid),
					icon: 'transmission-tower',
					value: powerText(flow.grid),
					text: gridWord(flow.grid),
				};
		}
	};
	const column = (list: EnergyPart[], x: number, side: 1 | -1): void => {
		list.forEach((part, i) => {
			const y = list.length === 1 ? HOUSE.y : i === 0 ? 116 : 252;
			const node = nodeOf(part);
			const color = colors[part as keyof Colors];
			canvas.part();
			circle(x, y, NODE.radius, node.on ? color : theme.tileAlt);
			circle(x, y, NODE.radius - NODE.ring, theme.tile);
			symbol(canvas, x, y - 26, node.icon, node.on ? color : theme.muted, theme.tile);
			word(canvas, x, y + 3, 84, 26, node.value, FONT.num24, theme.text, theme.tile);
			word(canvas, x, y + 25, 68, 18, node.text, FONT.small, theme.muted, theme.tile);
			const edge = x + side * (NODE.radius + (side > 0 ? 2 : 1));
			const points: Point[] =
				list.length === 1
					? [
							[edge, y],
							[HOUSE.x - side * (HOUSE.radius + (side > 0 ? 1 : 2)), y],
						]
					: [
							[edge, y],
							[HOUSE.x - side * 24, y],
							[HOUSE.x - side * 24, y < HOUSE.y ? 124 : 246],
						];
			const watts = flow[part as keyof Colors] ?? 0;
			const toHouse = part === 'pv' || (part === 'grid' && watts > 0) || (part === 'battery' && watts < 0);
			pipe(canvas, points, watts, color, toHouse, scene.step, theme.bg);
			link(part, x - NODE.radius, y - NODE.radius, 2 * NODE.radius, 2 * NODE.radius);
		});
	};
	canvas.part();
	circle(HOUSE.x, HOUSE.y, HOUSE.radius, theme.tileAlt);
	circle(HOUSE.x, HOUSE.y, HOUSE.radius - NODE.ring, theme.tile);
	symbol(canvas, HOUSE.x, HOUSE.y - 38, 'home', theme.text, theme.tile);
	const used = powerText(flow.house);
	word(
		canvas,
		HOUSE.x,
		HOUSE.y + 4,
		106,
		48,
		used,
		fontFor(used, 106, [FONT.num48, FONT.num32, FONT.num24]),
		theme.text,
		theme.tile,
	);
	word(canvas, HOUSE.x, HOUSE.y + 39, 60, 18, t('Haus'), FONT.small, theme.muted, theme.tile);
	link('house', HOUSE.x - HOUSE.radius, HOUSE.y - HOUSE.radius, 2 * HOUSE.radius, 2 * HOUSE.radius);
	column(left, 76, 1);
	column(right, 404, -1);
	const day = today(config, get)[0];
	if (day) {
		word(canvas, HOUSE.x, 276, 200, 18, t('Heute'), FONT.small, theme.muted, theme.bg);
		word(
			canvas,
			HOUSE.x,
			294,
			200,
			18,
			`${day.value} ${day.label.toLowerCase()}`,
			FONT.small,
			theme.text,
			theme.bg,
		);
	}
}

/** colors of the drawn house by the time of day */
const SKIES: Record<Sky, Record<'sky' | 'soft' | 'grass' | 'wall' | 'roof' | 'glass' | 'mast' | 'ink', string>> = {
	day: {
		sky: '#1D5C8C',
		soft: '#D6E8F5',
		grass: '#23492F',
		wall: '#D9D2C4',
		roof: '#7A3B2B',
		glass: '#7FB4D6',
		mast: '#C5D6E2',
		ink: '#14171C',
	},
	dusk: {
		sky: '#4A2F4F',
		soft: '#D3C8D6',
		grass: '#24372B',
		wall: '#A3968F',
		roof: '#4B2A26',
		glass: '#FFD978',
		mast: '#A79CB0',
		ink: '#14171C',
	},
	night: {
		sky: '#101A33',
		soft: '#C3C8D4',
		grass: '#15261E',
		wall: '#59606E',
		roof: '#4B2A26',
		glass: '#FFD978',
		mast: '#8790A3',
		ink: '#F2F3F5',
	},
};
const STARS: Point[] = [
	[52, 136],
	[160, 80],
	[176, 98],
	[300, 76],
	[340, 104],
	[436, 120],
	[404, 82],
];
const ROOF = { x: 232, top: 88, bottom: 154, half: 96 };
const GROUND = 238;

/** the house without anything that changes with a value */
function drawScene(look: Look, sky: Sky, color: (name: keyof (typeof SKIES)['day']) => number): void {
	const { canvas, parts } = look;
	const { theme } = canvas;
	canvas.part().box(AREA.left, AREA.top, AREA.width, AREA.bottom - AREA.top, theme.tile);
	canvas.box(AREA.left, AREA.top, AREA.width, 60, color('sky'));
	canvas.fill(AREA.left, 84, AREA.width, 148, color('sky'));
	canvas.fill(AREA.left, 232, AREA.width, 22, color('grass'));
	if (sky !== 'day') {
		for (const [x, y] of STARS) {
			canvas.fill(x, y, 2, 2, color('soft'));
		}
	}
	if (sky === 'night') {
		canvas.box(34, 78, 28, 28, hexToRgb565('#D7DCE8'), 14).box(42, 75, 24, 24, color('sky'), 12);
	} else {
		canvas.box(34, 78, 28, 28, theme.warn, 14);
		for (let i = 0; i < 8; i++) {
			const angle = (i * Math.PI) / 4;
			const at = (radius: number): Point => [
				Math.round(48 + radius * Math.cos(angle)),
				Math.round(92 + radius * Math.sin(angle)),
			];
			canvas.line(...at(19), ...at(25), theme.warn);
		}
	}
	const slope = (y: number): number => Math.round(((y - ROOF.top) / (ROOF.bottom - ROOF.top)) * ROOF.half);
	for (let y = ROOF.top; y < ROOF.bottom; y += 3) {
		canvas.fill(ROOF.x - slope(y) - 2, y, 2 * slope(y) + 4, 3, color('roof'));
	}
	if (parts.pv) {
		const panel = hexToRgb565('#15305F');
		for (let y = ROOF.top + 18; y < ROOF.bottom - 9; y += 3) {
			// a gap between the rows
			if ((y - ROOF.top - 18) % 15 < 12) {
				canvas.fill(ROOF.x - slope(y) + 8, y, 2 * slope(y) - 16, 3, panel);
			}
		}
		for (const dx of [-52, -26, 0, 26, 52]) {
			const top = Math.max(
				ROOF.top + 18,
				ROOF.top + Math.round(((Math.abs(dx) + 8) / ROOF.half) * (ROOF.bottom - ROOF.top)),
			);
			canvas.fill(ROOF.x + dx - 1, top, 2, ROOF.bottom - 10 - top, hexToRgb565('#5F86C4'));
		}
	}
	const wall = color('wall');
	canvas.fill(152, 154, 160, 86, wall);
	canvas.fill(164, 166, 26, 24, color('glass')).fill(176, 166, 2, 24, wall).fill(164, 177, 26, 2, wall);
	canvas.fill(164, 202, 24, 38, color('roof')).fill(182, 220, 3, 3, wall);
	if (parts.battery) {
		canvas.fill(288, 170, 10, 6, theme.muted).box(280, 175, 26, 60, theme.muted, 6);
	}
	if (parts.grid) {
		const mast = color('mast');
		const x = 62;
		canvas
			.line(x - 13, 240, x - 3, 158, mast)
			.line(x + 13, 240, x + 3, 158, mast)
			.line(x - 10, 216, x + 7, 190, mast)
			.line(x + 10, 216, x - 7, 190, mast)
			.line(x - 18, 172, x + 18, 172, mast)
			.line(x - 14, 184, x + 14, 184, mast)
			.line(x - 3, 158, x + 3, 158, mast);
	}
	if (parts.car) {
		canvas.box(330, 176, 14, 24, theme.text, 3).fill(336, 201, 2, 31, color('mast'));
	}
}

/** B: a drawn house with its roof, storage, car and the grid */
function drawHouse(look: Look): void {
	const { canvas, flow, parts, colors, config, get, scene, link } = look;
	const { theme } = canvas;
	const sky = scene.sky ?? 'day';
	const color = (name: keyof (typeof SKIES)['day']): number => hexToRgb565(SKIES[sky][name]);
	drawScene(look, sky, color);
	const [air, soft, wall, ink, grass] = [color('sky'), color('soft'), color('wall'), color('ink'), color('grass')];
	const left = (y: number, h: number, text: string, font: Font, shade: number): void => {
		canvas.part().text(84, y - h / 2, 66, h, text, { font, color: shade, bg: air });
	};
	if (parts.pv) {
		left(84, 18, t('Sonne'), FONT.small, soft);
		left(105, 24, powerText(flow.pv), FONT.num24, theme.text);
		link('pv', 20, 64, 212, 88);
	}
	if (parts.grid) {
		left(180, 18, gridWord(flow.grid), FONT.small, soft);
		left(201, 24, powerText(flow.grid), FONT.num24, theme.text);
		pipe(
			canvas,
			[
				[78, GROUND],
				[151, GROUND],
			],
			flow.grid ?? 0,
			colors.grid,
			(flow.grid ?? 0) > 0,
			scene.step,
			grass,
		);
		link('grid', 20, 156, 131, 90);
	}
	const middle = parts.battery ? 235 : 250;
	word(canvas, middle, 170, 84, 18, t('Haus'), FONT.small, ink, wall);
	word(canvas, middle, 191, 84, 24, powerText(flow.house), FONT.num24, ink, wall);
	link('house', 152, 154, 160, 86);
	if (parts.battery) {
		const on = flows(flow.battery);
		const state = !on ? t('Speicher') : flow.battery! > 0 ? t('lädt') : t('liefert');
		word(
			canvas,
			middle,
			212,
			84,
			18,
			config?.socId ? `${flow.soc ?? '--'} %` : powerText(flow.battery),
			FONT.small,
			ink,
			wall,
		);
		word(canvas, middle, 229, 84, 16, state, FONT.small, ink, wall);
		const charge = Math.round((48 * (flow.soc ?? 0)) / 100);
		const dark = hexToRgb565('#14171C');
		canvas.part().fill(283, 178, 20, 54 - 3 - charge, dark);
		if (charge > 0) {
			canvas.fill(283, 229 - charge, 2, charge, dark).fill(301, 229 - charge, 2, charge, dark);
			canvas.fill(285, 229 - charge, 16, charge, (flow.soc ?? 0) <= LOW_CHARGE ? theme.alarm : theme.ok);
		}
		canvas.fill(283, 229, 20, 3, dark);
		link('battery', 268, 160, 50, 80);
	}
	if (parts.car) {
		const charging = flows(flow.car);
		const gone = flow.carState === 'none' && !charging;
		pipe(
			canvas,
			[
				[352, GROUND],
				[314, GROUND],
			],
			gone ? 0 : (flow.car ?? 0),
			colors.car,
			false,
			scene.step,
			grass,
		);
		canvas.part().fill(334, 181, 6, 6, flow.carState === 'error' ? theme.alarm : charging ? theme.ok : theme.muted);
		// the car always paints its place: it may drive away
		canvas.part().fill(356, 194, 96, 38, air).fill(356, 232, 96, 10, grass);
		if (!gone) {
			const paint = charging ? colors.car : hexToRgb565('#8C95A5');
			const glass = hexToRgb565('#17324A');
			const tire = hexToRgb565('#14171C');
			for (let i = 0; i < 16; i += 2) {
				canvas.fill(Math.round(382 - i * 0.7), 196 + i, Math.round(38 + i * 1.5), 2, paint);
			}
			canvas.fill(385, 199, 16, 12, glass).fill(404, 199, 14, 12, glass);
			canvas.box(358, 211, 91, 19, paint, 8);
			for (const x of [376, 432]) {
				canvas.box(x - 9, 222, 18, 18, tire, 9).box(x - 4, 227, 8, 8, color('mast'), 4);
			}
		}
		const state = charging ? t('Auto lädt') : flow.carState === 'ready' ? t('Auto bereit') : carWord(flow);
		word(canvas, 404, 152, 108, 18, state, FONT.small, soft, air);
		word(canvas, 404, 173, 108, 24, powerText(flow.car), FONT.num24, theme.text, air);
		link('car', 322, 142, 138, 100);
	}
	const days = today(config, get);
	const width = AREA.width / Math.max(1, days.length);
	days.forEach((day, i) => {
		const x = Math.round(AREA.left + width * (i + 0.5));
		word(canvas, x, 267, 104, 18, day.label, FONT.small, theme.muted, theme.tile);
		word(canvas, x, 288, 104, 24, day.value, FONT.num24, theme.text, theme.tile);
	});
}

/** C: the consumption and where it comes from, and a tile for every device */
function drawTiles(look: Look): void {
	const { canvas, flow, parts, colors, config, get, scene, link } = look;
	const { theme } = canvas;
	const black = hexToRgb565(INK_ON_COLOR);
	const list: { part: EnergyPart; label: string; value: string; text: string; on: boolean; icon: SymbolName }[] = [];
	if (parts.pv) {
		const on = flows(flow.pv);
		list.push({
			part: 'pv',
			label: t('Sonne'),
			value: powerText(flow.pv),
			text: energyWord(flow, 'pv'),
			on,
			icon: 'solar-panel',
		});
	}
	if (parts.battery) {
		const on = flows(flow.battery);
		// only the charge is set: nothing to say about the power
		const state = !on && !config?.batteryId && flow.soc !== undefined ? '' : energyWord(flow, 'battery');
		const long = `${state} ${powerText(flow.battery)}`;
		// a long word makes room for the sign
		const short = `${(flow.battery ?? 0) > 0 ? '+' : '-'} ${powerText(flow.battery)}`;
		list.push({
			part: 'battery',
			label: t('Speicher'),
			value: config?.socId ? `${flow.soc ?? '--'} %` : powerText(flow.battery),
			text: on && config?.socId ? (textWidth(long, FONT.small) <= 88 ? long : short) : state,
			on,
			icon: 'battery',
		});
	}
	if (parts.grid) {
		const on = flows(flow.grid);
		list.push({
			part: 'grid',
			label: t('Netz'),
			value: powerText(flow.grid),
			text: energyWord(flow, 'grid'),
			on,
			icon: 'transmission-tower',
		});
	}
	if (parts.car) {
		list.push({
			part: 'car',
			label: t('Auto'),
			value: powerText(flow.car),
			text: energyWord(flow, 'car'),
			on: flows(flow.car),
			icon: 'car-electric',
		});
	}
	const cardWidth = list.length > 0 ? 212 : AREA.width;
	const used = flow.house === undefined && flow.car === undefined ? undefined : (flow.house ?? 0) + (flow.car ?? 0);
	canvas.part().box(AREA.left, AREA.top, cardWidth, AREA.bottom - AREA.top);
	canvas.text(34, 73, 184, 18, t('Verbrauch jetzt'), { font: FONT.small, color: theme.muted });
	canvas.part().text(34, 91, 184, 48, powerText(used), { font: FONT.num48 });
	const sources: [string, number, number][] = (
		[
			[t('Sonne'), Math.min(flow.pv ?? 0, used ?? 0), colors.pv],
			[t('Speicher'), Math.max(0, -(flow.battery ?? 0)), colors.battery],
			[t('Netz'), Math.max(0, flow.grid ?? 0), colors.grid],
		] as [string, number, number][]
	).filter(([, watts]) => watts >= IDLE_WATTS);
	const sum = sources.reduce((total, [, watts]) => total + watts, 0);
	canvas.part();
	let x = 34;
	sources.forEach(([, watts, color], i) => {
		const end = i === sources.length - 1 ? 218 : x + Math.round((184 * watts) / sum);
		canvas.fill(x, 144, Math.max(2, end - x), 14, color);
		x = end;
	});
	if (sources.length === 0) {
		canvas.fill(34, 144, 184, 14, theme.tileAlt);
	}
	canvas.part().fill(34, 164, 190, 20, theme.tile);
	const shares = sources.map(([label, watts, color]) => ({
		color,
		short: `${Math.round((100 * watts) / sum)}%`,
		long: `${label} ${Math.round((100 * watts) / sum)}%`,
	}));
	const room = shares.reduce((total, share) => total + 20 + textWidth(share.long, FONT.small), 0);
	x = 34;
	for (const share of shares) {
		const text = room <= 194 ? share.long : share.short;
		const width = textWidth(text, FONT.small) + 2;
		canvas.fill(x, 170, 8, 8, share.color).text(x + 12, 165, width, 18, text, { font: FONT.small });
		x += 18 + width;
	}
	const days = today(config, get);
	if (historyIdOf(config)) {
		const sun = !!config?.pvId;
		canvas.part().text(34, 194, 104, 18, sun ? t('Sonne heute') : t('Heute'), {
			font: FONT.small,
			color: theme.muted,
		});
		const total = sun ? (config?.pvTodayId ? days[0] : undefined) : days.find(day => day.label === t('Verbraucht'));
		canvas.part().text(138, 194, 80, 18, total?.value ?? '', { font: FONT.small, align: ALIGN.right });
		const hours = scene.hours ?? [];
		const most = Math.max(1, ...hours.map(value => Math.abs(value ?? 0)));
		canvas.part();
		for (let hour = 0; hour < 24; hour++) {
			const value = hours[hour];
			const height = value === undefined ? 2 : Math.max(2, Math.round((72 * Math.abs(value)) / most));
			const left = 34 + Math.round(hour * 7.7);
			if (height < 72) {
				canvas.fill(left, 218, 5, 72 - height, theme.tile);
			}
			canvas.fill(
				left,
				290 - height,
				5,
				height,
				value === undefined ? theme.tileAlt : sun ? colors.pv : colors.grid,
			);
		}
	} else {
		days.forEach((day, i) => {
			const y = 200 + i * 25;
			canvas.part().text(34, y, 92, 18, day.label, { font: FONT.small, color: theme.muted });
			canvas.part().text(126, y, 92, 18, day.value, { font: FONT.small, align: ALIGN.right });
		});
	}
	link('house', AREA.left, AREA.top, cardWidth, AREA.bottom - AREA.top);
	const columns = list.length > 2 ? 2 : 1;
	const rows = Math.ceil(list.length / columns);
	list.forEach((tile, i) => {
		const wide = columns === 1 || (list.length === 3 && i === 2);
		const w = wide ? 220 : 106;
		const h = rows === 1 ? 240 : 116;
		const left = 240 + (wide ? 0 : (i % 2) * 114);
		const top = AREA.top + Math.floor(i / columns) * 124;
		const bg = tile.on ? colors[tile.part as keyof Colors] : theme.tile;
		const ink = !tile.on ? theme.text : tile.part === 'car' ? theme.onAccent : black;
		const quiet = tile.on ? ink : theme.muted;
		canvas.part().box(left, top, w, h, bg);
		canvas.text(left + 12, top + 13, w - 50, 18, tile.label, { font: FONT.small, color: quiet, bg });
		if (tile.part === 'battery' && config?.socId) {
			canvas.fill(left + w - 27, top + 9, 8, 4, quiet).box(left + w - 33, top + 13, 20, 36, quiet, 4);
			canvas.fill(left + w - 30, top + 16, 14, 30, bg);
			const charge = Math.round((26 * (flow.soc ?? 0)) / 100);
			if (charge > 0) {
				const level = tile.on ? ink : (flow.soc ?? 0) <= LOW_CHARGE ? theme.alarm : theme.ok;
				canvas.fill(left + w - 28, top + 44 - charge, 10, charge, level);
			}
		} else {
			symbol(canvas, left + w - 24, top + 28, tile.icon, quiet, bg);
		}
		canvas.part().text(left + 12, top + 50, w - 20, 34, tile.value, {
			font: fontFor(tile.value, w - 20, [FONT.num32, FONT.num24]),
			color: ink,
			bg,
		});
		canvas.part().text(left + 12, top + 85, w - 18, 18, tile.text, { font: FONT.small, color: ink, bg });
		link(tile.part, left, top, w, h);
	});
}

/**
 * The page in the chosen look.
 *
 * @param theme colors of the panel
 * @param title name of the page
 * @param config settings
 * @param get current value of a datapoint
 * @param scene what is not in a datapoint
 */
export function buildEnergyView(
	theme: Theme,
	title: string,
	config: EnergyConfig | undefined,
	get: Getter,
	scene: EnergyScene = {},
): DrawnPage {
	const canvas = new Canvas(theme);
	const flow = scene.flow ?? energyFlow(config, get, scene.wallbox);
	const parts = energyParts(config, scene.wallbox);
	const empty = !config?.houseId && !parts.pv && !parts.battery && !parts.grid && !parts.car;
	const look: Look = {
		canvas,
		flow,
		parts,
		colors: colorsOf(theme),
		config,
		get,
		scene: { ...scene, step: energyMoves(config) ? scene.step : undefined },
		link: (part, x, y, w, h) => {
			if (config?.links?.[part]) {
				canvas.hit(x, y, w, h, `open:${part}`);
			}
		},
	};
	if (config?.view === 'house') {
		drawHouse(look);
	} else if (config?.view === 'tiles') {
		drawTiles(look);
	} else {
		drawFlow(look);
	}
	if (empty && today(config, get).length === 0) {
		// under the house, in the card of the tiles in the free place
		emptyNote(canvas, 240, config?.view === 'tiles' ? 220 : 270, config?.view === 'flow' ? theme.bg : theme.tile);
	}
	autarkChip(canvas, flow.autark);
	return canvas.build(title);
}
