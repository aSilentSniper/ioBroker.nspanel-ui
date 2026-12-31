// Demo datapoints, only for the dev-server: everything is created and animated there, never on a real system.

export interface DemoState {
	name: string;
	type: 'boolean' | 'number' | 'string';
	role: string;
	def: boolean | number | string;
}

/** shutters of the demo page: name, group, datapoint, start position */
export const DEMO_SHUTTERS: [string, string, string, number][] = [
	['Wohnzimmer', 'EG', 'rollo_wohnen', 100],
	['Küche', 'EG', 'rollo_kueche', 60],
	['Schlafzimmer', 'OG', 'rollo_schlafen', 0],
	['Büro', 'OG', 'rollo_buero', 35],
	['Bad', 'OG', 'rollo_bad', 100],
];

/** departures of the demo page: category, line, destination, minutes after the start of the round, delay, platform */
const DEMO_DEPARTURES: [string, string, string, number, number, string][] = [
	['RE', 'RE 5', 'Hauptbahnhof', 3, 3, '2'],
	['S', 'S 1', 'Flughafen', 11, 0, '4'],
	['STR', 'STR 4', 'Nordstadt', 18, 0, ''],
	['RB', 'RB 12', 'Südring', 24, 0, ''],
];
/** after this time the demo departures start over, so the board never runs empty */
const DEMO_DEPARTURES_ROUND = 5 * 60_000;

/**
 * The list of the demo departure board, in the format of dbtimetables. The last trip is cancelled.
 *
 * @param now current time
 */
export function demoDepartures(now: Date): string {
	const round = Math.floor(now.getTime() / DEMO_DEPARTURES_ROUND) * DEMO_DEPARTURES_ROUND;
	const at = (minutes: number): string => new Date(round + minutes * 60_000).toISOString();
	return JSON.stringify(
		DEMO_DEPARTURES.map(([category, line, destination, minutes, delay, platform], i) => ({
			category,
			line,
			destination,
			plannedTime: at(minutes),
			actualTime: at(minutes + delay),
			platform,
			cancelled: i === DEMO_DEPARTURES.length - 1,
		})),
	);
}

/** rooms of the demo robot: number of the segment and name */
export const DEMO_ROBOT_ROOMS: [string, string][] = [
	['16', 'Büro'],
	['17', 'Flur'],
	['18', 'Kinderzimmer'],
	['19', 'Küche'],
	['20', 'Schlafzimmer'],
	['21', 'Wohnzimmer'],
	['22', 'Bad'],
	['23', 'Esszimmer'],
];

/** what the demo robot reports and takes, in the folders of Valetudo */
const DEMO_ROBOT_VALUES: Record<string, string | number> = {
	$state: 'ready',
	$nodes: [
		'BasicControlCapability',
		'MapSegmentationCapability',
		'FanSpeedControlCapability',
		'WaterUsageControlCapability',
		'OperationModeControlCapability',
		'ConsumableMonitoringCapability',
		'CurrentStatisticsCapability',
		'AutoEmptyDockManualTriggerCapability',
		'LocateCapability',
	].join(','),
	'StatusStateAttribute.status': 'docked',
	'StatusStateAttribute.error_description': 'No error',
	'BatteryStateAttribute.level': 100,
	'BatteryStateAttribute.status': 'charged',
	'DockStatusStateAttribute.status': 'idle',
	'MapData.segments': JSON.stringify(Object.fromEntries(DEMO_ROBOT_ROOMS)),
	'CurrentStatisticsCapability.area': 340_000,
	'CurrentStatisticsCapability.time': 2460,
	'OperationModeControlCapability.preset': 'vacuum_and_mop',
	'OperationModeControlCapability.preset.$format': 'vacuum,mop,vacuum_and_mop',
	'OperationModeControlCapability.preset.set': '',
	'FanSpeedControlCapability.preset': 'medium',
	'FanSpeedControlCapability.preset.$format': 'low,medium,high,max',
	'FanSpeedControlCapability.preset.set': '',
	'WaterUsageControlCapability.preset': 'medium',
	'WaterUsageControlCapability.preset.$format': 'low,medium,high',
	'WaterUsageControlCapability.preset.set': '',
	'ConsumableMonitoringCapability.brush-main': 246 * 3600,
	'ConsumableMonitoringCapability.brush-side_right': 82 * 3600,
	'ConsumableMonitoringCapability.filter-main': 13 * 3600,
	'ConsumableMonitoringCapability.cleaning-sensor': 19 * 3600,
	'BasicControlCapability.operation.set': '',
	'MapSegmentationCapability.clean.set': '',
	'AutoEmptyDockManualTriggerCapability.trigger.set': '',
	'LocateCapability.locate.set': '',
};
/** folder of the demo robot below "demo" */
export const DEMO_ROBOT_FOLDER = 'valetudo';
export const DEMO_ROBOT_PATHS = Object.keys(DEMO_ROBOT_VALUES);
/** area a room of the demo robot has, in cm² */
const DEMO_ROOM_AREA = 90_000;

