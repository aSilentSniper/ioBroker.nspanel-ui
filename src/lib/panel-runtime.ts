/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import {
	buttonGesture,
	buttonRelay,
	immediateButtonsCommand,
	isLifeSign,
	startWatch,
	watchSeen,
	watchTick,
	type PanelWatch,
	buzzerCommand,
	DEVICE_COUNT,
	UPDATE_DONE,
	UPDATE_DRIVER,
	UPDATE_TASMOTA,
	UPDATE_TFT,
	type UpdateKind,
	deviceTopics,
	parseDeviceMessage,
	parseStatusMessage,
	relayCommand,
	statusRequests,
	type PanelStatus,
	oneShotClear,
} from './device';
import {
	parseRooms,
	PLAIN_ROOMS,
	type RoomConfig,
	type RoomTileConfig,
	type RoomView,
	roomTempText,
} from './floorplan';
import { isNight } from './night';
import { NOTICE_DETAIL, Panel, type MenuEntry, type PageAction, type PageView } from './panel';
import { parsePages, readSecrets, type AlarmMode, type EnergyPart, type PageConfig, type WallboxConfig } from './pages';
import { panelPath, type Native, type PanelEntry } from './panelconfig';
import { HMI_CENTERED, isOlder, normalizeAccent } from './protocol';
import { alarmIds, alarmNeedsPin, alarmWrites, buildAlarmPage } from './alarmpage';
import { buildChartPage, CHART_RANGES, historyPoints, parseChartJson, type ChartPoint } from './chartpage';
import { buildClimatePage, climateIds, climateWrites } from './climatepage';
import { buildDetail, detailKind, detailWrites, tapOpensDetail, timerClock } from './detailpage';
import { themeOf, type DrawnPage, type DrawnTap, type Write } from './draw';
import {
	buildNoticePage,
	enqueueNotice,
	parseNotice,
	parseRules,
	ruleMatches,
	ruleNotice,
	type Notice,
} from './notice';
import {
	buildScheduleDetail,
	buildSchedulePage,
	dueWrites,
	parseScheduleChanges,
	scheduleChange,
	scheduleItems,
	type ScheduleChanges,
} from './schedulepage';
import {
	bootSeason,
	FIREWORKS_TFT,
	fireworksChangeIn,
	fireworksDue,
	fireworksOf,
	hasPauses,
	saverDecoration,
	seasonCommand,
	seasonConfig,
	SNOW_TFT,
	type SeasonConfig,
} from './season';
import { updateTopics } from './updates';
import { buildDeparturesPage, departuresId } from './departurepage';
import { buildEnergyView, energyMoves, historyIdOf, hoursOfDay, skyAt, type EnergyScene } from './energypage';
import { buildEnergyPage, buildWallboxPage, energyIds, wallboxIds, wallboxToggle } from './powerpage';
import {
	buildRoomPage,
	buildTilesPage,
	normalizeTiles,
	opensOf,
	roomHasFunction,
	roomPageIds,
	tileIds,
	tilesOf,
	buttonRelease,
	tileWrites,
	timerIdleText,
	TIMER_DEFAULT_MINUTES,
	type PageInfoOf,
	type TilePart,
} from './roompage';
import { buildFavorites, buildMusicPage, type FavoriteWrite, musicFavorites, musicIds, musicWrites } from './musicpage';
import { spotifyInstance, spotifyPlay } from './spotify';
import { isPin, pageNeedsPin } from './pinpage';
import type { ServiceAction, ServicePage } from './servicepage';
import { buildNetworkPage, networkIds } from './networkpage';
import { buildScreenPage, linkScreenTiles, screenIds, screenWrites } from './screenpage';
import {
	buildShuttersPage,
	DIRECTION,
	directionOf,
	MOVING_MS,
	openPercent,
	shutterIds,
	shutterWrites,
	type Direction,
} from './shutterpage';
import {
	buildRobotPage,
	isValetudo,
	newRobotMemory,
	robotIds,
	robotSeen,
	robotTap,
	type RobotMemory,
} from './robotpage';
import {
	buildCarClimate,
	buildCarPage,
	CAR_ASK_MS,
	CAR_BUSY_MS,
	CAR_SENT_MS,
	carIds,
	carSeen,
	carTap,
	isByd,
	newCarMemory,
	type CarMemory,
} from './carpage';
import { buildTrashPage, trashDoneWrites, trashIds, trashJsonId } from './trashpage';
import { buildWeatherView, resolveWeather, weatherStateIds, type WeatherConfig } from './weather';
import { pageStatus, pageTileInfo, type PageData, type PageStatus } from './pagestatus';
import { t } from './i18n';
import { adapterTimers } from './timers';

const WEATHER_DEBOUNCE_MS = 2000;
/** a second tap confirms for this long */
const CONFIRM_MS = 5000;
/** a finished update stays in the admin for so long */
const DONE_SHOWN_MS = 30_000;
/** how long a tapped button shows "OK" */
const PRESSED_MS = 1500;
/** the spotify-premium adapter answers within this time, waking an Echo included */
const SPOTIFY_ANSWER_MS = 10_000;
/** the order of a playlist is set this long after its start */
const SHUFFLE_AFTER_MS = 1500;
/** a tapped button goes back to false after this time */
const RELEASE_MS = 500;
/** the broker has forwarded a command by then */
const ONE_SHOT_CLEAR_MS = 3000;
/** how often the connection watch looks at the panel */
const WATCH_TICK_MS = 5000;
/** a chart asks the history adapter again after this time */
const CHART_REFRESH_MS = 300_000;
const CHART_ANSWER_MS = 10_000;
/** the dashes on the energy page move this often */
const ENERGY_STEP_MS = 1000;
/** beeps when an alarm goes off and when a timer ends */
const ALARM_BEEPS = 5;
const TIMER_BEEPS = 3;
const TIMER_TICK_MS = 1000;
/** states below panels.<id>.info */
const STATUS_STATES: {
	key: keyof PanelStatus;
	name: string;
	type: 'boolean' | 'string' | 'number';
	role: string;
}[] = [
	{
		key: 'online',
		get name(): string {
			return t('Panel online');
		},
		type: 'boolean',
		role: 'indicator.reachable',
	},
	{
		key: 'ip',
		get name(): string {
			return t('IP-Adresse');
		},
		type: 'string',
		role: 'info.ip',
	},
	{
		key: 'driver',
		get name(): string {
			return t('Treiber-Version');
		},
		type: 'string',
		role: 'text',
	},
	{
		key: 'tft',
		get name(): string {
			return t('Display-Version');
		},
		type: 'string',
		role: 'text',
	},
	{
		key: 'model',
		get name(): string {
			return t('Display-Modell');
		},
		type: 'string',
		role: 'text',
	},
	{
		key: 'rssi',
		get name(): string {
			return t('WLAN-Signal');
		},
		type: 'number',
		role: 'value.rssi',
	},
	{
		key: 'tasmota',
		get name(): string {
			return t('Tasmota-Version');
		},
		type: 'string',
		role: 'text',
	},
	{
		key: 'flash',
		get name(): string {
			return t('Update-Fortschritt');
		},
		type: 'string',
		role: 'text',
	},
	{
		key: 'temperature',
		get name(): string {
			return t('Temperatur am Panel');
		},
		type: 'number',
		role: 'value.temperature',
	},
];

/** what a panel needs from the adapter */
export interface RuntimeHost {
	adapter: ioBroker.Adapter;
	/** running in the dev-server: the demo rooms and pages */
	dev: boolean;
	/** current values of all watched datapoints, shared by the panels */
	values: Map<string, ioBroker.StateValue>;
	publish: (topic: string, payload: string) => Promise<void>;
	/** version of the display software the adapter ships, empty without a file */
	shippedTft: () => string;
	/** starts an update of this panel */
	update: (panelId: string, what: 'tft' | 'driver') => Promise<void>;
	/** where ioBroker is, for the sky of the energy page */
	position?: { latitude: number; longitude: number };
}

/** heartbeat of the adapter */
const TICK_MS = 30_000;
const FIREWORKS_PREVIEW_MS = 5 * 60_000;

/**
 * One panel with its settings: pages, datapoints, timers and states.
 * The adapter holds one of these per panel and shares the MQTT connection between them.
 */
export class PanelRuntime {
	private readonly adapter: ioBroker.Adapter;
	private readonly rooms: RoomConfig[];
	private readonly pages: PageConfig[];
	private readonly weather: WeatherConfig;
	private readonly panel: Panel;
	private idleTimer: ioBroker.Timeout | undefined;
	private homeTimer: ioBroker.Timeout | undefined;
	private weatherTimer: ioBroker.Timeout | undefined;
	/** what each page wants to say right now; a change of the text opens pages that asked for it */
	private readonly pageSignals = new Map<string, string>();
	/** last position of the shutters, and which ones are moving */
	private readonly shutterLevels = new Map<string, number | undefined>();
	private readonly shutterMoves = new Map<string, { direction: Direction; timer: ioBroker.Timeout | undefined }>();
	/** last known address of the panel */
	public ip: string | undefined;
	/** what the panel said about itself so far */
	private known: PanelStatus = {};
	/** the first page after the start of the adapter is out */
	private started = false;
	private readonly relays = [false, false];
	/** what waits for the second tap */
	private confirm: 'update' | 'restart' | undefined;
	private confirmTimer: ioBroker.Timeout | undefined;
	/** a driver update runs, it ends with the restart of Tasmota */
	private driverUpdate = false;
	/** is the panel really there: signs of life, questions after a silence */
	private watch: PanelWatch = startWatch(Date.now());
	private watchTimer: ioBroker.Interval | undefined;
	/** notices that wait to be confirmed, the first one is shown */
	private notices: Notice[] = [];
	private noticeTimer: ioBroker.Timeout | undefined;
	/** rules that fired, they fire again after they stopped matching */
	private readonly ruleStates = new Map<string, boolean>();
	/** timers by key of their detail page */
	private readonly timers = new Map<string, { left: number; running: boolean; ends: number }>();
	private timerTicker: ioBroker.Interval | undefined;
	/** shown heating circuit, chart range and list page by page id */
	private readonly zones = new Map<string, number>();
	private readonly ranges = new Map<string, number>();
	private readonly listPages = new Map<string, number>();
	/** chosen and running rooms of the robot pages */
	private readonly robots = new Map<string, RobotMemory>();
	/** climate settings and commands on their way of the car pages */
	private readonly cars = new Map<string, CarMemory>();
	private readonly charts = new Map<string, { at: number; points: ChartPoint[] }>();
	private readonly chartsLoading = new Set<string>();
	/** today by the hour, by energy page */
	private readonly energyDays = new Map<string, { at: number; midnight: number; hours: (number | undefined)[] }>();
	/** position of the dashes on the energy pages */
	private energyStep = 0;
	private energyTimer: ioBroker.Interval | undefined;
	/** changes of the switching times made on the panel */
	private scheduleChanges: ScheduleChanges = {};
	private lastMinute = '';
	private readonly season: SeasonConfig;
	/** what the driver was told last */
	private seasonSent: number | undefined;
	/** decoration of the screensaver that is drawn */
	private decorated: string;
	/** year whose fireworks were tapped away */
	private fireworksDone = 0;
	/** the fireworks are tried out until then */
	private fireworksPreview = 0;
	private fireworksTimer: ioBroker.Timeout | undefined;
	/** the screensaver is shown without a pause since then, 0 = it is not shown; during a pause its end */
	private pauseSince = 0;
	private pauseTimer: ioBroker.Timeout | undefined;

