/*
 * ioBroker.nspanel-ui
 * Floor plan and screensaver of the NSPanel, connected to the panel over MQTT.
 */
import * as utils from '@iobroker/adapter-core';
import { connect, type MqttClient } from 'mqtt';
import { PLAIN_ROOMS, parseRooms, type RoomConfig, type RoomView } from './lib/floorplan';
import {
	buildRoomPage,
	buildTilesPage,
	normalizeTiles,
	opensOf,
	roomPageIds,
	tileIds,
	tilesOf,
	tileWrites,
	type TilePart,
} from './lib/roompage';
import { Panel, type MenuEntry, type PageAction, type PageView } from './lib/panel';
import { DEMO_STATES, demoValues, isDevServer } from './lib/demo';
import { iconOf, PAGE_ICONS, parsePages, type PageConfig } from './lib/pages';
import { buildDeparturesPage, departuresId, departuresStatus } from './lib/departurepage';
import {
	buildEnergyPage,
	buildWallboxPage,
	energyIds,
	energyStatus,
	wallboxIds,
	wallboxStatus,
	wallboxToggle,
} from './lib/powerpage';
import { buildTrashPage, trashDoneWrites, trashIds, trashJsonId, trashStatus } from './lib/trashpage';
import { buttonRelay, DEVICE_COUNT, deviceTopics, parseDeviceMessage, relayCommand } from './lib/device';
import { isNight } from './lib/night';
import { buildWeatherView, resolveWeather, weatherStateIds, type WeatherConfig } from './lib/weather';

const HEARTBEAT_MS = 30_000;
const WEATHER_DEBOUNCE_MS = 2000;

class NspanelUi extends utils.Adapter {
	/** running in the dev-server: demo datapoints and demo pages */
	private dev = false;
	private demoTimer: ioBroker.Interval | undefined;
	private mqtt: MqttClient | undefined;
	private panel: Panel | undefined;
	private heartbeat: ioBroker.Interval | undefined;
	private idleTimer: ioBroker.Timeout | undefined;
	private weatherTimer: ioBroker.Timeout | undefined;
	private weather: WeatherConfig = {
		tempId: '',
		iconId: '',
		textId: '',
		feelsId: '',
		windId: '',
		windUnit: 'ms',
		days: [],
	};
	private rooms: RoomConfig[] = [];
	private pages: PageConfig[] = [];
	private readonly values = new Map<string, ioBroker.StateValue>();

	public constructor(options: Partial<utils.AdapterOptions> = {}) {
		super({
			...options,
			name: 'nspanel-ui',
		});
		this.on('ready', this.onReady.bind(this));
		this.on('stateChange', this.onStateChange.bind(this));
		this.on('unload', this.onUnload.bind(this));
	}

	/**
	 * Is called when databases are connected and adapter received configuration.
	 */
	private async onReady(): Promise<void> {
		await this.setState('info.connection', false, true);
		this.dev = isDevServer(utils.controllerDir);
		if (this.dev) {
			await this.createDemoStates();
		}
		await this.createDeviceStates();

		const parsed = parseRooms(this.config.rooms ?? '');
		if (parsed.error) {
			this.log.warn(`Floor plan settings invalid, using the default plan: ${parsed.error}`);
		}
		// without own settings a real installation starts with the empty plan; the dev-server keeps the demo rooms
		this.rooms = !this.dev && !(this.config.rooms ?? '').trim() ? PLAIN_ROOMS : parsed.rooms;
		const parsedPages = parsePages(this.config.pages ?? '', this.dev);
		if (parsedPages.error) {
			this.log.warn(`Page settings invalid, using the default pages: ${parsedPages.error}`);
		}
		this.pages = parsedPages.pages;
		this.log.info(`${this.dev ? 'Dev-Server: demo data and demo page on' : 'Real installation: no demo data'}`);

		this.weather = resolveWeather(
			this.config.weatherSource ?? 'pirate-weather',
			Number(this.config.weatherInstance ?? 0),
			{
				tempId: this.config.weatherTempId ?? '',
				iconId: this.config.weatherIconId ?? '',
				textId: this.config.weatherTextId ?? '',
				feelsId: this.config.weatherFeelsId ?? '',
				windId: this.config.weatherWindId ?? '',
				windUnit: this.config.weatherWindUnit ?? 'ms',
				days: this.config.weatherDays ?? [],
			},
		);

		const stateIds = new Set([
			...weatherStateIds(this.weather),
			...this.rooms.flatMap(room => [
				...(room.stateId ? [room.stateId] : []),
				...(room.tempId ? [room.tempId] : []),
				...(room.windowIds ?? []),
				...roomPageIds(room),
			]),
			...this.pages.flatMap(page => this.pageIds(page)),
		]);
		for (const stateId of stateIds) {
			const state = await this.getForeignStateAsync(stateId);
			if (!state) {
				this.log.warn(`Datapoint ${stateId} does not exist`);
			}
			this.values.set(stateId, state?.val ?? null);
			await this.subscribeForeignStatesAsync(stateId);
		}

		this.panel = new Panel({
			topic: this.config.panelTopic,
			getWeather: () => buildWeatherView(this.weather, id => this.values.get(id), new Date()),
			dimActive: this.config.dimActive ?? 100,
			dimSaver: this.config.dimSaver ?? 20,
			nightWake: Number(this.config.nightWake ?? 20),
			onActivity: () => this.restartIdleTimer(),
			publish: async (topic, payload) => {
				await this.mqtt?.publishAsync(topic, payload);
			},
			getRooms: () => this.rooms.map(room => this.roomViewOf(room)),
			getRoomPage: index =>
				this.rooms[index] ? buildRoomPage(this.rooms[index], id => this.values.get(id)) : undefined,
			getMenu: () => this.menuEntries(),
			getPage: id => this.pageView(id),
			onPageAction: (id, action) => void this.pageAction(id, action),
			onTileTap: (index, slot, part) => void this.tileTap(index, slot, part),
			onRoomTap: index => void this.toggle(this.rooms[index]?.stateId, this.rooms[index]?.name),
			floors: this.config.floors ?? [],
			planTitle: this.config.planTitle || 'HAUS',
			log: this.log,
		});
		this.startMqtt(this.panel);
	}

