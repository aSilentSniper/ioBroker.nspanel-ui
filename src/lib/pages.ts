/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Own pages of the panel (besides the floor plan and the room pages): tile pages and special pages.
import { DEMO_ROBOT_ROOMS, DEMO_SHUTTERS } from './demo';
import { MAX_ROOM_TILES, TILE_TYPES, type RoomTileConfig } from './floorplan';
import { t } from './i18n';

/** what a page shows: a free grid of tiles, or a special page */
export const PAGE_TYPES = [
	'tiles',
	'trash',
	'departures',
	'energy',
	'wallbox',
	'shutters',
	'screen',
	'network',
	'music',
	'service',
	'climate',
	'alarm',
	'chart',
	'schedule',
	'robot',
	'car',
] as const;
export type PageType = (typeof PAGE_TYPES)[number];

export interface DeparturesConfig {
	/** adapter that delivers the departures */
	source?: 'dbtimetables' | 'public-transport';
	/** instance number of that adapter, default 0 */
	instance?: number;
	/** dbtimetables: number of the departure board (0, 1, ...); public-transport: id of the stop */
	station?: string;
	/** name of the stop for the header ("ab Hauptbahnhof") */
	label?: string;
	/** rows 3..4, default 4 */
	rows?: number;
	/** datapoint with the list, in place of source, instance and station */
	stateId?: string;
}

export interface TrashConfig {
	/** instance number of the trashschedule adapter, default 0 */
	instance?: number;
	/** names of the bins to show (empty = all) */
	types?: string[];
	/** most rows below the banner, default 4 */
	rows?: number;
	/** show the big card when a bin goes out today or tomorrow, default true */
	banner?: boolean;
	/** button "Rausgestellt" in the card, default true */
	button?: boolean;
	/** from this time ("HH:MM") the day before the card shows tomorrow's bin, default 18:00 */
	remindFrom?: string;
	/** text "bis HH:MM raus" in the card, default 06:00 */
	outBy?: string;
}

/** colors of the big tile (theme colors on the panel) */
export const HERO_COLORS = ['accent', 'ok', 'warn', 'info'] as const;
export type HeroColor = (typeof HERO_COLORS)[number];

/** looks of the energy page; without one it shows grid and phases */
export const ENERGY_VIEWS = ['house', 'flow', 'tiles', 'grid'] as const;
export type EnergyView = (typeof ENERGY_VIEWS)[number];
export type EnergyPart = 'pv' | 'battery' | 'grid' | 'house' | 'car';

export interface EnergyConfig {
	/** look of the page, default grid */
	view?: EnergyView;
	/** unit of all powers, default W */
	powerUnit?: 'W' | 'kW';
	/** the grid counts the other way round: positive = feed-in */
	gridInvert?: boolean;
	/** power of the sun */
	pvId?: string;
	/** power of the storage, positive = charging */
	batteryId?: string;
	batteryInvert?: boolean;
	/** charge of the storage in percent */
	socId?: string;
	/** power of the house; without it the rest of the others */
	houseId?: string;
	/** that power includes the car */
	houseWithCar?: boolean;
	/** charging power; without it the one of the wallbox page in links */
	carId?: string;
	/** today in kWh: produced, into the car, fed into the grid */
	pvTodayId?: string;
	carTodayId?: string;
	feedTodayId?: string;
	/** history adapter for the course of the day (tiles), empty = none */
	history?: string;
	/** pages that open with a tap on a device; the wallbox page also tells what the car does */
	links?: Partial<Record<EnergyPart, string>>;
	/** dashes move along the pipes, default true */
	motion?: boolean;
	/** power drawn from the grid in watts (negative = feed-in): the big tile */
	gridId?: string;
	/** up to three phases (bars) */
	phases?: { name?: string; id: string }[];
	/** power in watts that fills a phase bar, default 3700 */
	phaseMax?: number;
	/** energy used today in kWh */
	todayId?: string;
	/** costs of today (number); without it price * today is shown */
	costId?: string;
	/** price per kWh, used when there is no costId */
	price?: number;
	/** unit after the costs, default "EUR" (the panel fonts have no euro sign) */
	currency?: string;
	/** color of the big tile, default warn (yellow) */
	color?: HeroColor;
}

/** known meanings of the state: register 302 of the Weidmüller AC SMART, or A to F after IEC 61851 */
export type WallboxStateMap = 'weidmueller' | 'iec' | 'own';