	/**
	 * @param host connections to the adapter
	 * @param entry the panel
	 * @param settings its settings: the shared ones covered by its own
	 */
	public constructor(
		private readonly host: RuntimeHost,
		public readonly entry: PanelEntry,
		private readonly settings: Native,
	) {
		this.adapter = host.adapter;
		const parsed = parseRooms(settings.rooms ?? '');
		if (parsed.error) {
			this.adapter.log.warn(
				`${entry.name}: floor plan settings invalid, using the default plan: ${parsed.error}`,
			);
		}
		// without own settings a real installation starts with the empty plan; the dev-server keeps the demo rooms
		this.rooms = !host.dev && !(settings.rooms ?? '').trim() ? PLAIN_ROOMS : parsed.rooms;
		const parsedPages = parsePages(settings.pages ?? '', host.dev);
		if (parsedPages.error) {
			this.adapter.log.warn(`${entry.name}: page settings are not completely usable: ${parsedPages.error}`);
		}
		this.pages = parsedPages.pages.map(page =>
			page.tiles ? { ...page, tiles: linkScreenTiles(page.tiles, parsedPages.pages) } : page,
		);
		this.rooms = this.rooms.map(room =>
			room.tiles ? { ...room, tiles: linkScreenTiles(room.tiles, parsedPages.pages) } : room,
		);
		this.weather = resolveWeather(
			settings.weatherSource ?? 'pirate-weather',
			Number(settings.weatherInstance ?? 0),
			{
				tempId: settings.weatherTempId ?? '',
				iconId: settings.weatherIconId ?? '',
				textId: settings.weatherTextId ?? '',
				feelsId: settings.weatherFeelsId ?? '',
				windId: settings.weatherWindId ?? '',
				windUnit: settings.weatherWindUnit ?? 'ms',
				days: settings.weatherDays ?? [],
			},
		);
		this.season = seasonConfig(settings);
		this.decorated = this.decorationKind();
		this.panel = new Panel({
			topic: entry.topic,
			timers: adapterTimers(this.adapter),
			getWeather: () => buildWeatherView(this.weather, id => host.values.get(id), new Date()),
			getDecoration: () => saverDecoration(this.season, new Date(), this.knowsTft(SNOW_TFT)),
			fireworksAtNight: this.season.midnightAtNight,
			onFireworksDone: () => {
				this.fireworksDone = new Date().getFullYear();
				this.fireworksPreview = 0;
			},
			dimActive: settings.dimActive ?? 100,
			isProtected: id => this.isProtected(id),
			pinSet: () => isPin(this.settings.pinCode),
			checkPin: pin => isPin(settings.pinCode) && pin === settings.pinCode,
			longPressPage: this.pages.find(page => page.type === 'service' && page.longPress)?.id,
			dimSaver: settings.dimSaver ?? 8,
			nightDim: Number(settings.nightDim ?? 0),
			nightWake: Number(settings.nightWake ?? 20),
			nightLightFirst: settings.nightLightFirst === true,
			accent: normalizeAccent(settings.accent),
			startPage: entry.startPage,
			onActivity: () => {
				this.forgetRobots();
				this.restartIdleTimer();
				this.restartHomeTimer();
			},
			isCentered: () => this.knowsTft(HMI_CENTERED),
			// online follows the connection watch: a hello repeated by the broker says nothing
			onHello: (tft, model) => void this.setStatus({ tft, model }),
			touchShift: { x: Number(entry.touchX) || 0, y: Number(entry.touchY) || 0 },
			publish: host.publish,
			getRooms: () => this.rooms.map(room => this.roomViewOf(room)),
			getRoomPage: index =>
				this.rooms[index]
					? buildRoomPage(
							this.rooms[index],
							id => host.values.get(id),
							tile => this.tileText(`tile:r:${index}:${tile.slot}`, tile),
							this.pageInfo,
						)
					: undefined,
			getMenu: () => this.menuEntries(),
			getPage: id => this.pageView(id),
			onPageAction: (id, action) => void this.pageAction(id, action),
			onTileTap: (index, slot, part) => void this.tileTap(index, slot, part),
			onTileLong: (index, slot) => void this.tileLong(`tile:r:${index}:${slot}`),
			getDetail: key => this.detailView(key),
			onDetailTap: (key, tap) => void this.detailTap(key, tap),
			onRoomTap: index => void this.toggle(this.rooms[index]?.stateId, this.rooms[index]?.name),
			floors: settings.floors ?? [],
			floorPages: settings.floorPages,
			planTitle: settings.planTitle || 'HAUS',
			log: this.adapter.log,
		});
	}

	private get path(): string {
		return panelPath(this.entry.id);
	}

	/** every foreign datapoint this panel shows */
	public get stateIds(): string[] {
		return [
			...weatherStateIds(this.weather),
			...this.rooms.flatMap(room => [
				...(room.stateId ? [room.stateId] : []),
				...(room.tempId ? [room.tempId] : []),
				...(room.windowIds ?? []),
				...roomPageIds(room),
			]),
			...this.pages.flatMap(page => this.pageIds(page)),
			...this.rules.map(rule => rule.id),
		];
	}

	/**
	 * May this datapoint be missing? Not every robot can do everything, not every car reports everything.
	 *
	 * @param id datapoint
	 */
	public isOptional(id: string): boolean {
		return this.pages.some(
			page =>
				(page.type === 'robot' && isValetudo(page.robot) && robotIds(page.robot).includes(id)) ||
				(page.type === 'car' && isByd(page.car) && carIds(page.car).includes(id)),
		);
	}

	private get rules(): ReturnType<typeof parseRules> {
		return parseRules(this.settings.noticeRules);
	}

	private get theme(): ReturnType<typeof themeOf> {
		return { ...themeOf(normalizeAccent(this.settings.accent)), centered: this.knowsTft(HMI_CENTERED) };
	}

	/** MQTT topics of this panel */
	public get subscriptions(): string[] {
		return [...this.panel.subscriptions, ...deviceTopics(this.entry.topic)];
	}

	/**
	 * Sends a command that must run only once. A broker with "publish on subscribe" (the ioBroker mqtt adapter)
	 * sends the last value of every topic again after a reconnect, so an empty command takes its place.
	 * Not at once: that broker forwards the current value of a state, the command itself would get lost.
	 *
	 * @param topic MQTT topic
	 * @param payload the command
	 */
	public async sendOnce(topic: string, payload: string): Promise<void> {
		await this.host.publish(topic, payload);
		this.adapter.setTimeout(() => void this.host.publish(topic, oneShotClear(topic)), ONE_SHOT_CLEAR_MS);
	}

	/** The MQTT connection came up. */
	public async connected(): Promise<void> {
		// after (re)subscribing, the broker repeats old messages; the watch asks as soon as they are through
		this.watch = startWatch(Date.now());
		if (!this.watchTimer) {
			this.watchTimer = this.adapter.setInterval(() => this.checkConnection(), WATCH_TICK_MS) ?? undefined;
			if (this.pages.some(page => page.type === 'energy' && energyMoves(page.energy))) {
				this.energyTimer = this.adapter.setInterval(() => this.moveEnergy(), ENERGY_STEP_MS) ?? undefined;
			}
		}
		// the adapter may have stopped before it could take back the command of the last update
		const update = await this.adapter.getStateAsync(`${this.path}.info.flash`);
		if (update?.val) {
			for (const topic of updateTopics(this.entry.topic)) {
				await this.host.publish(topic, '');
			}
			await this.setStatus({ flash: '' });
		}
		// the panel may already be running, do not wait for its hello
		// what the rules see now does not count as a change
		for (const rule of this.rules) {
			this.ruleStates.set(`${rule.id}:${rule.title}`, ruleMatches(rule, this.host.values.get(rule.id)));
		}
		await this.panel.setNight(this.nightNow(), false);
		// after a start of the adapter (e.g. saved settings) nobody stands at the panel; a lost connection
		// in between keeps the page
		if (!this.started && Number(this.settings.saverTimeout ?? 0) > 0 && this.panel.currentPage !== 'saver') {
			await this.panel.showSaver();
		} else {
			await this.panel.sendPage();
		}
		this.started = true;
		this.restartIdleTimer();
		await this.sendSeason(true);
		this.checkFireworks();
		await this.requestStatus();
		// the buzzer of the panel needs a frequency; Tasmota keeps this, sending it again changes nothing
		await this.sendOnce(`cmnd/${this.entry.topic}/SetOption111`, '1');
		// an empty Buzzer left in the broker by older versions beeps after every reconnect; 0 is quiet
		await this.host.publish(`cmnd/${this.entry.topic}/Buzzer`, oneShotClear(`cmnd/${this.entry.topic}/Buzzer`));
		// buttons at once or with multi-press; Tasmota keeps it, so it is set on every start
		const immediate = immediateButtonsCommand(this.entry.topic, this.entry.buttonsImmediate);
		await this.sendOnce(immediate.topic, immediate.payload);
	}