	private startMqtt(panel: Panel): void {
		const client = connect(this.config.mqttUrl, {
			username: this.config.mqttUser || undefined,
			password: this.config.mqttPassword || undefined,
			reconnectPeriod: 5000,
			clientId: `iobroker-${this.namespace}`,
		});
		this.mqtt = client;

		client.on('connect', () => {
			this.log.info(`Connected to MQTT broker ${this.config.mqttUrl}, panel "${this.config.panelTopic}"`);
			void this.setState('info.connection', true, true);
			client.subscribe([...panel.subscriptions, ...deviceTopics(this.config.panelTopic)], error => {
				if (error) {
					this.log.error(`Subscribe failed: ${error.message}`);
				}
			});
			// the panel may already be running, do not wait for its hello
			void panel.setNight(this.nightNow(), false).then(() => panel.sendPage());
			this.restartIdleTimer();
		});
		client.on('close', () => void this.setState('info.connection', false, true));
		client.on('error', error => this.log.warn(`MQTT: ${error.message}`));
		client.on('message', (topic, payload) => {
			panel.handleMqtt(topic, payload.toString()).catch((error: Error) => {
				this.log.error(`Panel message failed: ${error.message}`);
			});
			void this.handleDevice(topic, payload.toString());
		});

		this.heartbeat = this.setInterval(() => {
			void panel.setNight(this.nightNow()).then(() => this.restartIdleTimer());
			void panel.sendTime();
			this.checkPages();
			// the minutes of the departures run on
			void panel.sendOwnPage();
		}, HEARTBEAT_MS);
	}

	/** is it night right now (switched on and inside the window)? */
	private nightNow(): boolean {
		return (
			this.config.nightOff === true &&
			isNight(new Date(), this.config.nightFrom ?? '23:00', this.config.nightTo ?? '06:00')
		);
	}