export interface WallboxConfig {
	/** charging power, the big tile */
	powerId?: string;
	/** unit of that datapoint, default W */
	powerUnit?: 'W' | 'kW';
	/** boolean: the car is charging; without it more than 100 W counts */
	chargingId?: string;
	/** boolean: a car is plugged in; without it "charging" counts */
	connectedId?: string;
	/** state of the wallbox as a number or letter; it goes before chargingId and connectedId */
	stateId?: string;
	/** what its values mean, default: own lists */
	stateMap?: WallboxStateMap;
	/** own values, separated by commas; every other value means "no car" */
	chargingValues?: string;
	connectedValues?: string;
	errorValues?: string;
	/** energy of the session */
	energyId?: string;
	/** unit of that datapoint, default kWh */
	energyUnit?: 'kWh' | 'Wh' | 'mWh';
	/** duration of the session */
	durationId?: string;
	/** unit of that datapoint, default min */
	durationUnit?: 'min' | 's';
	/** allows charging, true/false or a number: the button at the bottom switches it */
	enableId?: string;
	/** what a number gets to start charging, default 1; 0 stops */
	enableValue?: number;
}

export interface ShutterConfig {
	name: string;
	/** name in the filter bar, e.g. EG */
	group?: string;
	/** position 0..100, 100 = open */
	levelId: string;
	/** own datapoint to drive to a position, default levelId */
	setId?: string;
	/** set to true to stop; without it there is no stop button */
	stopId?: string;
	/** the datapoint counts the other way round: 100 = closed */
	invert?: boolean;
	/** slats 0..100, a long press on the shutter sets them */
	tiltId?: string;
}

export interface ShuttersConfig {
	items?: ShutterConfig[];
}

/** what a scene writes into a datapoint */
export type SceneValue = string | number | boolean | null;

export interface ScreenConfig {
	/** name of the room in the header */
	room?: string;
	/** true = down, or position 0..100 with 100 = down */
	stateId?: string;
	/** the status counts the other way round */
	invert?: boolean;
	/** set to true by the buttons; without them the buttons write the status */
	upId?: string;
	downId?: string;
	/** set to true to stop; without it there is no stop button */
	stopId?: string;
	/** big button: what it says and what it sets */
	sceneTitle?: string;
	sceneText?: string;
	scene?: { id: string; value: SceneValue }[];
}

export interface NetworkConfig {
	/** true = connected */
	onlineId?: string;
	/** seconds online, or a ready text */
	sinceId?: string;
	downId?: string;
	upId?: string;
	devicesId?: string;
	/** unit of the speed on the panel, default Mbit/s */
	speedUnit?: string;
	/** the datapoints are divided by this, e.g. 1000000 for bit/s */
	speedDivide?: number;
	/** guest network for the QR code; without a name there is no code */
	ssid?: string;
	/** from before the passwords were encrypted (wifiPasswords), read until the next change */
	password?: string;
}

export interface ClimateMode {
	label: string;
	value: string;
}

export interface ClimateZone {
	name: string;
	tempId?: string;
	/** target temperature */
	setId?: string;
	humId?: string;
	/** boolean, or a valve position above 0: the circuit is heating */
	heatingId?: string;
	modeId?: string;
	modes?: ClimateMode[];
	/** target limits and step, default 5..30 in steps of 0.5 */
	min?: number;
	max?: number;
	step?: number;
}

export interface ClimateConfig {
	zones?: ClimateZone[];
}

export type AlarmMode = 'off' | 'home' | 'night' | 'away';

export interface AlarmConfig {
	/** mode of the alarm system, read and written */
	modeId?: string;
	/** what the datapoint holds per mode; default the names of the modes */
	values?: Partial<Record<AlarmMode, string>>;
	/** boolean: the alarm went off */
	triggeredId?: string;
	/** arming asks for the PIN too, disarming always does */
	pinToArm?: boolean;
}

export interface ChartConfig {
	/** datapoint recorded by a history adapter */
	id?: string;
	/** instance of that adapter, default history.0 (influxdb.0 and sql.0 work the same way) */
	history?: string;
	/** or a JSON datapoint: numbers, [label, value] or { label, value } */
	jsonId?: string;
	unit?: string;
	kind?: 'bars' | 'line';
	decimals?: number;
}

export interface RobotRoomConfig {
	name: string;
	/** datapoint that starts the room */
	id?: string;
	/** what it gets, default true */
	value?: string;
}