	private servicePage(page: PageConfig): ServicePage {
		const known = this.known;
		return {
			title: page.name,
			tft: known.tft ?? '?',
			driver: known.driver ?? '?',
			shipped: this.host.shippedTft(),
			ip: known.ip ?? '?',
			rssi: known.rssi === undefined ? '?' : String(known.rssi),
			relays: this.relays,
			confirm: this.confirm,
		};
	}

	/**
	 * Update and restart wait for a second tap.
	 *
	 * @param what what asks
	 */
	private confirmed(what: 'update' | 'restart'): boolean {
		if (this.confirmTimer) {
			this.adapter.clearTimeout(this.confirmTimer);
			this.confirmTimer = undefined;
		}
		if (this.confirm === what) {
			this.confirm = undefined;
			return true;
		}
		this.confirm = what;
		this.confirmTimer =
			this.adapter.setTimeout(() => {
				this.confirm = undefined;
				this.confirmTimer = undefined;
				void this.panel.sendOwnPage();
			}, CONFIRM_MS) ?? undefined;
		return false;
	}

	/**
	 * A tap on the service page.
	 *
	 * @param action what was tapped
	 */
	private async serviceAction(action: ServiceAction): Promise<void> {
		if (action === 'relay1' || action === 'relay2') {
			const index = action === 'relay1' ? 1 : 2;
			this.switchRelay(index, !this.relays[index - 1]);
		} else if (action === 'update') {
			if (this.confirmed('update')) {
				await this.host.update(this.entry.id, 'tft');
			}
		} else if (this.confirmed('restart')) {
			await this.sendOnce(`cmnd/${this.entry.topic}/Restart`, '1');
		}
		await this.panel.sendOwnPage();
	}

	/**
	 * Does the page ask for the PIN? Without a PIN in the settings it stays locked.
	 *
	 * @param id page id
	 */
	private isProtected(id: string): boolean {
		const page = this.pages.find(entry => entry.id === id);
		return !!page && pageNeedsPin(page);
	}

	/** what the panel says about itself, to compare with the newest versions */
	public get versions(): { id: string; name: string } & Pick<PanelStatus, 'online' | 'tft' | 'driver' | 'tasmota'> {
		const { online, tft, driver, tasmota } = this.known;
		return { id: this.entry.id, name: this.entry.name || this.entry.id, online, tft, driver, tasmota };
	}

	/** Runs with the heartbeat of the adapter. */
	public tick(): void {
		const night = this.panel.isNight;
		void this.panel.setNight(this.nightNow()).then(() => {
			// only a change of the night sets another time; otherwise the countdown would never run out
			if (this.panel.isNight !== night) {
				this.restartIdleTimer();
			}
		});
		void this.sendSeason();
		this.checkDecoration();
		this.checkFireworks();
		this.checkPause();
		void this.panel.sendTime();
		void this.runSchedules(new Date());
		void this.showNotice();
		this.forgetRobots();
		this.checkPages();
		if (this.panel.shownDetail.startsWith('car:')) {
			// the minutes of the climate run on
			void this.panel.sendDetail();
		}
		// the minutes of the departures run on
		void this.panel.sendOwnPage();
	}

	/**
	 * Tells the driver the occasion of today, for the boot animation.
	 *
	 * @param again also if it did not change: the driver may be a new one
	 */
	private async sendSeason(again = false): Promise<void> {
		const season = bootSeason(this.season, new Date());
		if (again || season !== this.seasonSent) {
			this.seasonSent = season;
			const command = seasonCommand(this.entry.topic, season);
			await this.host.publish(command.topic, command.payload);
		}
	}

	private decorationKind(): string {
		const decoration = saverDecoration(this.season, new Date(), this.knowsTft(SNOW_TFT));
		return decoration ? `on ${decoration.scene.join()}` : '';
	}

	/** The decoration comes or goes with the date or new display software: draw the screensaver anew. */
	private checkDecoration(): void {
		const decorated = this.decorationKind();
		if (decorated !== this.decorated) {
			this.decorated = decorated;
			if (this.panel.currentPage === 'saver') {
				void this.panel.sendPage();
			}
		}
	}

	/** Now and then the winter scene covers the screensaver for a few seconds. */
	private checkPause(): void {
		const now = Date.now();
		if (
			this.panel.currentPage !== 'saver' ||
			this.panel.isNight ||
			!hasPauses(this.season, new Date(now)) ||
			!this.knowsTft(SNOW_TFT)
		) {
			this.pauseSince = 0;
			return;
		}
		this.pauseSince ||= now;
		// half a heartbeat of tolerance, so that a tick that comes early still counts
		if (now - this.pauseSince < this.season.pauseEvery * 60_000 - TICK_MS / 2) {
			return;
		}
		const duration = this.season.pauseSeconds * 1000;
		this.pauseSince = now + duration;
		if (this.pauseTimer) {
			this.adapter.clearTimeout(this.pauseTimer);
		}
		this.pauseTimer =
			this.adapter.setTimeout(() => {
				this.pauseTimer = undefined;
				void this.panel.endScene();
			}, duration) ?? undefined;
		void this.panel.showScene();
	}

	/** Starts and ends the fireworks. Between two heartbeats a timer hits midnight exactly. */
	private checkFireworks(): void {
		const now = new Date();
		const change = fireworksChangeIn(now);
		if (change <= 2 * TICK_MS && !this.fireworksTimer) {
			this.fireworksTimer =
				this.adapter.setTimeout(() => {
					this.fireworksTimer = undefined;
					this.checkFireworks();
				}, change + 50) ?? undefined;
		}
		const due = fireworksDue(this.season, now, this.nightNow()) && this.fireworksDone !== now.getFullYear();
		const shown = this.panel.currentPage === 'fireworks';
		if (shown && !due && now.getTime() >= this.fireworksPreview) {
			void this.panel.endFireworks();
		} else if (!shown && due && this.knowsTft(FIREWORKS_TFT)) {
			void this.panel.showFireworks(fireworksOf(now));
		}
	}

	/**
	 * Is this display software or a newer one on the panel?
	 *
	 * @param version version that is needed
	 */
	private knowsTft(version: string): boolean {
		return !!this.known.tft && !isOlder(this.known.tft, version);
	}

	/**
	 * Tries out the fireworks from the admin.
	 *
	 * @returns why it does not work
	 */
	public async previewFireworks(): Promise<string | undefined> {
		if (this.known.online !== true) {
			return t('Das Panel ist offline.');
		}
		if (!this.knowsTft(FIREWORKS_TFT)) {
			return t('Braucht die Display-Software %s.', FIREWORKS_TFT);
		}
		this.fireworksPreview = Date.now() + FIREWORKS_PREVIEW_MS;
		if (await this.panel.showFireworks(fireworksOf(new Date()))) {
			return undefined;
		}
		return t('Am Panel ist gerade eine andere Anzeige offen.');
	}

	/** is it night right now (switched on and inside the window)? */
	private nightNow(): boolean {
		return (
			this.settings.nightOff === true &&
			isNight(new Date(), this.settings.nightFrom ?? '23:00', this.settings.nightTo ?? '06:00')
		);
	}

	/**
	 * Relays, buttons and status of the panel: states the user can switch and use in scripts.
	 * The buttons do not switch the relays on their own (SetOption73); the settings can couple them.
	 */
	public async createStates(): Promise<void> {
		const adapter = this.adapter;
		await adapter.extendObjectAsync(this.path, {
			type: 'device',
			common: { name: this.entry.name },
			native: {},
		});
		await adapter.setObjectNotExistsAsync(`${this.path}.info`, {
			type: 'channel',
			common: { name: t('Status') },
			native: {},
		});
		for (const state of STATUS_STATES) {
			await adapter.setObjectNotExistsAsync(`${this.path}.info.${state.key}`, {
				type: 'state',
				common: {
					name: state.name,
					type: state.type,
					role: state.role,
					read: true,
					write: false,
					def: state.type === 'boolean' ? false : state.type === 'number' ? 0 : '',
				},
				native: {},
			});
		}
		for (let index = 1; index <= DEVICE_COUNT; index++) {
			await adapter.setObjectNotExistsAsync(`${this.path}.relay${index}`, {
				type: 'state',
				common: {
					name: t('Relais %s', index),
					type: 'boolean',
					role: 'switch',
					read: true,
					write: true,
					def: false,
				},
				native: {},
			});
			await adapter.setObjectNotExistsAsync(`${this.path}.button${index}`, {
				type: 'state',
				common: {
					name: t('Taste %s', index),
					type: 'string',
					role: 'text',
					read: true,
					write: false,
					def: '',
					states: {
						single: 'single',
						double: 'double',
						triple: 'triple',
						quad: 'quad',
						penta: 'penta',
						long: 'long',
					},
				},
				native: {},
			});
			await adapter.subscribeStatesAsync(`${this.path}.relay${index}`);
		}
		await adapter.setObjectNotExistsAsync(`${this.path}.notify`, {
			type: 'state',
			common: {
				name: t('Meldung auf das Panel (Text oder JSON: title, text, level, beep, timeout)'),
				type: 'string',
				role: 'text',
				read: true,
				write: true,
				def: '',
			},
			native: {},
		});
		await adapter.setObjectNotExistsAsync(`${this.path}.buzzer`, {
			type: 'state',
			common: {
				name: t('Summer: Anzahl Pieptöne'),
				type: 'number',
				role: 'level',
				read: true,
				write: true,
				def: 0,
			},
			native: {},
		});
		await adapter.setObjectNotExistsAsync(`${this.path}.schedules`, {
			type: 'state',
			common: {
				name: t('Auf dem Panel geänderte Schaltzeiten'),
				type: 'string',
				role: 'json',
				read: true,
				write: false,
				def: '{}',
			},
			native: {},
		});
		await adapter.subscribeStatesAsync(`${this.path}.notify`);
		await adapter.subscribeStatesAsync(`${this.path}.buzzer`);
		await this.confirmOldCommands();
		this.scheduleChanges = parseScheduleChanges((await adapter.getStateAsync(`${this.path}.schedules`))?.val);
		await this.loadOptions();
	}