/**
 * One second in the life of the demo robot: it takes its commands, cleans, drives home and charges.
 *
 * @param now its values by path
 * @param seconds clock, some things take a few seconds
 * @returns what changed
 */
export function demoRobotStep(now: Record<string, unknown>, seconds: number): Record<string, string | number> {
	const next: Record<string, string | number> = {};
	const later = seconds % 8 === 0;
	const told = (path: string): string => {
		const value = now[path];
		if (typeof value !== 'string' || value === '') {
			return '';
		}
		next[path] = '';
		return value;
	};
	let status = String(now['StatusStateAttribute.status']);
	const level = Number(now['BatteryStateAttribute.level']);
	const operation = told('BasicControlCapability.operation.set');
	const rooms = told('MapSegmentationCapability.clean.set');
	const fresh = rooms !== '' || (operation === 'START' && status !== 'paused');
	const area = fresh ? 0 : Number(now['CurrentStatisticsCapability.area']);
	if (fresh || operation === 'START') {
		status = 'cleaning';
	} else if (operation === 'PAUSE' && status === 'cleaning') {
		status = 'paused';
	} else if (operation === 'STOP') {
		status = 'idle';
	} else if (operation === 'HOME' && status !== 'docked') {
		status = 'returning';
	} else if (status === 'returning' && later) {
		status = 'docked';
	} else if (status === 'cleaning' && area >= 2 * DEMO_ROOM_AREA) {
		status = 'returning';
	}
	next['StatusStateAttribute.status'] = status;
	if (status === 'cleaning') {
		next['CurrentStatisticsCapability.area'] = area + 3000;
		next['CurrentStatisticsCapability.time'] = fresh ? 0 : Number(now['CurrentStatisticsCapability.time']) + 20;
		next['BatteryStateAttribute.level'] = later ? Math.max(20, level - 1) : level;
	} else if (status === 'docked') {
		next['BatteryStateAttribute.level'] = later ? Math.min(100, level + 1) : level;
	}
	next['BatteryStateAttribute.status'] = status !== 'docked' ? 'discharging' : level < 100 ? 'charging' : 'charged';
	for (const name of ['OperationModeControl', 'FanSpeedControl', 'WaterUsageControl']) {
		const preset = told(`${name}Capability.preset.set`);
		if (preset) {
			next[`${name}Capability.preset`] = preset;
		}
	}
	if (told('AutoEmptyDockManualTriggerCapability.trigger.set')) {
		next['DockStatusStateAttribute.status'] = 'emptying';
	} else if (later) {
		next['DockStatusStateAttribute.status'] = 'idle';
	}
	told('LocateCapability.locate.set');
	return next;
}

/** what the demo car reports and takes, in the folders of the BYD adapter */
const DEMO_CAR_VALUES: Record<string, string | number | boolean> = {
	'general.modelName': 'BYD SEALION 7',
	'status.elecPercent': 72,
	'status.enduranceMileage': 312,
	'status.totalMileage': 13060,
	'status.tempInCar': 19,
	'status.tempOutCar': 8,
	'status.nearestEnergyConsumption': 18.4,
	'status.chargeState': 0,
	'status.fullHour': -1,
	'status.fullMinute': -1,
	'status.airRunState': 2,
	'status.status': 2,
	'status.mainSeatHeatState': 1,
	'status.batteryHeatState': 0,
	'status.tirePressUnit': 1,
	...Object.fromEntries(
		['leftFront', 'rightFront', 'leftRear', 'rightRear'].flatMap(place => [
			[`status.${place}Door`, 0],
			[`status.${place}DoorLock`, 2],
			[`status.${place}Window`, 1],
			[`status.${place}Tirepressure`, 2.5],
		]),
	),
	'status.trunkLid': 0,
	'status.skylight': 1,
	'remote.lock': true,
	'remote.climate': false,
	'remote.seatHeat': false,
	'remote.batteryHeat': false,
	'remote.closeWindows': false,
	'remote.findCar': false,
	'remote.flash': false,
	'remote.refresh': false,
	'remote.climateTemperature': 21,
	'remote.climateDuration': 10,
};
/** folder of the demo car below "demo" */
export const DEMO_CAR_FOLDER = 'byd';
export const DEMO_CAR_PATHS = Object.keys(DEMO_CAR_VALUES);
/** the demo car charges between these percents */
const DEMO_CAR_CHARGE = { low: 60, high: 80 } as const;