/** robot vacuum: own datapoints, or a robot with Valetudo */
export interface RobotConfig {
	kind?: 'own' | 'valetudo';
	/** Valetudo: folder of the robot, e.g. mqtt.0.valetudo.robot */
	base?: string;
	/** Valetudo: ids of the rooms in their order, and the ones that are not shown */
	order?: string[];
	hidden?: string[];
	/** own datapoints: everything that is missing is left out on the panel */
	rooms?: RobotRoomConfig[];
	statusId?: string;
	/** what the status means: words are understood, numbers like Xiaomi and Roborock, or own values */
	statusMap?: 'auto' | 'roborock' | 'own';
	/** values per state, separated by commas */
	values?: Partial<Record<'docked' | 'cleaning' | 'paused' | 'returning' | 'error' | 'idle', string>>;
	batteryId?: string;
	/** name of the room the robot is in, or the value of a room */
	currentId?: string;
	errorId?: string;
	pauseId?: string;
	pauseValue?: string;
	/** without it the pause datapoint is written again */
	resumeId?: string;
	resumeValue?: string;
	stopId?: string;
	stopValue?: string;
	homeId?: string;
	homeValue?: string;
}

export type CarColor = 'silver' | 'white' | 'black' | 'blue';
export type CarModel = 'sealion7' | 'neutral';

/** what a place beside the car of a BYD shows: a button, a value or nothing */
export const CAR_SLOTS = [
	'lock',
	'climate',
	'seat',
	'battery',
	'windows',
	'find',
	'flash',
	'refresh',
	'inside',
	'outside',
	'consumption',
	'none',
] as const;
export type CarSlot = (typeof CAR_SLOTS)[number];

/** a value below the car */
export interface CarValueConfig {
	name: string;
	id?: string;
	unit?: string;
	decimals?: number;
	/** words for true and false, default AN and AUS */
	onText?: string;
	offText?: string;
	/** red at this value */
	alert?: 'true' | 'false';
}

/** car: own datapoints, or a BYD with its adapter */
export interface CarConfig {
	kind?: 'own' | 'byd';
	/** BYD: folder of the car, byd.0.<number of the car> */
	base?: string;
	/** BYD: picture of the car, default by the model the adapter reports */
	model?: 'auto' | CarModel;
	color?: CarColor;
	/** BYD: the six places beside the car, default by the model */
	slots?: CarSlot[];
	/** BYD: unlocking asks for the PIN instead of a second tap */
	pin?: boolean;
	/** own datapoints: only the charge is needed */
	levelId?: string;
	rangeId?: string;
	chargingId?: string;
	/** values that mean charging, separated by commas, default true */
	chargingValue?: string;
	pluggedId?: string;
	/** charging power in W */
	powerId?: string;
	/** time until the battery is full */
	remainingId?: string;
	remainingUnit?: 'min' | 'h';
	/** true = locked */
	lockId?: string;
	values?: CarValueConfig[];
}

export interface ScheduleItem {
	name: string;
	/** HH:MM */
	time: string;
	/** 0 = Monday; empty = every day */
	days?: number[];
	/** datapoint and what it gets */
	id: string;
	value?: string;
	/** off for now, default on */
	active?: boolean;
}

export interface ScheduleConfig {
	items?: ScheduleItem[];
}

/** a station or playlist: what is written where */
export interface MusicFavorite {
	name: string;
	id?: string;
	/** default true, for datapoints that only start something */
	value?: string;
	/** symbol of the panel font, default depends on the kind */
	symbol?: string;
	/** Spotify: play the list in random order */
	shuffle?: boolean;
}

export interface MusicPlayerConfig {
	/** name on the chip at the bottom */
	name: string;
	titleId?: string;
	artistId?: string;
	albumId?: string;
	/** true = playing */
	playingId?: string;
	/** the datapoint is no boolean: this value means playing */
	playingValue?: string;
	/** what play and pause write into playingId, if there are no buttons */
	playValue?: number;
	pauseValue?: number;
	positionId?: string;
	durationId?: string;
	/** unit of position and duration, default seconds */
	timeUnit?: 's' | 'ms';
	volumeId?: string;
	/** own datapoint to set the volume, default volumeId */
	volumeSetId?: string;
	/** set to true; without them play and pause write playingId */
	playId?: string;
	pauseId?: string;
	/** set to true */
	nextId?: string;
	prevId?: string;
	/** stations and playlists behind the button in the header */
	favorites?: MusicFavorite[];
}

export interface MusicConfig {
	players?: MusicPlayerConfig[];
}