	/**
	 * Commands of the time before this start stay without effect, but are confirmed: otherwise they look unanswered forever.
	 */
	private async confirmOldCommands(): Promise<void> {
		for (const name of ['notify', 'buzzer']) {
			const state = await this.adapter.getStateAsync(`${this.path}.${name}`);
			if (state && !state.ack) {
				await this.adapter.setStateAsync(`${this.path}.${name}`, state.val, true);
			}
		}
	}

	/**
	 * Choice tiles without own entries take the states of their datapoint.
	 */
	private async loadOptions(): Promise<void> {
		const tiles = [
			...this.rooms.flatMap(room => room.tiles ?? []),
			...this.pages.flatMap(page => page.tiles ?? []),
		];
		for (const tile of tiles) {
			if (tile.type !== 'select' || !tile.id || tile.options?.length) {
				continue;
			}
			const object = await this.adapter.getForeignObjectAsync(tile.id);
			const states: unknown = object?.common && 'states' in object.common ? object.common.states : undefined;
			if (states && typeof states === 'object') {
				tile.options = Object.entries(states).map(([value, label]) =>
					Array.isArray(states)
						? { value: String(label), label: String(label) }
						: { value, label: String(label) },
				);
			}
		}
	}

	/**
	 * A script wrote into a command datapoint of the panel. The value is confirmed (ack), the panel itself reports nothing.
	 *
	 * @param name which one
	 * @param value what it wrote
	 */
	public command(name: string, value: ioBroker.StateValue): void {
		if (name === 'notify') {
			const notice = parseNotice(value);
			if (notice) {
				this.notify(notice);
			}
		} else if (name === 'buzzer') {
			this.beep(Number(value) || 0);
		}
		void this.adapter.setStateAsync(`${this.path}.${name}`, value, true);
	}

	/**
	 * Lets the panel beep.
	 *
	 * @param count number of beeps
	 */
	private beep(count: number): void {
		if (count > 0) {
			const command = buzzerCommand(this.entry.topic, count);
			void this.sendOnce(command.topic, command.payload);
		}
	}

	/**
	 * Puts a notice on the panel, behind more important ones.
	 *
	 * @param notice what it says
	 */
	public notify(notice: Notice): void {
		const first = this.notices[0];
		this.notices = enqueueNotice(this.notices, notice);
		if (this.notices[0] !== first) {
			void this.showNotice(true);
		} else {
			void this.panel.sendDetail();
		}
	}

	/**
	 * Shows the first notice; at night only an alarm lights up the panel.
	 *
	 * @param changed a new notice came to the front
	 */
	private async showNotice(changed = false): Promise<void> {
		const notice = this.notices[0];
		if (!notice || (this.panel.isNight && notice.level !== 'alarm')) {
			return;
		}
		const shown = this.panel.shownDetail === NOTICE_DETAIL;
		if (shown && !changed) {
			return;
		}
		this.beep(notice.beep);
		if (this.noticeTimer) {
			this.adapter.clearTimeout(this.noticeTimer);
			this.noticeTimer = undefined;
		}
		if (notice.timeout > 0) {
			this.noticeTimer =
				this.adapter.setTimeout(() => void this.closeNotice(), notice.timeout * 1000) ?? undefined;
		}
		if (shown) {
			await this.panel.sendPage();
		} else {
			await this.panel.showDetail(NOTICE_DETAIL);
		}
	}

	/** The notice was confirmed: the next one, or back to where the panel was. */
	private async closeNotice(): Promise<void> {
		this.notices = this.notices.slice(1);
		if (this.noticeTimer) {
			this.adapter.clearTimeout(this.noticeTimer);
			this.noticeTimer = undefined;
		}
		if (this.notices.length > 0) {
			await this.showNotice(true);
		} else {
			await this.panel.closeDetail();
		}
	}

	/** buttons that were tapped just now, by tile key */
	private readonly pressed = new Set<string>();

	/**
	 * A button has no state of its own: its tile says "OK" for a moment, its datapoint goes back to false.
	 *
	 * @param key key of the tile
	 * @param tile tile settings
	 */
	private buttonPressed(key: string, tile: RoomTileConfig): void {
		const release = buttonRelease(tile);
		if (release.length > 0) {
			this.adapter.setTimeout(() => void this.write(release), RELEASE_MS);
		}
		const redraw = (): void => {
			void this.panel.sendRoomPage();
			void this.panel.sendOwnPage();
		};
		this.pressed.add(key);
		redraw();
		this.adapter.setTimeout(() => {
			this.pressed.delete(key);
			redraw();
		}, PRESSED_MS);
	}

	/**
	 * Text of a tile that no datapoint knows: the timer, or a button that was just tapped.
	 *
	 * @param key key of the tile
	 * @param tile tile settings
	 */
	private tileText(key: string, tile: RoomTileConfig): string {
		return tile.type === 'button' ? (this.pressed.has(key) ? 'OK' : '') : this.timerText(key, tile.minutes);
	}

	/**
	 * Text of a timer on its tile.
	 *
	 * @param key key of the detail page
	 * @param minutes minutes of the tile
	 */
	private timerText(key: string, minutes: number | undefined): string {
		const timer = this.timers.get(key);
		return timer ? timerClock(timer.left) : timerIdleText(minutes);
	}

	private timerOf(key: string, minutes: number | undefined): { left: number; running: boolean; ends: number } {
		return (
			this.timers.get(key) ?? {
				left: (minutes ?? TIMER_DEFAULT_MINUTES) * 60,
				running: false,
				ends: 0,
			}
		);
	}

	/**
	 * A tap on a timer.
	 *
	 * @param key key of the detail page
	 * @param tile the timer tile
	 * @param action what was tapped
	 */
	private timerAction(key: string, tile: RoomTileConfig, action: string): void {
		const timer = this.timerOf(key, tile.minutes);
		if (action === 'reset') {
			this.timers.delete(key);
		} else if (action === 'start') {
			timer.running = !timer.running && timer.left > 0;
			timer.ends = Date.now() + timer.left * 1000;
			this.timers.set(key, timer);
		} else if (action.startsWith('add:')) {
			timer.left = Math.max(0, timer.left + Number(action.slice(4)) * 60);
			timer.ends = Date.now() + timer.left * 1000;
			this.timers.set(key, timer);
		}
		this.watchTimers();
		this.showTimers();
	}

	/** Runs while a timer runs. */
	private watchTimers(): void {
		const running = [...this.timers.values()].some(timer => timer.running);
		if (running && !this.timerTicker) {
			this.timerTicker = this.adapter.setInterval(() => this.tickTimers(), TIMER_TICK_MS) ?? undefined;
		} else if (!running && this.timerTicker) {
			this.adapter.clearInterval(this.timerTicker);
			this.timerTicker = undefined;
		}
	}

	private tickTimers(): void {
		for (const [key, timer] of this.timers) {
			if (!timer.running) {
				continue;
			}
			timer.left = Math.max(0, (timer.ends - Date.now()) / 1000);
			if (timer.left === 0) {
				this.timers.delete(key);
				const tile = this.tileOf(key);
				this.notify({
					title: tile?.name ?? 'TIMER',
					text: t('Timer abgelaufen'),
					level: 'warn',
					beep: TIMER_BEEPS,
					timeout: 0,
				});
				if (tile?.id) {
					void this.adapter.setForeignStateAsync(tile.id, true);
				}
			}
		}
		this.watchTimers();
		this.showTimers();
	}

	private showTimers(): void {
		void this.panel.sendDetail();
		void this.panel.sendRoomPage();
		void this.panel.sendOwnPage();
	}

	/**
	 * Tile of a detail page.
	 *
	 * @param key key of the detail page
	 */
	private tileOf(key: string): RoomTileConfig | undefined {
		const [kind, where, id, slot] = key.split(':');
		if (kind === 'shutter') {
			const item = this.pages.find(page => page.id === where)?.shutters?.items?.[Number(id)];
			return item
				? {
						type: 'shutter',
						name: item.name,
						id: item.levelId,
						setId: item.setId,
						stopId: item.stopId,
						tiltId: item.tiltId,
						invert: item.invert,
					}
				: undefined;
		}
		if (kind !== 'tile') {
			return undefined;
		}
		const tiles =
			where === 'r'
				? tilesOf(this.rooms[Number(id)] ?? { id: '', name: '', rects: [] })
				: normalizeTiles(this.pages.find(page => page.id === id)?.tiles ?? []);
		return tiles.find(tile => tile.slot === Number(slot));
	}

	/**
	 * What a detail page shows.
	 *
	 * @param key key of the detail page
	 */
	private detailView(key: string): DrawnPage | undefined {
		if (key === NOTICE_DETAIL) {
			const notice = this.notices[0];
			return notice ? buildNoticePage(this.theme, notice, this.notices.length - 1) : undefined;
		}
		const [kind, id, index] = key.split(':');
		if (kind === 'schedule') {
			const page = this.pages.find(entry => entry.id === id);
			const item = scheduleItems(id, page?.schedule, this.scheduleChanges)[Number(index)];
			return item ? buildScheduleDetail(this.theme, item) : undefined;
		}
		if (kind === 'car') {
			const page = this.pages.find(entry => entry.id === id);
			return (
				page && buildCarClimate(this.theme, page.car, carId => this.host.values.get(carId), this.carMemory(id))
			);
		}
		if (kind === 'favorites') {
			const page = this.pages.find(entry => entry.id === id);
			const name = page?.music?.players?.[Number(index)]?.name || page?.name;
			return buildFavorites(this.theme, name ?? '', this.favoritesOf(key));
		}
		const tile = this.tileOf(key);
		return tile
			? buildDetail(this.theme, tile, stateId => this.host.values.get(stateId), this.timerOf(key, tile.minutes))
			: undefined;
	}