/**
 * One second in the life of the demo car: it takes its commands, charges and drives; now and then a door is open.
 *
 * @param now its values by path
 * @param seconds clock, some things take a few seconds
 * @returns what changed
 */
export function demoCarStep(now: Record<string, unknown>, seconds: number): Record<string, number | boolean> {
	const next: Record<string, number | boolean> = {};
	// a command needs a moment, like through the cloud
	if (seconds % 3 === 0) {
		for (const place of ['leftFront', 'rightFront', 'leftRear', 'rightRear']) {
			next[`status.${place}DoorLock`] = now['remote.lock'] === false ? 1 : 2;
		}
		next['status.airRunState'] = now['remote.climate'] === true ? 1 : 2;
		next['status.mainSeatHeatState'] = now['remote.seatHeat'] === true ? 3 : 1;
		next['status.batteryHeatState'] = now['remote.batteryHeat'] === true ? 1 : 0;
		next['remote.closeWindows'] = false;
		next['remote.findCar'] = false;
		next['remote.flash'] = false;
		next['remote.refresh'] = false;
	}
	next['status.leftFrontDoor'] = seconds % 180 >= 165 ? 1 : 0;
	if (seconds % 20 === 0) {
		const charging = now['status.chargeState'] === 1;
		const before = Number(now['status.elecPercent']);
		const level = before + (charging ? 1 : -1);
		const charges = charging ? level < DEMO_CAR_CHARGE.high : level <= DEMO_CAR_CHARGE.low;
		const minutes = (DEMO_CAR_CHARGE.high - level) * 9;
		next['status.elecPercent'] = level;
		next['status.enduranceMileage'] = Math.round(level * 4.34);
		next['status.totalMileage'] = Number(now['status.totalMileage']) + (charging ? 0 : 4);
		next['status.chargeState'] = charges ? 1 : 0;
		next['status.fullHour'] = charges ? Math.floor(minutes / 60) : -1;
		next['status.fullMinute'] = charges ? minutes % 60 : -1;
	}
	return next;
}

/** percent a demo shutter moves per second */
const DEMO_SHUTTER_SPEED = 5;