/** symbols of the menu tiles (pictures on the panel, in this order) */
export const PAGE_ICONS = ['bin', 'car', 'bolt', 'wifi', 'train', 'note', 'grid'] as const;
export type PageIcon = (typeof PAGE_ICONS)[number];

/** line drawings of the symbols (24 x 24, Lucide style, ISC license) */
export const PAGE_ICON_PATHS: Record<PageIcon, string> = {
	bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
	car: 'M5 17h14M6 17l1.5-6h9L18 17M7 17v2M17 17v2M9 14h.01M15 14h.01',
	bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
	wifi: 'M3 9a14 14 0 0118 0M6 12.5a9 9 0 0112 0M9 16a4.5 4.5 0 016 0M12 19.5h.01',
	train: 'M7 3h10a2 2 0 012 2v10a3 3 0 01-3 3H8a3 3 0 01-3-3V5a2 2 0 012-2zM5 10h14M8 21l2-3M16 21l-2-3',
	note: 'M9 18V6l10-2v12M9 18a3 3 0 11-3-3 3 3 0 013 3zM19 16a3 3 0 11-3-3 3 3 0 013 3z',
	grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
};

export interface PageConfig {
	id: string;
	name: string;
	type: PageType;
	/** symbol in the menu, default depends on the type */
	icon?: PageIcon;
	/** any symbol of the panel font instead of icon */
	symbol?: string;
	/** opens by itself when the page has something to say (e.g. garbage tomorrow) */
	autoOpen?: boolean;
	/** shown in the menu, default true */
	menu?: boolean;
	/** the panel asks for the PIN first; a service page always does */
	pin?: boolean;
	/** service page: opens with a long press on the title of the floor plan */
	longPress?: boolean;
	/** tiles of a tile page */
	tiles?: RoomTileConfig[];
	/** settings of the trash page */
	trash?: TrashConfig;
	/** settings of the departure board */
	departures?: DeparturesConfig;
	/** settings of the energy page */
	energy?: EnergyConfig;
	/** settings of the wallbox page */
	wallbox?: WallboxConfig;
	/** settings of the shutter page */
	shutters?: ShuttersConfig;
	/** settings of the projection screen page */
	screen?: ScreenConfig;
	/** settings of the network page */
	network?: NetworkConfig;
	/** settings of the music page */
	music?: MusicConfig;
	/** settings of the thermostat page */
	climate?: ClimateConfig;
	/** settings of the alarm page */
	alarm?: AlarmConfig;
	/** settings of the chart page */
	chart?: ChartConfig;
	/** settings of the schedule page */
	schedule?: ScheduleConfig;
	/** settings of the robot vacuum page */
	robot?: RobotConfig;
	/** settings of the car page */
	car?: CarConfig;
}

/** pages of a new installation */
/**
 * Symbol of a page in the menu.
 *
 * @param page page
 */
export function iconOf(page: PageConfig): PageIcon {
	return (
		page.icon ??
		(page.type === 'trash'
			? 'bin'
			: page.type === 'departures'
				? 'train'
				: page.type === 'music'
					? 'note'
					: page.type === 'network'
						? 'wifi'
						: page.type === 'energy'
							? 'bolt'
							: page.type === 'wallbox' || page.type === 'car'
								? 'car'
								: 'grid')
	);
}

/** demo pages on the demo datapoints; only in the dev-server */
export const DEMO_ENERGY_PAGE: PageConfig = {
	id: 'energie',
	name: 'ENERGIE',
	type: 'energy',
	energy: {
		gridId: 'nspanel-ui.0.demo.netz_leistung',
		phases: [
			{ id: 'nspanel-ui.0.demo.phase1' },
			{ id: 'nspanel-ui.0.demo.phase2' },
			{ id: 'nspanel-ui.0.demo.phase3' },
		],
		phaseMax: 2000,
		todayId: 'nspanel-ui.0.demo.energie_heute',
		price: 0.32,
	},
};

/** the same with sun, storage and car */
export const DEMO_SOLAR_PAGE: PageConfig = {
	id: 'solar',
	name: 'ENERGIE',
	type: 'energy',
	energy: {
		view: 'house',
		pvId: 'nspanel-ui.0.demo.pv_leistung',
		batteryId: 'nspanel-ui.0.demo.batterie_leistung',
		socId: 'nspanel-ui.0.demo.batterie_ladung',
		gridId: 'nspanel-ui.0.demo.netz_leistung',
		houseId: 'nspanel-ui.0.demo.haus_leistung',
		carId: 'nspanel-ui.0.demo.wallbox_leistung',
		pvTodayId: 'nspanel-ui.0.demo.pv_heute',
		todayId: 'nspanel-ui.0.demo.energie_heute',
		carTodayId: 'nspanel-ui.0.demo.wallbox_kwh',
		feedTodayId: 'nspanel-ui.0.demo.einspeisung_heute',
	},
};

