/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import {
	buttonRelay,
	DEVICE_COUNT,
	UPDATE_DONE,
	UPDATE_DRIVER,
	UPDATE_TFT,
	deviceTopics,
	parseDeviceMessage,
	parseStatusMessage,
	relayCommand,
	statusRequests,
	type PanelStatus,
} from './device';
import { parseRooms, PLAIN_ROOMS, type RoomConfig, type RoomTileConfig, type RoomView } from './floorplan';
import { isNight } from './night';
import { Panel, type MenuEntry, type PageAction, type PageView } from './panel';
import { iconOf, PAGE_ICONS, parsePages, readSecrets, type PageConfig } from './pages';
import { panelPath, type Native, type PanelEntry } from './panelconfig';
import { normalizeAccent } from './protocol';
import { updateTopics } from './updates';
import { buildDeparturesPage, departuresId, departuresStatus } from './departurepage';
import {
	buildEnergyPage,
	buildWallboxPage,
	energyIds,
	energyStatus,
	wallboxIds,
	wallboxStatus,
	wallboxToggle,
} from './powerpage';
import {
	buildRoomPage,
	buildTilesPage,
	normalizeTiles,
	opensOf,
	roomHasFunction,
	roomPageIds,
	tileIds,
	tilesOf,
	tileWrites,
	type TilePart,
} from './roompage';
import { buildMusicPage, musicIds, musicStatus, musicWrites } from './musicpage';
import { buildNetworkPage, networkIds, networkStatus } from './networkpage';
import { buildScreenPage, linkScreenTiles, screenIds, screenStatus, screenWrites } from './screenpage';
import {
	buildShuttersPage,
	DIRECTION,
	directionOf,
	MOVING_MS,
	openPercent,
	shutterIds,
	shuttersStatus,
	shutterWrites,
	type Direction,
} from './shutterpage';
import { buildTrashPage, trashDoneWrites, trashIds, trashJsonId, trashStatus } from './trashpage';
import { buildWeatherView, resolveWeather, weatherStateIds, type WeatherConfig } from './weather';

const WEATHER_DEBOUNCE_MS = 2000;
/** a finished update stays in the admin for so long */
const DONE_SHOWN_MS = 30_000;
/** the broker has forwarded a command by then */
const ONE_SHOT_CLEAR_MS = 3000;
/** states below panels.<id>.info */
const STATUS_STATES: { key: keyof PanelStatus; name: string; type: 'boolean' | 'string'; role: string }[] = [
	{ key: 'online', name: 'Panel online', type: 'boolean', role: 'indicator.reachable' },
	{ key: 'ip', name: 'IP-Adresse', type: 'string', role: 'info.ip' },
	{ key: 'driver', name: 'Treiber-Version', type: 'string', role: 'text' },
	{ key: 'tft', name: 'Display-Version', type: 'string', role: 'text' },
	{ key: 'model', name: 'Display-Modell', type: 'string', role: 'text' },
	{ key: 'flash', name: 'Update-Fortschritt', type: 'string', role: 'text' },
];