/** datapoints to try everything without own devices: name, type, role, start value */
export const DEMO_STATES: DemoState[] = [
	{ name: 'abfahrten', type: 'string', role: 'json', def: '[]' },
	{ name: 'licht', type: 'boolean', role: 'switch', def: false },
	{ name: 'steckdose', type: 'boolean', role: 'switch', def: false },
	{ name: 'leistung', type: 'number', role: 'value.power', def: 120 },
	{ name: 'licht2', type: 'boolean', role: 'switch', def: true },
	{ name: 'licht3', type: 'boolean', role: 'switch', def: false },
	{ name: 'rollo', type: 'number', role: 'level.blind', def: 100 },
	{ name: 'heizung', type: 'number', role: 'level.temperature', def: 22 },
	{ name: 'temperatur', type: 'number', role: 'value.temperature', def: 21.5 },
	{ name: 'feuchte', type: 'number', role: 'value.humidity', def: 48 },
	{ name: 'musik', type: 'boolean', role: 'switch', def: true },
	{ name: 'leinwand', type: 'boolean', role: 'switch', def: false },
	{ name: 'leinwand_stopp', type: 'boolean', role: 'button', def: false },
	{ name: 'musik_titel', type: 'string', role: 'media.title', def: 'Songtitel' },
	{ name: 'musik_interpret', type: 'string', role: 'media.artist', def: 'Interpret' },
	{ name: 'musik_album', type: 'string', role: 'media.album', def: 'Album' },
	{ name: 'musik_position', type: 'number', role: 'media.elapsed', def: 0 },
	{ name: 'musik_dauer', type: 'number', role: 'media.duration', def: 221 },
	{ name: 'musik_laut1', type: 'number', role: 'level.volume', def: 35 },
	{ name: 'musik_laut2', type: 'number', role: 'level.volume', def: 20 },
	{ name: 'musik_weiter', type: 'boolean', role: 'button', def: false },
	{ name: 'musik_sender', type: 'string', role: 'text', def: '' },
	{ name: 'musik_zurueck', type: 'boolean', role: 'button', def: false },
	{ name: 'net_online', type: 'boolean', role: 'indicator.reachable', def: true },
	{ name: 'net_seit', type: 'number', role: 'value', def: 1036800 },
	{ name: 'net_down', type: 'number', role: 'value', def: 248 },
	{ name: 'net_up', type: 'number', role: 'value', def: 47 },
	{ name: 'net_geraete', type: 'number', role: 'value', def: 37 },
	{ name: 'fenster1', type: 'boolean', role: 'sensor.window', def: false },
	{ name: 'fenster2', type: 'boolean', role: 'sensor.window', def: true },
	{ name: 'wallbox_leistung', type: 'number', role: 'value.power', def: 7400 },
	{ name: 'wallbox_laden', type: 'boolean', role: 'switch', def: true },
	{ name: 'pv_leistung', type: 'number', role: 'value.power', def: 5200 },
	{ name: 'haus_leistung', type: 'number', role: 'value.power', def: 1850 },
	{ name: 'netz_leistung', type: 'number', role: 'value.power', def: 640 },
	{ name: 'batterie_leistung', type: 'number', role: 'value.power', def: 800 },
	{ name: 'pv_heute', type: 'number', role: 'value.energy.produced', def: 21.4 },
	{ name: 'einspeisung_heute', type: 'number', role: 'value.energy.produced', def: 6.2 },
	{ name: 'batterie_ladung', type: 'number', role: 'value.battery', def: 83 },
	{ name: 'phase1', type: 'number', role: 'value.power', def: 612 },
	{ name: 'phase2', type: 'number', role: 'value.power', def: 418 },
	{ name: 'phase3', type: 'number', role: 'value.power', def: 254 },
	{ name: 'energie_heute', type: 'number', role: 'value.power.consumption', def: 9.6 },
	{ name: 'wallbox_verbunden', type: 'boolean', role: 'indicator', def: true },
	{ name: 'wallbox_status', type: 'number', role: 'value', def: 11 },
	{ name: 'wallbox_kwh', type: 'number', role: 'value.power.consumption', def: 12.8 },
	{ name: 'wallbox_minuten', type: 'number', role: 'value', def: 102 },
	{ name: 'licht_hell', type: 'number', role: 'level.dimmer', def: 70 },
	{ name: 'licht_ct', type: 'number', role: 'level.color.temperature', def: 3000 },
	{ name: 'licht_farbe', type: 'number', role: 'level.color.hue', def: 30 },
	{ name: 'rollo_lamellen', type: 'number', role: 'level.tilt', def: 50 },
	{ name: 'luefter', type: 'boolean', role: 'switch', def: false },
	{ name: 'luefter_stufe', type: 'number', role: 'level', def: 2 },
	{ name: 'quelle', type: 'string', role: 'text', def: 'tv' },
	{ name: 'schloss', type: 'boolean', role: 'switch.lock', def: true },
	{ name: 'tueroeffner', type: 'boolean', role: 'button', def: false },
	{ name: 'taster', type: 'boolean', role: 'button', def: false },
	{ name: 'heizt', type: 'boolean', role: 'indicator', def: true },
	{ name: 'heizmodus', type: 'string', role: 'text', def: 'auto' },
	{ name: 'temperatur_bad', type: 'number', role: 'value.temperature', def: 23.5 },
	{ name: 'heizung_bad', type: 'number', role: 'level.temperature', def: 24 },
	{ name: 'alarm_modus', type: 'string', role: 'text', def: 'off' },
	{ name: 'alarm_ausgeloest', type: 'boolean', role: 'indicator.alarm', def: false },
	{
		name: 'verlauf',
		type: 'string',
		role: 'json',
		def: JSON.stringify(
			Array.from({ length: 24 }, (_, hour) => [
				`${String(hour).padStart(2, '0')}h`,
				Math.round((1.2 + Math.sin((hour / 24) * 2 * Math.PI - 1.6) + (hour % 5) / 10) * 10) / 10,
			]),
		),
	},
	...Object.entries(DEMO_ROBOT_VALUES).map(([path, def]): DemoState => ({
		name: `${DEMO_ROBOT_FOLDER}.${path}`,
		type: typeof def === 'number' ? 'number' : 'string',
		role: typeof def === 'number' ? 'value' : 'text',
		def,
	})),
	...Object.entries(DEMO_CAR_VALUES).map(([path, def]): DemoState => ({
		name: `${DEMO_CAR_FOLDER}.${path}`,
		type: typeof def as DemoState['type'],
		role: typeof def === 'boolean' ? 'switch' : typeof def === 'number' ? 'value' : 'text',
		def,
	})),
	...DEMO_SHUTTERS.flatMap(([, , name, level]): DemoState[] => [
		{ name, type: 'number', role: 'level.blind', def: level },
		{ name: `${name}_soll`, type: 'number', role: 'level.blind', def: level },
		{ name: `${name}_stopp`, type: 'boolean', role: 'button', def: false },
	]),
];