export const DEMO_WALLBOX_PAGE: PageConfig = {
	id: 'wallbox',
	name: 'WALLBOX',
	type: 'wallbox',
	wallbox: {
		powerId: 'nspanel-ui.0.demo.wallbox_leistung',
		stateId: 'nspanel-ui.0.demo.wallbox_status',
		stateMap: 'weidmueller',
		chargingId: 'nspanel-ui.0.demo.wallbox_laden',
		connectedId: 'nspanel-ui.0.demo.wallbox_verbunden',
		energyId: 'nspanel-ui.0.demo.wallbox_kwh',
		durationId: 'nspanel-ui.0.demo.wallbox_minuten',
		enableId: 'nspanel-ui.0.demo.wallbox_laden',
	},
};

export const DEMO_SHUTTERS_PAGE: PageConfig = {
	id: 'rollos',
	name: 'ROLLOS',
	type: 'shutters',
	shutters: {
		items: DEMO_SHUTTERS.map(([name, group, state]) => ({
			name,
			group,
			levelId: `nspanel-ui.0.demo.${state}`,
			setId: `nspanel-ui.0.demo.${state}_soll`,
			stopId: `nspanel-ui.0.demo.${state}_stopp`,
		})),
	},
};

export const DEMO_SCREEN_PAGE: PageConfig = {
	id: 'leinwand',
	name: 'LEINWAND',
	type: 'screen',
	screen: {
		get room(): string {
			return t('Wohnzimmer');
		},
		stateId: 'nspanel-ui.0.demo.leinwand',
		stopId: 'nspanel-ui.0.demo.leinwand_stopp',
		sceneTitle: 'KINOMODUS',
		get sceneText(): string {
			return t('Leinwand runter · Licht aus · Rollo zu');
		},
		scene: [
			{ id: 'nspanel-ui.0.demo.leinwand', value: true },
			{ id: 'nspanel-ui.0.demo.licht', value: false },
			{ id: 'nspanel-ui.0.demo.rollo_wohnen_soll', value: 0 },
		],
	},
};

export const DEMO_DEPARTURES_PAGE: PageConfig = {
	id: 'abfahrten',
	name: 'ABFAHRTEN',
	type: 'departures',
	departures: {
		stateId: 'nspanel-ui.0.demo.abfahrten',
		get label(): string {
			return t('Markt');
		},
		rows: 4,
	},
};

export const DEMO_SERVICE_PAGE: PageConfig = { id: 'service', name: 'SERVICE', type: 'service' };

export const DEMO_MUSIC_PAGE: PageConfig = {
	id: 'musik',
	name: 'MUSIK',
	type: 'music',
	music: {
		players: ['WOHNZIMMER', 'KÜCHE'].map((name, i) => ({
			name,
			titleId: 'nspanel-ui.0.demo.musik_titel',
			artistId: 'nspanel-ui.0.demo.musik_interpret',
			albumId: 'nspanel-ui.0.demo.musik_album',
			playingId: 'nspanel-ui.0.demo.musik',
			positionId: 'nspanel-ui.0.demo.musik_position',
			durationId: 'nspanel-ui.0.demo.musik_dauer',
			volumeId: `nspanel-ui.0.demo.musik_laut${i + 1}`,
			nextId: 'nspanel-ui.0.demo.musik_weiter',
			prevId: 'nspanel-ui.0.demo.musik_zurueck',
			favorites: ['Radio Bob', 'NDR 2', 'NDR 1', 'Metal Christmas'].map(value => ({
				name: value,
				id: 'nspanel-ui.0.demo.musik_sender',
				value,
			})),
		})),
	},
};

export const DEMO_NETWORK_PAGE: PageConfig = {
	id: 'netzwerk',
	name: 'NETZWERK',
	type: 'network',
	network: {
		onlineId: 'nspanel-ui.0.demo.net_online',
		sinceId: 'nspanel-ui.0.demo.net_seit',
		downId: 'nspanel-ui.0.demo.net_down',
		upId: 'nspanel-ui.0.demo.net_up',
		devicesId: 'nspanel-ui.0.demo.net_geraete',
		ssid: 'Demo-Gast',
	},
};