	/**
	 * Relays and buttons of the panel: states the user can switch and use in scripts.
	 * The buttons do not switch the relays on their own (SetOption73); the settings can couple them.
	 */
	private async createDeviceStates(): Promise<void> {
		for (let index = 1; index <= DEVICE_COUNT; index++) {
			await this.setObjectNotExistsAsync(`relay${index}`, {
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
			await this.setObjectNotExistsAsync(`button${index}`, {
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
			await this.subscribeStatesAsync(`relay${index}`);
		}
	}

	/**
	 * Takes relay and button messages of the panel into the states.
	 *
	 * @param topic MQTT topic
	 * @param payload MQTT payload as text
	 */
	private async handleDevice(topic: string, payload: string): Promise<void> {
		for (const event of parseDeviceMessage(topic, payload, this.config.panelTopic)) {
			if (event.kind === 'relay') {
				await this.setStateChangedAsync(`relay${event.index}`, event.on, true);
			} else {
				this.log.debug(`Button ${event.index}: ${event.action}`);
				await this.setStateAsync(`button${event.index}`, event.action, true);
				// coupled to a relay in the settings: switch it
				const relay = buttonRelay(
					event.index === 1 ? this.config.button1Target : this.config.button2Target,
					event.index === 1 ? this.config.button1Gesture : this.config.button2Gesture,
					event.action,
				);
				if (relay !== undefined) {
					const command = relayCommand(this.config.panelTopic, relay, 'toggle');
					await this.mqtt?.publishAsync(command.topic, command.payload);
				}
				// and/or toggle any other datapoint
				const target = event.index === 1 ? this.config.button1State : this.config.button2State;
				const gesture =
					(event.index === 1 ? this.config.button1Gesture : this.config.button2Gesture) || 'single';
				if (target && gesture === event.action) {
					await this.toggleState(target);
				}
			}
		}
	}

	/**
	 * Toggles a boolean datapoint (a number is switched between 0 and 1).
	 *
	 * @param id datapoint id
	 */
	private async toggleState(id: string): Promise<void> {
		try {
			const state = await this.getForeignStateAsync(id);
			const next = typeof state?.val === 'number' ? (state.val ? 0 : 1) : !state?.val;
			await this.setForeignStateAsync(id, next, false);
		} catch (e) {
			this.log.warn(`Button: cannot toggle ${id}: ${(e as Error).message}`);
		}
	}

	/** Restarts the countdown to the screensaver. */
	private restartIdleTimer(): void {
		if (this.idleTimer) {
			this.clearTimeout(this.idleTimer);
			this.idleTimer = undefined;
		}
		// at night a touch wakes the panel for a short time only
		const seconds = Number(this.panel?.isNight ? (this.config.nightWake ?? 20) : (this.config.saverTimeout ?? 0));
		if (seconds > 0) {
			this.idleTimer =
				this.setTimeout(() => {
					this.idleTimer = undefined;
					void this.panel?.showSaver();
				}, seconds * 1000) ?? undefined;
		}
	}

	/** Redraws the weather once, even if many datapoints changed together. */
	private scheduleWeather(): void {
		if (this.weatherTimer) {
			this.clearTimeout(this.weatherTimer);
		}
		this.weatherTimer =
			this.setTimeout(() => {
				this.weatherTimer = undefined;
				void this.panel?.sendWeather();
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
		return page.type === 'trash' ? trashIds(page.trash) : tileIds(page.tiles ?? []);
	}

	private pageView(id: string): PageView | undefined {
		const page = this.pages.find(entry => entry.id === id);
		if (!page) {
			return undefined;
		}
		const get = (stateId: string): ioBroker.StateValue | undefined => this.values.get(stateId);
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
		return page.type === 'trash'
			? { kind: 'trash', page: buildTrashPage(page.trash, get(trashJsonId(page.trash)), new Date()) }
			: { kind: 'tiles', page: buildTilesPage(page.name, '', page.tiles ?? [], get) };
	}

	private menuEntries(): MenuEntry[] {
		return this.pages
			.filter(page => page.menu !== false)
			.map(page => ({ id: page.id, name: page.name, ...this.pageStatus(page) }));
	}

	/** what each page wants to say right now; a change of the text opens pages that asked for it */
	private readonly pageSignals = new Map<string, string>();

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
				void this.panel?.openPageNow(page.id);
			}
		}
		if (changed) {
			void this.panel?.sendRooms();
			void this.panel?.sendOwnPage();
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
		let writes: { id: string; value: ioBroker.StateValue }[] = [];
		if (action.kind === 'done' && view.kind === 'trash') {
			writes = trashDoneWrites(page.trash, view.page);
		} else if (action.kind === 'button' && page.type === 'wallbox') {
			writes = wallboxToggle(page.wallbox, stateId => this.values.get(stateId));
		} else if (action.kind === 'tile') {
			const tile = normalizeTiles(page.tiles ?? []).find(entry => entry.slot === action.slot);
			writes = tile ? tileWrites(tile, action.part, stateId => this.values.get(stateId)) : [];
		}
		for (const write of writes) {
			this.log.debug(`Tap on page "${page.name}" -> ${write.id} = ${write.value}`);
			await this.setForeignStateAsync(write.id, write.value);
		}
	}

	/**
	 * Symbol and status of a page, for the menu and for floor plan tiles that open it.
	 *
	 * @param page page settings
	 */
	private pageStatus(page: PageConfig): { icon: number; status: string; attention: boolean } {
		const icon = PAGE_ICONS.indexOf(iconOf(page));
		if (page.type === 'trash') {
			return { icon, ...trashStatus(page.trash, this.values.get(trashJsonId(page.trash)), new Date()) };
		}
		if (page.type === 'energy') {
			return { icon, ...energyStatus(page.energy, stateId => this.values.get(stateId)) };
		}
		if (page.type === 'wallbox') {
			return { icon, ...wallboxStatus(page.wallbox, stateId => this.values.get(stateId)) };
		}
		if (page.type === 'departures') {
			return {
				icon,
				...departuresStatus(page.departures, this.values.get(departuresId(page.departures)), new Date()),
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
		const light = room.stateId ? this.values.get(room.stateId) : undefined;
		const temp = room.tempId ? this.values.get(room.tempId) : undefined;
		const number = typeof temp === 'string' ? Number(temp) : temp;
		return {
			name: room.name,
			rects: room.rects,
			floor: room.floor ?? '',
			active: light === true,
			temp:
				typeof number === 'number' && Number.isFinite(number) ? `${number.toFixed(1).replace('.', ',')}°` : '',
			window: (room.windowIds ?? []).some(id => this.values.get(id) === true),
			opens: opensOf(room),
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
		for (const write of tileWrites(tile, part, id => this.values.get(id))) {
			this.log.debug(`Tap on "${room.name}" ${tile.type} -> ${write.id} = ${write.value}`);
			await this.setForeignStateAsync(write.id, write.value);
		}
	}

	private async toggle(stateId: string | undefined, label: string | undefined): Promise<void> {
		if (!stateId) {
			return;
		}
		const value = this.values.get(stateId);
		if (typeof value !== 'boolean') {
			this.log.warn(`"${label}": only boolean datapoints can be toggled in this version`);
			return;
		}
		this.log.debug(`Tap on "${label}" -> ${stateId} = ${!value}`);
		await this.setForeignStateAsync(stateId, !value);
	}

	private async createDemoStates(): Promise<void> {
		for (const demo of DEMO_STATES) {
			const id = `demo.${demo.name}`;
			await this.setObjectNotExistsAsync(id, {
				type: 'state',
				common: { name: demo.name, type: demo.type, role: demo.role, read: true, write: true, def: demo.def },
				native: {},
			});
			if (!(await this.getStateAsync(id))) {
				await this.setStateAsync(id, demo.def, true);
			}
		}
		const animate = async (): Promise<void> => {
			const charging = (await this.getStateAsync('demo.wallbox_laden'))?.val !== false;
			for (const [name, value] of Object.entries(demoValues(new Date(), charging))) {
				await this.setStateChangedAsync(`demo.${name}`, value, true);
			}
		};
		await animate();
		this.demoTimer = this.setInterval(() => void animate(), 10000);
	}

	/**
	 * Is called when adapter shuts down - callback has to be called under any circumstances!
	 *
	 * @param callback - Callback function
	 */
	private onUnload(callback: () => void): void {
		try {
			if (this.heartbeat) {
				this.clearInterval(this.heartbeat);
			}
			if (this.demoTimer) {
				this.clearInterval(this.demoTimer);
			}
			if (this.idleTimer) {
				this.clearTimeout(this.idleTimer);
			}
			if (this.weatherTimer) {
				this.clearTimeout(this.weatherTimer);
			}
			this.mqtt?.end(true);
			callback();
		} catch (error) {
			this.log.error(`Error during unloading: ${(error as Error).message}`);
			callback();
		}
	}

	/**
	 * Is called if a subscribed state changes
	 *
	 * @param id - State ID
	 * @param state - State object
	 */
	private onStateChange(id: string, state: ioBroker.State | null | undefined): void {
		const relay = new RegExp(`^${this.namespace.replace('.', '\\.')}\\.relay([1-9])$`).exec(id);
		if (relay) {
			// a script or the user switches the relay: tell the panel (its own message comes back with ack)
			if (state && !state.ack) {
				const command = relayCommand(this.config.panelTopic, Number(relay[1]), state.val === true);
				void this.mqtt?.publishAsync(command.topic, command.payload);
			}
			return;
		}
		if (!this.values.has(id)) {
			return;
		}
		this.values.set(id, state ? state.val : null);
		if (weatherStateIds(this.weather).includes(id)) {
			this.scheduleWeather();
		}
		if (this.rooms.some(room => room.stateId === id || room.tempId === id || room.windowIds?.includes(id))) {
			void this.panel?.sendRooms();
		}
		this.checkPages();
		if (this.pages.some(page => this.pageIds(page).includes(id))) {
			void this.panel?.sendRooms();
		}
		const ownPage = this.panel?.shownPage ?? '';
		if (ownPage !== '' && this.pages.some(page => this.pageIds(page).includes(id))) {
			void this.panel?.sendOwnPage();
		}
		const shown = this.rooms[this.panel?.shownRoom ?? -1];
		if (shown && roomPageIds(shown).includes(id)) {
			void this.panel?.sendRoomPage();
		}
	}
}
if (require.main !== module) {
	// Export the constructor in compact mode
	module.exports = (options: Partial<utils.AdapterOptions> | undefined) => new NspanelUi(options);
} else {
	// otherwise start the instance directly
	(() => new NspanelUi())();
}