	/**
	 * A tap on a detail page.
	 *
	 * @param key key of the detail page
	 * @param tap what was tapped
	 */
	private async detailTap(key: string, tap: DrawnTap): Promise<void> {
		if (key === NOTICE_DETAIL) {
			await this.closeNotice();
			return;
		}
		if (key.startsWith('favorites:')) {
			const favorite = this.favoritesOf(key)[Number(tap.action.split(':')[1])];
			if (favorite) {
				await this.panel.closeDetail();
				await this.startFavorite(favorite.writes);
			}
			return;
		}
		if (key.startsWith('car:')) {
			const page = this.pages.find(entry => entry.id === key.slice(4));
			if (page) {
				await this.carAction(page, tap.action);
			}
			return;
		}
		if (key.startsWith('schedule:')) {
			await this.changeSchedule(key, tap.action);
			return;
		}
		const tile = this.tileOf(key);
		if (!tile) {
			return;
		}
		if (tile.type === 'timer') {
			this.timerAction(key, tile, tap.action);
			return;
		}
		const writes = detailWrites(tile, tap.action, tap.ratio, id => this.host.values.get(id));
		const opens = tap.action === 'unlock' || tap.action === 'open';
		if (tile.type === 'lock' && tile.pin && opens) {
			await this.panel.askPin(tile.name ?? t('SCHLOSS'), () => void this.write(writes));
			return;
		}
		await this.write(writes);
	}

	/**
	 * Favorites behind a detail page.
	 *
	 * @param key key of the detail page
	 */
	private favoritesOf(key: string): { name: string; symbol: string; writes: FavoriteWrite[] }[] {
		const [, id, player] = key.split(':');
		const page = this.pages.find(entry => entry.id === id);
		return musicFavorites(page?.music, Number(player), stateId => this.host.values.get(stateId) ?? null);
	}

	private async startFavorite(writes: FavoriteWrite[]): Promise<void> {
		for (const write of writes) {
			const instance = spotifyInstance(write.id);
			if (instance === undefined || typeof write.value !== 'string') {
				await this.write([write]);
			} else {
				await this.startSpotify(instance, write.id, write.value, !!write.shuffle);
			}
		}
	}

	/**
	 * Starts a playlist. The message "play" also wakes an Echo that did not play for a while, the datapoint does not.
	 *
	 * @param instance instance of the spotify-premium adapter
	 * @param id its datapoint playUri, for older versions without the message
	 * @param value value of the favorite
	 * @param shuffle play in random order
	 */
	private async startSpotify(instance: number, id: string, value: string, shuffle: boolean): Promise<void> {
		const base = `spotify-premium.${instance}`;
		const list = /spotify:playlist:([A-Za-z0-9]+)/.exec(value)?.[1];
		let count = 0;
		if (shuffle && list) {
			const found = await this.adapter
				.getForeignStatesAsync(`${base}.playlists.*-${list}.tracksTotal`)
				.catch(() => ({}));
			count = Number(Object.values(found ?? {})[0]?.val) || 0;
		}
		const play = spotifyPlay(value, shuffle, count, Math.random());
		if (!play) {
			await this.write([{ id, value }]);
			return;
		}
		this.adapter.log.debug(`Panel "${this.entry.name}" -> ${base} play ${JSON.stringify(play)}`);
		const answer = (await this.adapter
			.sendToAsync(base, 'play', play, { timeout: SPOTIFY_ANSWER_MS })
			.catch((error: unknown) => ({ error: String(error) }))) as { ok?: boolean; error?: string } | undefined;
		if (!answer?.ok) {
			this.adapter.log.warn(`Spotify did not start the favorite: ${answer?.error ?? 'no answer'}`);
			await this.write([{ id, value }]);
		}
		// Spotify takes the order only once it plays
		this.adapter.setTimeout(
			() => void this.write([{ id: `${base}.player.shuffle`, value: shuffle ? 'on' : 'off' }]),
			SHUFFLE_AFTER_MS,
		);
	}

	private async write(writes: Write[]): Promise<void> {
		for (const write of writes) {
			this.adapter.log.debug(`Panel "${this.entry.name}" -> ${write.id} = ${String(write.value)}`);
			await this.adapter.setForeignStateAsync(write.id, write.value);
		}
	}

	/**
	 * A tile was held down: its details, or the page it belongs to.
	 *
	 * @param key key of the detail page
	 */
	private async tileLong(key: string): Promise<void> {
		const tile = this.tileOf(key);
		if (tile && detailKind(tile)) {
			await this.panel.showDetail(key);
		} else if ((tile?.type === 'heating' || tile?.type === 'page') && tile.pageId) {
			await this.panel.showPage(tile.pageId);
		}
	}

	/**
	 * Keeps a change of a switching time, also over a restart.
	 *
	 * @param key key of the detail page
	 * @param action what was tapped
	 */
	private async changeSchedule(key: string, action: string): Promise<void> {
		const [, id, index] = key.split(':');
		const page = this.pages.find(entry => entry.id === id);
		const item = scheduleItems(id, page?.schedule, this.scheduleChanges)[Number(index)];
		if (!item) {
			return;
		}
		const changes = { ...this.scheduleChanges[id] };
		changes[Number(index)] = { ...changes[Number(index)], ...scheduleChange(item, action) };
		this.scheduleChanges = { ...this.scheduleChanges, [id]: changes };
		await this.adapter.setStateAsync(`${this.path}.schedules`, JSON.stringify(this.scheduleChanges), true);
		void this.panel.sendDetail();
		void this.panel.sendOwnPage();
	}

	/**
	 * Runs the switching times of this minute.
	 *
	 * @param now current time
	 */
	private async runSchedules(now: Date): Promise<void> {
		const minute = `${now.getHours()}:${now.getMinutes()}`;
		if (minute === this.lastMinute) {
			return;
		}
		this.lastMinute = minute;
		for (const page of this.pages) {
			if (page.type === 'schedule') {
				await this.write(dueWrites(scheduleItems(page.id, page.schedule, this.scheduleChanges), now));
			}
		}
	}

	/**
	 * Points of a chart; the history adapter answers later, then the page is drawn again.
	 *
	 * @param page the chart page
	 */
	private chartPoints(page: PageConfig): ChartPoint[] {
		const config = page.chart;
		if (config?.jsonId) {
			return parseChartJson(this.host.values.get(config.jsonId));
		}
		const key = `${page.id}:${this.ranges.get(page.id) ?? 0}`;
		const cached = this.charts.get(key);
		if (config?.id && (!cached || Date.now() - cached.at > CHART_REFRESH_MS)) {
			void this.loadChart(page, key);
		}
		return cached?.points ?? [];
	}

	/**
	 * Asks the history adapter.
	 *
	 * @param page the chart page
	 * @param key key of the chart
	 */
	private async loadChart(page: PageConfig, key: string): Promise<void> {
		if (this.chartsLoading.has(key) || !page.chart?.id) {
			return;
		}
		this.chartsLoading.add(key);
		const range = CHART_RANGES[Number(key.split(':').pop())];
		const end = Date.now();
		const span = range.hours * 3_600_000;
		try {
			const answer = (await this.adapter.sendToAsync(
				page.chart.history || 'history.0',
				'getHistory',
				{
					id: page.chart.id,
					options: { start: end - span, end, aggregate: 'average', step: span / range.points },
				},
				{ timeout: CHART_ANSWER_MS },
			)) as { result?: { ts: number; val: unknown }[] } | undefined;
			const points = historyPoints(answer?.result ?? [], end, range.hours, range.points);
			this.charts.set(key, { at: Date.now(), points });
			void this.panel.sendOwnPage();
		} catch (error) {
			this.adapter.log.warn(`Chart "${page.name}": ${(error as Error).message}`);
			this.charts.set(key, { at: Date.now(), points: this.charts.get(key)?.points ?? [] });
		} finally {
			this.chartsLoading.delete(key);
		}
	}

	/**
	 * A tap on a page the adapter draws itself.
	 *
	 * @param page the page
	 * @param action what was tapped
	 */
	private async drawnAction(page: PageConfig, action: string): Promise<void> {
		const get = (id: string): ioBroker.StateValue | undefined => this.host.values.get(id);
		if (page.type === 'climate') {
			if (action === 'next') {
				const next = ((this.zones.get(page.id) ?? 0) + 1) % (page.climate?.zones?.length ?? 1);
				this.zones.set(page.id, next);
				await this.panel.sendPage();
				return;
			}
			await this.write(climateWrites(page.climate, this.zones.get(page.id) ?? 0, action, get));
		} else if (page.type === 'alarm' && action.startsWith('mode:')) {
			const mode = action.slice(5) as AlarmMode;
			const writes = alarmWrites(page.alarm, mode, get);
			if (alarmNeedsPin(page.alarm, mode)) {
				await this.panel.askPin(page.name, () => void this.write(writes));
			} else {
				await this.write(writes);
			}
		} else if (page.type === 'chart' && action === 'range') {
			this.ranges.set(page.id, ((this.ranges.get(page.id) ?? 0) + 1) % CHART_RANGES.length);
			await this.panel.sendPage();
		} else if (page.type === 'schedule') {
			await this.scheduleAction(page, action);
		} else if (page.type === 'energy' && action.startsWith('open:')) {
			const target = page.energy?.links?.[action.slice(5) as EnergyPart];
			if (target && target !== page.id) {
				await this.panel.showPage(target);
			}
		} else if (page.type === 'robot') {
			await this.robotAction(page, action);
		} else if (page.type === 'car') {
			await this.carAction(page, action);
		}
	}