export const DEMO_CLIMATE_PAGE: PageConfig = {
	id: 'heizung',
	name: 'HEIZUNG',
	type: 'climate',
	climate: {
		zones: [
			{
				name: 'WOHNEN',
				tempId: 'nspanel-ui.0.demo.temperatur',
				setId: 'nspanel-ui.0.demo.heizung',
				humId: 'nspanel-ui.0.demo.feuchte',
				heatingId: 'nspanel-ui.0.demo.heizt',
				modeId: 'nspanel-ui.0.demo.heizmodus',
				modes: [
					{ label: 'AUTO', value: 'auto' },
					{ label: 'KOMFORT', value: 'comfort' },
					{ label: 'ECO', value: 'eco' },
					{ label: 'AUS', value: 'off' },
				],
			},
			{
				name: 'BAD',
				tempId: 'nspanel-ui.0.demo.temperatur_bad',
				setId: 'nspanel-ui.0.demo.heizung_bad',
			},
		],
	},
};

export const DEMO_ALARM_PAGE: PageConfig = {
	id: 'alarm',
	name: 'ALARM',
	type: 'alarm',
	alarm: { modeId: 'nspanel-ui.0.demo.alarm_modus', triggeredId: 'nspanel-ui.0.demo.alarm_ausgeloest' },
};

const DEMO_ROBOT = 'nspanel-ui.0.demo.valetudo';
const DEMO_OPERATION = `${DEMO_ROBOT}.BasicControlCapability.operation.set`;

/** any robot: the datapoints of the demo robot, one by one */
export const DEMO_ROBOT_PAGE: PageConfig = {
	id: 'roboter',
	name: 'ROBOTER',
	type: 'robot',
	robot: {
		kind: 'own',
		rooms: DEMO_ROBOT_ROOMS.slice(0, 6).map(([key, name]) => ({
			name,
			id: `${DEMO_ROBOT}.MapSegmentationCapability.clean.set`,
			value: `{"segment_ids":["${key}"]}`,
		})),
		statusId: `${DEMO_ROBOT}.StatusStateAttribute.status`,
		batteryId: `${DEMO_ROBOT}.BatteryStateAttribute.level`,
		errorId: `${DEMO_ROBOT}.StatusStateAttribute.error_description`,
		pauseId: DEMO_OPERATION,
		pauseValue: 'PAUSE',
		resumeId: DEMO_OPERATION,
		resumeValue: 'START',
		stopId: DEMO_OPERATION,
		stopValue: 'STOP',
		homeId: DEMO_OPERATION,
		homeValue: 'HOME',
	},
};

export const DEMO_VALETUDO_PAGE: PageConfig = {
	id: 'valetudo',
	name: 'VALETUDO',
	type: 'robot',
	robot: { kind: 'valetudo', base: DEMO_ROBOT },
};

const DEMO_BYD = 'nspanel-ui.0.demo.byd';

/** any car: the datapoints of the demo car, one by one */
export const DEMO_CAR_PAGE: PageConfig = {
	id: 'auto',
	name: 'AUTO',
	type: 'car',
	car: {
		kind: 'own',
		levelId: `${DEMO_BYD}.status.elecPercent`,
		rangeId: `${DEMO_BYD}.status.enduranceMileage`,
		chargingId: `${DEMO_BYD}.status.chargeState`,
		chargingValue: '1',
		pluggedId: `${DEMO_BYD}.status.chargeState`,
		powerId: 'nspanel-ui.0.demo.wallbox_leistung',
		lockId: `${DEMO_BYD}.remote.lock`,
		values: [
			{ name: 'Kilometer', id: `${DEMO_BYD}.status.totalMileage`, decimals: 0 },
			{ name: 'Innen', id: `${DEMO_BYD}.status.tempInCar`, unit: '°', decimals: 0 },
			{ name: 'Schloss', id: `${DEMO_BYD}.remote.lock`, onText: 'ZU', offText: 'OFFEN', alert: 'false' },
			{ name: 'Klima', id: `${DEMO_BYD}.remote.climate` },
		],
	},
};

export const DEMO_BYD_PAGE: PageConfig = {
	id: 'byd',
	name: 'SEALION 7',
	type: 'car',
	car: { kind: 'byd', base: DEMO_BYD },
};

export const DEMO_CHART_PAGE: PageConfig = {
	id: 'verlauf',
	name: 'VERLAUF',
	type: 'chart',
	chart: { jsonId: 'nspanel-ui.0.demo.verlauf', unit: 'kWh' },
};