/** what a panel needs from the adapter */
export interface RuntimeHost {
	adapter: ioBroker.Adapter;
	/** running in the dev-server: the demo rooms and pages */
	dev: boolean;
	/** current values of all watched datapoints, shared by the panels */
	values: Map<string, ioBroker.StateValue>;
	publish: (topic: string, payload: string) => Promise<void>;
}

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
	/** a driver update runs, it ends with the restart of Tasmota */
	private driverUpdate = false;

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
			this.adapter.log.warn(
				`${entry.name}: page settings invalid, using the default pages: ${parsedPages.error}`,
			);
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
		this.panel = new Panel({
			topic: entry.topic,
			getWeather: () => buildWeatherView(this.weather, id => host.values.get(id), new Date()),
			dimActive: settings.dimActive ?? 100,
			dimSaver: settings.dimSaver ?? 20,
			nightWake: Number(settings.nightWake ?? 20),
			accent: normalizeAccent(settings.accent),
			startPage: entry.startPage,
			onActivity: () => {
				this.restartIdleTimer();
				this.restartHomeTimer();
			},
			onHello: (tft, model) => void this.setStatus({ online: true, tft, model }),
			publish: host.publish,
			getRooms: () => this.rooms.map(room => this.roomViewOf(room)),
			getRoomPage: index =>
				this.rooms[index] ? buildRoomPage(this.rooms[index], id => host.values.get(id)) : undefined,
			getMenu: () => this.menuEntries(),
			getPage: id => this.pageView(id),
			onPageAction: (id, action) => void this.pageAction(id, action),
			onTileTap: (index, slot, part) => void this.tileTap(index, slot, part),
			onRoomTap: index => void this.toggle(this.rooms[index]?.stateId, this.rooms[index]?.name),
			floors: settings.floors ?? [],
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
		];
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
		this.adapter.setTimeout(() => void this.host.publish(topic, ''), ONE_SHOT_CLEAR_MS);
	}

	/** The MQTT connection came up. */
	public async connected(): Promise<void> {
		// the adapter may have stopped before it could take back the command of the last update
		const update = await this.adapter.getStateAsync(`${this.path}.info.flash`);
		if (update?.val) {
			for (const topic of updateTopics(this.entry.topic)) {
				await this.host.publish(topic, '');
			}
			await this.setStatus({ flash: '' });
		}
		// the panel may already be running, do not wait for its hello
		await this.panel.setNight(this.nightNow(), false);
		await this.panel.sendPage();
		this.restartIdleTimer();
		await this.requestStatus();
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
		void this.panel.sendTime();
		this.checkPages();
		// the minutes of the departures run on
		void this.panel.sendOwnPage();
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
			common: { name: 'Status' },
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
					def: state.type === 'boolean' ? false : '',
				},
				native: {},
			});
		}
		for (let index = 1; index <= DEVICE_COUNT; index++) {
			await adapter.setObjectNotExistsAsync(`${this.path}.relay${index}`, {
				type: 'state',
				common: {
					name: `Relais ${index}`,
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
					name: `Taste ${index}`,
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
		if (status.online && this.driverUpdate) {
			// the driver reports no progress: it is through when Tasmota is back
			this.driverUpdate = false;
			status.flash = UPDATE_DONE;
		}
		void this.setStatus(status);
		if (status.online) {
			// the panel came back, maybe with new software
			void this.requestStatus();
		}
		if (status.flash === UPDATE_DONE) {
			this.adapter.setTimeout(() => void this.setStatus({ flash: '' }), DONE_SHOWN_MS);
		}
	}

	/**
	 * An update was started.
	 *
	 * @param what display software or driver
	 */
	public async updateStarted(what: 'tft' | 'driver'): Promise<void> {
		this.driverUpdate = what === 'driver';
		await this.setStatus({ flash: what === 'tft' ? UPDATE_TFT : UPDATE_DRIVER });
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
		this.ip = status.ip ?? this.ip;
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
				await this.adapter.setStateChangedAsync(`${this.path}.relay${event.index}`, event.on, true);
				continue;
			}
			this.adapter.log.debug(`${entry.name}: button ${event.index}: ${event.action}`);
			await this.adapter.setStateAsync(`${this.path}.button${event.index}`, event.action, true);
			const gesture = event.index === 1 ? entry.button1Gesture : entry.button2Gesture;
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
			if (target && (gesture || 'single') === event.action) {
				await this.toggleState(target);
			}
		}
	}

	/**
	 * A script or the user switches a relay: tell the panel (its own message comes back with ack).
	 *
	 * @param index relay number
	 * @param on target state
	 */
	public switchRelay(index: number, on: boolean): void {
		const command = relayCommand(this.entry.topic, index, on);
		void this.host.publish(command.topic, command.payload);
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
					void this.panel.showSaver();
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
					void this.panel.goHome();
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
		if (page.type === 'departures') {
			return [departuresId(page.departures)];
		}
		if (page.type === 'energy') {
			return energyIds(page.energy);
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
		if (page.type === 'departures') {
			return {
				kind: 'departures',
				page: buildDeparturesPage(page.departures, get(departuresId(page.departures)), new Date()),
			};
		}
		if (page.type === 'energy') {
			return { kind: 'boxes', page: buildEnergyPage(page.energy, get) };
		}
		if (page.type === 'wallbox') {
			return { kind: 'boxes', page: buildWallboxPage(page.wallbox, get) };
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
			: { kind: 'tiles', page: buildTilesPage(page.name, '', page.tiles ?? [], get) };
	}

	private menuEntries(): MenuEntry[] {
		return this.pages
			.filter(page => page.menu !== false)
			.map(page => ({ id: page.id, name: page.name, ...this.pageStatus(page) }));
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
			if (!first && attention && page.autoOpen) {
				void this.panel.openPageNow(page.id);
			}
		}
		if (changed) {
			void this.panel.sendRooms();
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
		} else if (action.kind === 'music' && page.type === 'music') {
			writes = musicWrites(page.music, action.player, action.command, stateId => values.get(stateId) ?? null);
		} else if (action.kind === 'screen' && page.type === 'screen') {
			writes = screenWrites(page.screen, action.command, stateId => values.get(stateId) ?? null);
		} else if (action.kind === 'shutters' && page.type === 'shutters') {
			writes = shutterWrites(page.shutters, action.items, action.command);
		} else if (action.kind === 'tile') {
			const tile = normalizeTiles(page.tiles ?? []).find(entry => entry.slot === action.slot);
			if (tile && this.openedByTile(tile, action.part)) {
				return;
			}
			writes = tile ? tileWrites(tile, action.part, stateId => values.get(stateId)) : [];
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
	private pageStatus(page: PageConfig): { icon: number; status: string; attention: boolean } {
		const icon = PAGE_ICONS.indexOf(iconOf(page));
		const values = this.host.values;
		if (page.type === 'trash') {
			return { icon, ...trashStatus(page.trash, values.get(trashJsonId(page.trash)), new Date()) };
		}
		if (page.type === 'energy') {
			return { icon, ...energyStatus(page.energy, stateId => values.get(stateId)) };
		}
		if (page.type === 'wallbox') {
			return { icon, ...wallboxStatus(page.wallbox, stateId => values.get(stateId)) };
		}
		if (page.type === 'music') {
			return { icon, ...musicStatus(page.music, stateId => values.get(stateId) ?? null) };
		}
		if (page.type === 'network') {
			return { icon, ...networkStatus(page.network, stateId => values.get(stateId) ?? null) };
		}
		if (page.type === 'screen') {
			return { icon, ...screenStatus(page.screen, stateId => values.get(stateId) ?? null) };
		}
		if (page.type === 'shutters') {
			return { icon, ...shuttersStatus(page.shutters, stateId => values.get(stateId) ?? null) };
		}
		if (page.type === 'departures') {
			return {
				icon,
				...departuresStatus(page.departures, values.get(departuresId(page.departures)), new Date()),
			};
		}
		const count = (page.tiles ?? []).length;
		return { icon, status: count === 1 ? '1 Kachel' : `${count} Kacheln`, attention: false };
	}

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
		const number = typeof temp === 'string' ? Number(temp) : temp;
		return {
			name: room.name,
			rects: room.rects,
			floor: room.floor ?? '',
			active: light === true,
			temp:
				typeof number === 'number' && Number.isFinite(number) ? `${number.toFixed(1).replace('.', ',')}°` : '',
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
		if (this.openedByTile(tile, part)) {
			return;
		}
		for (const write of tileWrites(tile, part, id => this.host.values.get(id))) {
			this.adapter.log.debug(`Tap on "${room.name}" ${tile.type} -> ${write.id} = ${write.value}`);
			await this.adapter.setForeignStateAsync(write.id, write.value);
		}
	}

	/**
	 * A screen tile with a page opens it instead of switching.
	 *
	 * @param tile the tile
	 * @param part touched part of the tile
	 */
	private openedByTile(tile: RoomTileConfig, part: TilePart): boolean {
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
			...[...this.shutterMoves.values()].map(move => move.timer),
		]) {
			if (timer) {
				this.adapter.clearTimeout(timer);
			}
		}
	}
}