	/**
	 * The wallbox page an energy page is linked with.
	 *
	 * @param page the energy page
	 */
	private linkedWallbox(page: PageConfig): WallboxConfig | undefined {
		const id = page.energy?.view && page.energy.view !== 'grid' ? page.energy.links?.car : undefined;
		return id ? this.pages.find(entry => entry.id === id && entry.type === 'wallbox')?.wallbox : undefined;
	}

	private energyScene(page: PageConfig): EnergyScene {
		return {
			step: this.energyStep,
			sky: skyAt(new Date(), this.host.position),
			hours: this.energyHours(page),
			wallbox: this.linkedWallbox(page),
		};
	}

	/** The dashes on the pipes of the shown energy page move on. */
	private moveEnergy(): void {
		const shown = this.pages.find(page => page.id === this.panel.shownPage);
		if (shown?.type === 'energy' && energyMoves(shown.energy)) {
			this.energyStep = (this.energyStep + 1) % 1000;
			void this.panel.sendOwnPage();
		}
	}

	/**
	 * Today by the hour; the history adapter answers later, then the page is drawn again.
	 *
	 * @param page the energy page
	 */
	private energyHours(page: PageConfig): (number | undefined)[] {
		const id = historyIdOf(page.energy);
		if (!id) {
			return [];
		}
		const cached = this.energyDays.get(page.id);
		const midnight = new Date().setHours(0, 0, 0, 0);
		if (!cached || cached.midnight !== midnight || Date.now() - cached.at > CHART_REFRESH_MS) {
			// marked before the answer: it is asked only once
			const hours = cached?.midnight === midnight ? cached.hours : [];
			this.energyDays.set(page.id, { at: Date.now(), midnight, hours });
			void this.loadEnergyHours(page, id, midnight);
		}
		return this.energyDays.get(page.id)?.hours ?? [];
	}

	private async loadEnergyHours(page: PageConfig, id: string, midnight: number): Promise<void> {
		try {
			const answer = (await this.adapter.sendToAsync(
				page.energy?.history?.trim() ?? '',
				'getHistory',
				{ id, options: { start: midnight, end: Date.now(), aggregate: 'average', step: 3_600_000 } },
				{ timeout: CHART_ANSWER_MS },
			)) as { result?: { ts: number; val: unknown }[] } | undefined;
			const hours = hoursOfDay(Array.isArray(answer?.result) ? answer.result : [], midnight);
			this.energyDays.set(page.id, { at: Date.now(), midnight, hours });
			void this.panel.sendOwnPage();
		} catch (error) {
			this.adapter.log.warn(`Energy page "${page.name}": ${(error as Error).message}`);
		}
	}

	private robotMemory(id: string): RobotMemory {
		let memory = this.robots.get(id);
		if (!memory) {
			memory = newRobotMemory();
			this.robots.set(id, memory);
		}
		return memory;
	}

	private carMemory(id: string): CarMemory {
		let memory = this.cars.get(id);
		if (!memory) {
			memory = newCarMemory();
			this.cars.set(id, memory);
		}
		return memory;
	}

	/**
	 * A tap on a car page or on its climate view.
	 *
	 * @param page the page
	 * @param action what was tapped
	 */
	private async carAction(page: PageConfig, action: string): Promise<void> {
		const memory = this.carMemory(page.id);
		const before = memory.busy;
		const { writes, climate, pin } = carTap(page.car, memory, action, id => this.host.values.get(id), Date.now());
		if (climate) {
			await this.panel.showDetail(`car:${page.id}`);
			return;
		}
		if (pin) {
			await this.panel.askPin(page.name, () => void this.carAction(page, 'unlock'));
			return;
		}
		const draw = async (): Promise<void> => {
			await this.panel.sendDetail();
			await this.panel.sendOwnPage();
		};
		// later the button goes back by itself: without a second tap, or without an answer of the car
		const waits = memory.ask ? [CAR_ASK_MS] : memory.busy !== before ? [CAR_SENT_MS, CAR_BUSY_MS] : [];
		for (const wait of waits) {
			this.adapter.setTimeout(() => void draw(), wait + 50);
		}
		await draw();
		await this.write(writes);
	}

	private async robotAction(page: PageConfig, action: string): Promise<void> {
		const memory = this.robotMemory(page.id);
		const { writes, release } = robotTap(page.robot, memory, action, id => this.host.values.get(id));
		if (memory.done) {
			this.adapter.setTimeout(() => {
				memory.done = undefined;
				void this.panel.sendOwnPage();
			}, PRESSED_MS);
		}
		await this.panel.sendOwnPage();
		await this.write(writes);
		if (release.length > 0) {
			this.adapter.setTimeout(() => void this.write(release), RELEASE_MS);
		}
	}

	/** A robot page that was left starts with its rooms again, nothing is chosen. */
	private forgetRobots(): void {
		for (const [id, memory] of this.robots) {
			if (this.panel.shownPage !== id) {
				memory.care = false;
				memory.selected = [];
				memory.page = 0;
			}
		}
	}

	private async scheduleAction(page: PageConfig, action: string): Promise<void> {
		const [kind, index] = action.split(':');
		if (kind === 'next') {
			const pages = Math.ceil((page.schedule?.items?.length ?? 0) / 4);
			this.listPages.set(page.id, ((this.listPages.get(page.id) ?? 0) + 1) % Math.max(1, pages));
			await this.panel.sendPage();
		} else if (kind === 'row') {
			await this.panel.showDetail(`schedule:${page.id}:${index}`);
		} else if (kind === 'switch') {
			await this.changeSchedule(`schedule:${page.id}:${index}`, 'toggle');
		}
	}

	/**
	 * A message from the broker; everything that is not for this panel is ignored.
	 *
	 * @param topic MQTT topic
	 * @param payload MQTT payload as text
	 */
	public handleMessage(topic: string, payload: string): void {
		this.panel.handleMqtt(topic, payload).catch((error: Error) => {
			this.adapter.log.error(`Panel message failed: ${error.message}`);
		});
		void this.handleDevice(topic, payload);
		const status = parseStatusMessage(topic, payload, this.entry.topic);
		if (isLifeSign(topic, this.entry.topic)) {
			const seen = watchSeen(this.watch, Date.now());
			this.watch = seen.watch;
			if (seen.alive && this.known.online !== true) {
				// the panel came back, maybe with new software
				status.online = true;
				if (this.driverUpdate) {
					// the driver reports no progress: it is through when Tasmota is back
					this.driverUpdate = false;
					status.flash = UPDATE_DONE;
				}
				void this.requestStatus();
			}
		} else if (topic === `tele/${this.entry.topic}/LWT` && payload.trim() === 'Online') {
			// maybe an old message the broker keeps: ask, the answer is the sign of life
			void this.requestStatus();
			if (this.driverUpdate) {
				// during an update it is fresh: Tasmota is back, also when it restarted too fast for "Offline"
				this.driverUpdate = false;
				status.flash = UPDATE_DONE;
			}
		}
		void this.setStatus(status);
		if (status.flash === UPDATE_DONE) {
			this.adapter.setTimeout(() => void this.setStatus({ flash: '' }), DONE_SHOWN_MS);
		}
	}

	/**
	 * Shows the touch measurement on the panel, from the admin.
	 *
	 * @returns why it cannot start now, or undefined
	 */
	public async startTouchTest(): Promise<string | undefined> {
		// a notice stays until somebody saw it, its timer would close the measurement
		if (this.panel.shownDetail === NOTICE_DETAIL) {
			return t('Am Panel steht eine Meldung. Erst bestätigen, dann Touch messen.');
		}
		// at night the panel stays dark
		if (this.panel.isNight) {
			return t('Am Panel ist Nachtruhe. Touch messen geht erst danach.');
		}
		this.restartIdleTimer();
		this.restartHomeTimer();
		await this.panel.startTouchTest();
		return undefined;
	}

	/**
	 * An update was started.
	 *
	 * @param what display software, driver or Tasmota
	 */
	public async updateStarted(what: UpdateKind): Promise<void> {
		// driver and Tasmota report no progress: they are through when Tasmota is back
		this.driverUpdate = what !== 'tft';
		await this.setStatus({
			flash: what === 'tft' ? UPDATE_TFT : what === 'driver' ? UPDATE_DRIVER : UPDATE_TASMOTA,
		});
	}

	private async requestStatus(): Promise<void> {
		for (const command of statusRequests(this.entry.topic)) {
			await this.host.publish(command.topic, command.payload);
		}
	}

	/**
	 * Writes what the panel reports about itself.
	 *
	 * @param status new values
	 */
	public async setStatus(status: PanelStatus): Promise<void> {
		// a driver that was just installed does not know the occasion yet
		const newDriver = !!status.driver && status.driver !== this.known.driver;
		this.ip = status.ip ?? this.ip;
		this.known = { ...this.known, ...status };
		if (status.tft) {
			this.checkDecoration();
		}
		if (newDriver && this.seasonSent !== undefined) {
			await this.sendSeason(true);
		}
		if (status.temperature !== undefined) {
			const offset = Number(this.entry.tempOffset) || 0;
			status = { ...status, temperature: Math.round((status.temperature + offset) * 10) / 10 };
		}
		for (const [key, value] of Object.entries(status)) {
			await this.adapter.setStateChangedAsync(`${this.path}.info.${key}`, value, true);
		}
	}