export const DEMO_SCHEDULE_PAGE: PageConfig = {
	id: 'zeitplan',
	name: 'ZEITPLAN',
	type: 'schedule',
	schedule: {
		items: [
			{
				get name(): string {
					return t('Licht an');
				},
				time: '18:30',
				id: 'nspanel-ui.0.demo.licht',
				value: 'true',
			},
			{
				get name(): string {
					return t('Licht aus');
				},
				time: '23:00',
				id: 'nspanel-ui.0.demo.licht',
				value: 'false',
			},
			{
				get name(): string {
					return t('Rollo hoch');
				},
				time: '07:00',
				days: [0, 1, 2, 3, 4],
				id: 'nspanel-ui.0.demo.rollo_wohnen_soll',
				value: '100',
			},
			{
				get name(): string {
					return t('Rollo runter');
				},
				time: '21:00',
				id: 'nspanel-ui.0.demo.rollo_wohnen_soll',
				value: '0',
				active: false,
			},
		],
	},
};

/** tile page with everything that has details: a long press opens them */
export const DEMO_DETAILS_PAGE: PageConfig = {
	id: 'details',
	name: 'DETAILS',
	type: 'tiles',
	tiles: [
		{
			type: 'light',
			slot: 0,
			ids: ['nspanel-ui.0.demo.licht'],
			dimId: 'nspanel-ui.0.demo.licht_hell',
			ctId: 'nspanel-ui.0.demo.licht_ct',
			ctMin: 2700,
			ctMax: 6500,
			colorId: 'nspanel-ui.0.demo.licht_farbe',
			icon: 'lightbulb-outline',
			iconOn: 'lightbulb',
		},
		{
			type: 'shutter',
			slot: 1,
			id: 'nspanel-ui.0.demo.rollo_wohnen',
			setId: 'nspanel-ui.0.demo.rollo_wohnen_soll',
			stopId: 'nspanel-ui.0.demo.rollo_wohnen_stopp',
			tiltId: 'nspanel-ui.0.demo.rollo_lamellen',
			icon: 'blinds',
		},
		{
			type: 'fan',
			slot: 2,
			id: 'nspanel-ui.0.demo.luefter',
			speedId: 'nspanel-ui.0.demo.luefter_stufe',
			icon: 'fan-off',
			iconOn: 'fan',
		},
		{
			type: 'select',
			slot: 3,
			name: 'QUELLE',
			id: 'nspanel-ui.0.demo.quelle',
			options: [
				{ value: 'tv', label: 'FERNSEHER' },
				{ value: 'radio', label: 'RADIO' },
				{ value: 'bluetooth', label: 'BLUETOOTH' },
				{ value: 'aux', label: 'AUX' },
			],
			icon: 'speaker',
		},
		{ type: 'timer', slot: 4, name: 'EIER', minutes: 5, icon: 'timer-outline' },
		{
			type: 'lock',
			slot: 5,
			get name(): string {
				return t('HAUSTÜR');
			},
			id: 'nspanel-ui.0.demo.schloss',
			openId: 'nspanel-ui.0.demo.tueroeffner',
			pin: true,
			icon: 'lock',
		},
	],
};

export const DEFAULT_PAGES: PageConfig[] = [
	{
		id: 'muell',
		get name(): string {
			return t('MÜLL');
		},
		type: 'trash',
		trash: { banner: true },
	},
];

/** pages of a new installation in the dev-server: with the demo page */
export const DEV_PAGES: PageConfig[] = [...DEFAULT_PAGES, DEMO_ENERGY_PAGE, DEMO_WALLBOX_PAGE];

/**
 * Passwords of the guest networks by page id.
 *
 * @param json the encrypted setting, already decrypted
 */
export function readSecrets(json: string | undefined): Record<string, string> {
	try {
		const data: unknown = JSON.parse(json || '{}');
		return data && typeof data === 'object' ? (data as Record<string, string>) : {};
	} catch {
		return {};
	}
}

/**
 * Changes the password of a page; an empty one is removed.
 *
 * @param json the setting so far
 * @param id page id
 * @param password new password
 * @returns the setting
 */
export function withSecret(json: string | undefined, id: string, password: string): string {
	const secrets = readSecrets(json);
	delete secrets[id];
	if (password) {
		secrets[id] = password;
	}
	return Object.keys(secrets).length > 0 ? JSON.stringify(secrets) : '';
}