/**
 * One step of a demo shutter towards its target.
 *
 * @param level position now
 * @param target position it drives to
 */
export function demoShutterStep(level: number, target: number): number {
	return level + Math.max(-DEMO_SHUTTER_SPEED, Math.min(DEMO_SHUTTER_SPEED, target - level));
}

/**
 * Is the adapter running in the dev-server? (its controller lives in a ".dev-server" folder)
 *
 * @param controllerDir folder of the js-controller
 */
export function isDevServer(controllerDir: string): boolean {
	return controllerDir.replace(/\\/g, '/').includes('/.dev-server/');
}

/** most power the demo storage takes and gives */
const clampPower = (watts: number): number => Math.max(-2500, Math.min(2500, watts));

/**
 * Living values of the demo datapoints: sun, house, grid and battery move with the time of day,
 * the wallbox draws power only while charging is on.
 *
 * @param now current time
 * @param charging state of "wallbox_laden"
 * @returns new values by name of the demo datapoint
 */
export function demoValues(now: Date, charging: boolean): Record<string, number> {
	const minutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
	// slow waves with a few minutes of period, so changes are visible on the panel
	const wave = (period: number, phase = 0): number => Math.sin(((minutes + phase) / period) * 2 * Math.PI);
	const pv = Math.round(Math.max(0, 3200 + 3000 * wave(18)) / 10) * 10;
	const house = Math.round((1700 + 700 * wave(7, 2) + 300 * wave(2.3)) / 10) * 10;
	// the storage takes what the sun gives beyond the house, and helps out when it is missing
	const battery = Math.round(clampPower((pv - house) * 0.5) / 10) * 10;
	const wallbox = charging ? Math.round((7200 + 200 * wave(5)) / 10) * 10 : 0;
	const grid = house + wallbox + battery - pv;
	return {
		pv_leistung: pv,
		haus_leistung: house,
		wallbox_leistung: wallbox,
		// like a Weidmüller AC SMART: 11 = charging, 5 = car connected
		wallbox_status: charging ? 11 : 5,
		// positive = from the grid, negative = feed-in
		netz_leistung: grid,
		// positive = charging
		batterie_leistung: battery,
		phase1: Math.round(Math.abs(grid) * 0.45),
		phase2: Math.round(Math.abs(grid) * 0.35),
		phase3: Math.round(Math.abs(grid) * 0.2),
		pv_heute: Math.round((minutes / 60) * 14) / 10,
		einspeisung_heute: Math.round((minutes / 60) * 4) / 10,
		energie_heute: Math.round((6 + minutes / 60) * 10) / 10,
		wallbox_kwh: Math.round((4 + (minutes % 120) / 12) * 10) / 10,
		wallbox_minuten: Math.round(minutes % 120),
		batterie_ladung: Math.round(65 + 30 * wave(40)),
		temperatur: Math.round((21.5 + 1.2 * wave(30)) * 10) / 10,
		feuchte: Math.round(48 + 6 * wave(25, 5)),
		leistung: Math.round(120 + 40 * wave(3)),
		net_down: Math.round(220 + 60 * wave(2.1)),
		net_up: Math.round(40 + 12 * wave(1.7)),
	};
}