	/**
	 * Takes relay and button messages of the panel into the states.
	 *
	 * @param topic MQTT topic
	 * @param payload MQTT payload as text
	 */
	private async handleDevice(topic: string, payload: string): Promise<void> {
		const entry = this.entry;
		for (const event of parseDeviceMessage(topic, payload, entry.topic)) {
			if (event.kind === 'relay') {
				this.relays[event.index - 1] = event.on;
				await this.adapter.setStateChangedAsync(`${this.path}.relay${event.index}`, event.on, true);
				void this.panel.sendOwnPage();
				continue;
			}
			this.adapter.log.debug(`${entry.name}: button ${event.index}: ${event.action}`);
			await this.adapter.setStateAsync(`${this.path}.button${event.index}`, event.action, true);
			const gesture = buttonGesture(
				event.index === 1 ? entry.button1Gesture : entry.button2Gesture,
				entry.buttonsImmediate,
			);
			// coupled to a relay in the settings: switch it
			const relay = buttonRelay(
				event.index === 1 ? entry.button1Target : entry.button2Target,
				gesture,
				event.action,
			);
			if (relay !== undefined) {
				const command = relayCommand(entry.topic, relay, 'toggle');
				await this.sendOnce(command.topic, command.payload);
			}
			// and/or toggle any other datapoint
			const target = event.index === 1 ? entry.button1State : entry.button2State;
			if (target && gesture === event.action) {
				await this.toggleState(target);
			}
		}
	}

	/**
	 * A script or the user switches a relay: tell the panel (its own message comes back with ack).
	 * Sent once: the broker repeats stored commands after every reconnect and would switch the relay again.
	 *
	 * @param index relay number
	 * @param on target state
	 */
	public switchRelay(index: number, on: boolean): void {
		const command = relayCommand(this.entry.topic, index, on);
		void this.sendOnce(command.topic, command.payload);
	}

	/**
	 * Toggles a boolean datapoint (a number is switched between 0 and 1).
	 *
	 * @param id datapoint id
	 */
	private async toggleState(id: string): Promise<void> {
		try {
			const state = await this.adapter.getForeignStateAsync(id);
			const next = typeof state?.val === 'number' ? (state.val ? 0 : 1) : !state?.val;
			await this.adapter.setForeignStateAsync(id, next, false);
		} catch (e) {
			this.adapter.log.warn(`Button: cannot toggle ${id}: ${(e as Error).message}`);
		}
	}

	/** Restarts the countdown to the screensaver. */
	private restartIdleTimer(): void {
		if (this.idleTimer) {
			this.adapter.clearTimeout(this.idleTimer);
			this.idleTimer = undefined;
		}
		// at night a touch wakes the panel for a short time only
		const seconds = Number(
			this.panel.isNight ? (this.settings.nightWake ?? 20) : (this.settings.saverTimeout ?? 0),
		);
		if (seconds > 0) {
			this.idleTimer =
				this.adapter.setTimeout(() => {
					this.idleTimer = undefined;
					// a notice stays until somebody saw it
					if (this.panel.shownDetail !== NOTICE_DETAIL) {
						void this.panel.showSaver();
					}
				}, seconds * 1000) ?? undefined;
		}
	}

	/** Restarts the countdown back to the start page. */
	private restartHomeTimer(): void {
		if (this.homeTimer) {
			this.adapter.clearTimeout(this.homeTimer);
			this.homeTimer = undefined;
		}
		const seconds = Number(this.settings.homeAfter ?? this.entry.homeAfter ?? 0);
		if (seconds > 0) {
			this.homeTimer =
				this.adapter.setTimeout(() => {
					this.homeTimer = undefined;
					if (this.panel.shownDetail !== NOTICE_DETAIL) {
						void this.panel.goHome();
					}
				}, seconds * 1000) ?? undefined;
		}
	}

	/** Redraws the weather once, even if many datapoints changed together. */
	private scheduleWeather(): void {
		if (this.weatherTimer) {
			this.adapter.clearTimeout(this.weatherTimer);
		}
		this.weatherTimer =
			this.adapter.setTimeout(() => {
				this.weatherTimer = undefined;
				void this.panel.sendWeather();
			}, WEATHER_DEBOUNCE_MS) ?? undefined;
	}

	private pageIds(page: PageConfig): string[] {
		if (page.type === 'climate') {
			return climateIds(page.climate);
		}
		if (page.type === 'alarm') {
			return alarmIds(page.alarm);
		}
		if (page.type === 'robot') {
			return robotIds(page.robot);
		}
		if (page.type === 'car') {
			return carIds(page.car);
		}
		if (page.type === 'chart') {
			return page.chart?.jsonId ? [page.chart.jsonId] : [];
		}
		if (page.type === 'schedule') {
			return [];
		}
		if (page.type === 'departures') {
			return [departuresId(page.departures)];
		}
		if (page.type === 'energy') {
			const wallbox = this.linkedWallbox(page);
			return [...energyIds(page.energy), ...(wallbox ? wallboxIds(wallbox) : [])];
		}
		if (page.type === 'wallbox') {
			return wallboxIds(page.wallbox);
		}
		if (page.type === 'shutters') {
			return shutterIds(page.shutters);
		}
		if (page.type === 'screen') {
			return screenIds(page.screen);
		}
		if (page.type === 'network') {
			return networkIds(page.network);
		}
		if (page.type === 'music') {
			return musicIds(page.music);
		}
		return page.type === 'trash' ? trashIds(page.trash) : tileIds(page.tiles ?? []);
	}

	private pageView(id: string): PageView | undefined {
		const page = this.pages.find(entry => entry.id === id);
		if (!page) {
			return undefined;
		}
		const get = (stateId: string): ioBroker.StateValue | undefined => this.host.values.get(stateId);
		const theme = this.theme;
		if (page.type === 'climate') {
			const zone = this.zones.get(id) ?? 0;
			return { kind: 'drawn', page: buildClimatePage(theme, page.name, page.climate, zone, get) };
		}
		if (page.type === 'alarm') {
			return { kind: 'drawn', page: buildAlarmPage(theme, page.name, page.alarm, get) };
		}
		if (page.type === 'robot') {
			return {
				kind: 'drawn',
				page: buildRobotPage(theme, page.name, page.robot, get, this.robotMemory(id)),
			};
		}
		if (page.type === 'car') {
			return { kind: 'drawn', page: buildCarPage(theme, page.name, page.car, get, this.carMemory(id)) };
		}
		if (page.type === 'chart') {
			const range = this.ranges.get(id) ?? 0;
			return { kind: 'drawn', page: buildChartPage(theme, page.name, page.chart, this.chartPoints(page), range) };
		}
		if (page.type === 'schedule') {
			const items = scheduleItems(id, page.schedule, this.scheduleChanges);
			return { kind: 'drawn', page: buildSchedulePage(theme, page.name, items, this.listPages.get(id) ?? 0) };
		}
		if (page.type === 'departures') {
			return {
				kind: 'departures',
				page: buildDeparturesPage(page.departures, get(departuresId(page.departures)), new Date()),
			};
		}
		if (page.type === 'energy') {
			return page.energy?.view && page.energy.view !== 'grid'
				? { kind: 'drawn', page: buildEnergyView(theme, page.name, page.energy, get, this.energyScene(page)) }
				: { kind: 'boxes', page: buildEnergyPage(page.energy, get) };
		}
		if (page.type === 'wallbox') {
			return { kind: 'boxes', page: buildWallboxPage(page.wallbox, get) };
		}
		if (page.type === 'service') {
			return { kind: 'service', page: this.servicePage(page) };
		}
		if (page.type === 'music') {
			return { kind: 'music', page: buildMusicPage(page.name, page.music, id => get(id) ?? null) };
		}
		if (page.type === 'network') {
			const password = readSecrets(this.settings.wifiPasswords)[page.id] ?? page.network?.password;
			return {
				kind: 'network',
				page: buildNetworkPage(page.name, { ...page.network, password }, id => get(id) ?? null),
			};
		}
		if (page.type === 'screen') {
			return { kind: 'screen', page: buildScreenPage(page.name, page.screen, id => get(id) ?? null) };
		}
		if (page.type === 'shutters') {
			return {
				kind: 'shutters',
				page: buildShuttersPage(
					page.name,
					page.shutters,
					id => get(id) ?? null,
					id => this.shutterMoves.get(id)?.direction ?? DIRECTION.none,
				),
			};
		}
		return page.type === 'trash'
			? { kind: 'trash', page: buildTrashPage(page.trash, get(trashJsonId(page.trash)), new Date()) }
			: {
					kind: 'tiles',
					page: buildTilesPage(
						page.name,
						'',
						page.tiles ?? [],
						get,
						tile => this.tileText(`tile:p:${id}:${tile.slot}`, tile),
						this.pageInfo,
					),
				};
	}

	private menuEntries(): MenuEntry[] {
		return this.pages
			.filter(page => page.menu !== false)
			.map(page => ({ id: page.id, page: this.pageInfo(page.id) }));
	}

	/**
	 * Looks at the pages that depend on the time (garbage reminder from 18:00) and on data:
	 * redraws what is shown and opens pages that want to open themselves.
	 */
	private checkPages(): void {
		let changed = false;
		for (const page of this.pages) {
			if (page.type === 'tiles') {
				continue;
			}
			const { status, attention } = this.pageStatus(page);
			// the whole text counts: floor plan tile and menu show it
			const signal = `${attention ? '!' : ''}${status}`;
			if (this.pageSignals.get(page.id) === signal) {
				continue;
			}
			const first = !this.pageSignals.has(page.id);
			this.pageSignals.set(page.id, signal);
			changed = true;
			if (!first && attention && page.type === 'alarm') {
				this.beep(ALARM_BEEPS);
				void this.panel.openPageNow(page.id, true);
			} else if (!first && attention && page.autoOpen) {
				void this.panel.openPageNow(page.id);
			}
		}
		if (changed) {
			void this.panel.sendRooms();
			// page tiles on a room page show the status, too
			void this.panel.sendRoomPage();
			void this.panel.sendOwnPage();
		}
	}