/**
 * Reads the pages from the JSON text of the settings.
 *
 * @param json JSON array of pages; empty text gives the default pages
 * @param dev running in the dev-server: the default pages include the demo page
 * @returns pages; with an error text if the JSON or one of the pages is not usable, that page is left out
 */
export function parsePages(json: string, dev = false): { pages: PageConfig[]; error?: string } {
	if (!json.trim()) {
		return { pages: dev ? DEV_PAGES : DEFAULT_PAGES };
	}
	try {
		const data: unknown = JSON.parse(json);
		if (!Array.isArray(data)) {
			throw new Error('expected a list of pages');
		}
		const ids = new Set<string>();
		let error: string | undefined;
		const pages = data.flatMap((entry: unknown, index): PageConfig[] => {
			const page = (entry ?? {}) as Partial<PageConfig>;
			if (typeof page.name !== 'string' || !PAGE_TYPES.includes(page.type as PageType)) {
				// e.g. a page of a newer version: the others stay
				error ??= `page ${index + 1}: name and a known type are required`;
				return [];
			}
			let id = typeof page.id === 'string' && page.id !== '' ? page.id : `seite${index + 1}`;
			while (ids.has(id)) {
				id += '_';
			}
			ids.add(id);
			const parsed: PageConfig = { id, name: page.name, type: page.type as PageType };
			if (PAGE_ICONS.includes(page.icon as PageIcon)) {
				parsed.icon = page.icon;
			}
			if (page.autoOpen === true) {
				parsed.autoOpen = true;
			}
			if (page.menu === false) {
				parsed.menu = false;
			}
			if (page.pin === true) {
				parsed.pin = true;
			}
			if (page.longPress === true) {
				parsed.longPress = true;
			}
			if (page.type === 'tiles' && Array.isArray(page.tiles)) {
				parsed.tiles = page.tiles
					.filter(tile => tile && TILE_TYPES.includes(tile.type))
					.slice(0, MAX_ROOM_TILES);
			}
			if (typeof page.symbol === 'string' && page.symbol !== '') {
				parsed.symbol = page.symbol;
			}
			if (page.type === 'climate') {
				parsed.climate = { zones: Array.isArray(page.climate?.zones) ? page.climate.zones : [] };
			}
			if (page.type === 'alarm') {
				parsed.alarm = { ...page.alarm };
			}
			if (page.type === 'robot') {
				parsed.robot = {
					...page.robot,
					rooms: Array.isArray(page.robot?.rooms) ? page.robot.rooms : undefined,
					order: Array.isArray(page.robot?.order) ? page.robot.order : undefined,
					hidden: Array.isArray(page.robot?.hidden) ? page.robot.hidden : undefined,
				};
			}
			if (page.type === 'car') {
				parsed.car = {
					...page.car,
					values: Array.isArray(page.car?.values) ? page.car.values : undefined,
					slots: Array.isArray(page.car?.slots) ? page.car.slots : undefined,
				};
			}
			if (page.type === 'chart') {
				parsed.chart = { ...page.chart };
			}
			if (page.type === 'schedule') {
				parsed.schedule = { items: Array.isArray(page.schedule?.items) ? page.schedule.items : [] };
			}
			if (page.type === 'trash') {
				parsed.trash = { ...page.trash };
			}
			if (page.type === 'departures') {
				parsed.departures = { ...page.departures };
			}
			if (page.type === 'energy') {
				parsed.energy = { ...page.energy };
			}
			if (page.type === 'screen') {
				parsed.screen = { ...page.screen };
			}
			if (page.type === 'network') {
				parsed.network = { ...page.network };
			}
			if (page.type === 'music') {
				parsed.music = { players: Array.isArray(page.music?.players) ? page.music.players : [] };
			}
			if (page.type === 'shutters') {
				parsed.shutters = { items: Array.isArray(page.shutters?.items) ? page.shutters.items : [] };
			}
			if (page.type === 'wallbox') {
				parsed.wallbox = { ...page.wallbox };
			}
			return [parsed];
		});
		if (error && pages.length === 0) {
			throw new Error(error);
		}
		return error ? { pages, error } : { pages };
	} catch (error) {
		return { pages: dev ? DEV_PAGES : DEFAULT_PAGES, error: (error as Error).message };
	}
}

/**
 * Writes the pages as JSON, one page per line.
 *
 * @param pages pages
 */
export function serializePages(pages: PageConfig[]): string {
	return `[\n${pages.map(page => `\t${JSON.stringify(page)}`).join(',\n')}\n]`;
}