	/**
	 * Tap on an own page.
	 *
	 * @param id page id
	 * @param action what was tapped
	 */
	private async pageAction(id: string, action: PageAction): Promise<void> {
		const page = this.pages.find(entry => entry.id === id);
		const view = this.pageView(id);
		if (!page || !view) {
			return;
		}
		const values = this.host.values;
		let writes: { id: string; value: ioBroker.StateValue }[] = [];
		if (action.kind === 'done' && view.kind === 'trash') {
			writes = trashDoneWrites(page.trash, view.page);
		} else if (action.kind === 'button' && page.type === 'wallbox') {
			writes = wallboxToggle(page.wallbox, stateId => values.get(stateId));
		} else if (action.kind === 'service') {
			await this.serviceAction(action.action);
		} else if (action.kind === 'favorites') {
			await this.panel.showDetail(`favorites:${id}:${action.player}`);
		} else if (action.kind === 'music' && page.type === 'music') {
			writes = musicWrites(page.music, action.player, action.command, stateId => values.get(stateId) ?? null);
		} else if (action.kind === 'screen' && page.type === 'screen') {
			writes = screenWrites(page.screen, action.command, stateId => values.get(stateId) ?? null);
		} else if (action.kind === 'shutters' && page.type === 'shutters') {
			writes = shutterWrites(page.shutters, action.items, action.command);
		} else if (action.kind === 'drawn') {
			await this.drawnAction(page, action.action);
		} else if (action.kind === 'tileLong') {
			await this.tileLong(`tile:p:${id}:${action.slot}`);
		} else if (action.kind === 'shutterLong') {
			await this.panel.showDetail(`shutter:${id}:${action.index}`);
		} else if (action.kind === 'tile') {
			const tile = normalizeTiles(page.tiles ?? []).find(entry => entry.slot === action.slot);
			if (tile && tapOpensDetail(tile)) {
				await this.panel.showDetail(`tile:p:${id}:${tile.slot}`);
				return;
			}
			if (tile && this.openedByTile(tile, action.part)) {
				return;
			}
			writes = tile ? tileWrites(tile, action.part, stateId => values.get(stateId)) : [];
			if (tile?.type === 'button' && tile.id) {
				this.buttonPressed(`tile:p:${id}:${tile.slot}`, tile);
			}
		}
		for (const write of writes) {
			this.adapter.log.debug(`Tap on page "${page.name}" -> ${write.id} = ${write.value}`);
			await this.adapter.setForeignStateAsync(write.id, write.value);
		}
	}

	/**
	 * Symbol and status of a page, for the menu and for floor plan tiles that open it.
	 *
	 * @param page page settings
	 */
	private pageStatus(page: PageConfig): PageStatus {
		return pageStatus(page, id => this.host.values.get(id), new Date(), this.pageData);
	}

	/** data of the pages that is in no datapoint */
	private readonly pageData: PageData = {
		points: page => this.chartPoints(page),
		schedule: page => scheduleItems(page.id, page.schedule, this.scheduleChanges),
	};

	private readonly pageInfo: PageInfoOf = id =>
		pageTileInfo(
			this.pages.find(page => page.id === id),
			stateId => this.host.values.get(stateId),
			new Date(),
			this.pageData,
		);

	private roomViewOf(room: RoomConfig): RoomView {
		const opens = opensOf(room);
		const page = opens.startsWith('page:') ? this.pages.find(entry => entry.id === opens.slice(5)) : undefined;
		if (page) {
			const { icon, status, attention } = this.pageStatus(page);
			return {
				name: room.name,
				rects: room.rects,
				floor: room.floor ?? '',
				active: attention,
				temp: '',
				window: false,
				opens,
				page: { icon, status },
			};
		}
		const values = this.host.values;
		const light = room.stateId ? values.get(room.stateId) : undefined;
		const temp = room.tempId ? values.get(room.tempId) : undefined;
		return {
			name: room.name,
			rects: room.rects,
			floor: room.floor ?? '',
			active: light === true,
			temp: roomTempText(temp),
			window: (room.windowIds ?? []).some(id => values.get(id) === true),
			opens: opensOf(room),
			dim: !roomHasFunction(room),
		};
	}

	/**
	 * Tap on a tile of the room page: writes the datapoints.
	 *
	 * @param roomIndex index of the room
	 * @param slot tile number
	 * @param part touched part of the tile
	 */
	private async tileTap(roomIndex: number, slot: number, part: TilePart): Promise<void> {
		const room = this.rooms[roomIndex];
		const tile = room ? tilesOf(room).find(entry => entry.slot === slot) : undefined;
		if (!room || !tile) {
			return;
		}
		if (tapOpensDetail(tile)) {
			await this.panel.showDetail(`tile:r:${roomIndex}:${slot}`);
			return;
		}
		if (this.openedByTile(tile, part)) {
			return;
		}
		for (const write of tileWrites(tile, part, id => this.host.values.get(id))) {
			this.adapter.log.debug(`Tap on "${room.name}" ${tile.type} -> ${write.id} = ${write.value}`);
			await this.adapter.setForeignStateAsync(write.id, write.value);
		}
		if (tile.type === 'button' && tile.id) {
			this.buttonPressed(`tile:r:${roomIndex}:${slot}`, tile);
		}
	}

	/**
	 * A screen tile with a page opens it instead of switching.
	 *
	 * @param tile the tile
	 * @param part touched part of the tile
	 */
	private openedByTile(tile: RoomTileConfig, part: TilePart): boolean {
		if (tile.type === 'page') {
			// a page that is gone: nothing happens
			void this.panel.showPage(tile.pageId ?? '');
			return true;
		}
		if ((tile.type !== 'screen' && tile.type !== 'music') || !tile.pageId || part !== 'body') {
			return false;
		}
		const page = this.pages.find(entry => entry.id === tile.pageId && entry.type === tile.type);
		if (page) {
			void this.panel.showPage(page.id);
		}
		return !!page;
	}

	private async toggle(stateId: string | undefined, label: string | undefined): Promise<void> {
		if (!stateId) {
			return;
		}
		const value = this.host.values.get(stateId);
		if (typeof value !== 'boolean') {
			this.adapter.log.warn(`"${label}": only boolean datapoints can be toggled in this version`);
			return;
		}
		this.adapter.log.debug(`Tap on "${label}" -> ${stateId} = ${!value}`);
		await this.adapter.setForeignStateAsync(stateId, !value);
	}

	/**
	 * A watched datapoint changed: redraws what shows it.
	 *
	 * @param id datapoint id
	 */
	public stateChanged(id: string): void {
		this.watchShutter(id);
		for (const page of this.pages.filter(entry => entry.type === 'robot' && robotIds(entry.robot).includes(id))) {
			robotSeen(page.robot, this.robotMemory(page.id), stateId => this.host.values.get(stateId), id);
		}
		for (const page of this.pages.filter(entry => entry.type === 'car' && isByd(entry.car))) {
			carSeen(page.car, this.carMemory(page.id), stateId => this.host.values.get(stateId), Date.now());
		}
		this.checkRules(id);
		void this.panel.sendDetail();
		if (weatherStateIds(this.weather).includes(id)) {
			this.scheduleWeather();
		}
		if (this.rooms.some(room => room.stateId === id || room.tempId === id || room.windowIds?.includes(id))) {
			void this.panel.sendRooms();
		}
		this.checkPages();
		const onPage = this.pages.some(page => this.pageIds(page).includes(id));
		if (onPage) {
			void this.panel.sendRooms();
		}
		if (this.panel.shownPage !== '' && onPage) {
			void this.panel.sendOwnPage();
		}
		const shown = this.rooms[this.panel.shownRoom];
		if (shown && roomPageIds(shown).includes(id)) {
			void this.panel.sendRoomPage();
		}
	}

	/**
	 * Rules fire when they start to match, not as long as they match.
	 *
	 * @param id datapoint id
	 */
	private checkRules(id: string): void {
		for (const rule of this.rules.filter(entry => entry.id === id)) {
			const matches = ruleMatches(rule, this.host.values.get(id));
			const key = `${rule.id}:${rule.title}`;
			if (matches && this.ruleStates.get(key) === false) {
				this.notify(ruleNotice(rule));
			}
			this.ruleStates.set(key, matches);
		}
	}

	/**
	 * A shutter whose position changes is moving; it stopped when nothing changed for a while.
	 *
	 * @param id datapoint id
	 */
	private watchShutter(id: string): void {
		const item = this.pages
			.flatMap(page => (page.type === 'shutters' ? (page.shutters?.items ?? []) : []))
			.find(entry => entry.levelId === id);
		if (!item) {
			return;
		}
		const now = openPercent(this.host.values.get(id) ?? null, item.invert);
		const direction = directionOf(this.shutterLevels.get(id), now);
		this.shutterLevels.set(id, now);
		if (direction === DIRECTION.none) {
			return;
		}
		const running = this.shutterMoves.get(id);
		if (running?.timer) {
			this.adapter.clearTimeout(running.timer);
		}
		const timer = this.adapter.setTimeout(() => {
			this.shutterMoves.delete(id);
			void this.panel.sendOwnPage();
		}, MOVING_MS);
		this.shutterMoves.set(id, { direction, timer: timer ?? undefined });
	}

	/** Stops the timers. */
	public stop(): void {
		for (const timer of [
			this.idleTimer,
			this.homeTimer,
			this.weatherTimer,
			this.noticeTimer,
			this.confirmTimer,
			this.pauseTimer,
			...[...this.shutterMoves.values()].map(move => move.timer),
		]) {
			if (timer) {
				this.adapter.clearTimeout(timer);
			}
		}
		if (this.timerTicker) {
			this.adapter.clearInterval(this.timerTicker);
		}
		if (this.watchTimer) {
			this.adapter.clearInterval(this.watchTimer);
		}
		if (this.energyTimer) {
			this.adapter.clearInterval(this.energyTimer);
		}
	}

	/** Asks a silent panel whether it is still there, and marks it offline when it does not answer. */
	private checkConnection(): void {
		const step = watchTick(this.watch, Date.now());
		this.watch = step.watch;
		if (step.action === 'ask') {
			void this.requestStatus();
		} else if (step.action === 'offline' && this.known.online !== false) {
			this.adapter.log.info(`${this.entry.name}: no answer, panel is offline`);
			void this.setStatus({ online: false });
		}
	}
}
