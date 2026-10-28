/*
 * ioBroker.nspanel-ui
 * Floor plan and screensaver of the NSPanel, connected to the panel over MQTT.
 */
import * as utils from '@iobroker/adapter-core';
import { connect, type MqttClient } from 'mqtt';
import { parseRooms, type RoomConfig, type RoomView } from './lib/floorplan';
import { Panel } from './lib/panel';
import { buildWeatherView, resolveWeather, weatherStateIds, type WeatherConfig } from './lib/weather';

const HEARTBEAT_MS = 30_000;
const WEATHER_DEBOUNCE_MS = 2000;
const DEMO_STATES = ['licht', 'steckdose'];

class NspanelUi extends utils.Adapter {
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
		await this.createDemoStates();

		const parsed = parseRooms(this.config.rooms ?? '');
		if (parsed.error) {
			this.log.warn(`Floor plan settings invalid, using the default plan: ${parsed.error}`);
		}
		this.rooms = parsed.rooms;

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
			]),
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
			onActivity: () => this.restartIdleTimer(),
			publish: async (topic, payload) => {
				await this.mqtt?.publishAsync(topic, payload);
			},
			getRooms: () => this.rooms.map(room => this.roomViewOf(room)),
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
			client.subscribe(panel.subscriptions, error => {
				if (error) {
					this.log.error(`Subscribe failed: ${error.message}`);
				}
			});
			// the panel may already be running, do not wait for its hello
			void panel.sendPage();
			this.restartIdleTimer();
		});
		client.on('close', () => void this.setState('info.connection', false, true));
		client.on('error', error => this.log.warn(`MQTT: ${error.message}`));
		client.on('message', (topic, payload) => {
			panel.handleMqtt(topic, payload.toString()).catch((error: Error) => {
				this.log.error(`Panel message failed: ${error.message}`);
			});
		});

		this.heartbeat = this.setInterval(() => void panel.sendTime(), HEARTBEAT_MS);
	}

	/** Restarts the countdown to the screensaver. */
	private restartIdleTimer(): void {
		if (this.idleTimer) {
			this.clearTimeout(this.idleTimer);
			this.idleTimer = undefined;
		}
		const seconds = Number(this.config.saverTimeout ?? 0);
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

	private roomViewOf(room: RoomConfig): RoomView {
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
		};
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
		for (const name of DEMO_STATES) {
			await this.setObjectNotExistsAsync(`demo.${name}`, {
				type: 'state',
				common: { name, type: 'boolean', role: 'switch', read: true, write: true, def: false },
				native: {},
			});
		}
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
	}
}
if (require.main !== module) {
	// Export the constructor in compact mode
	module.exports = (options: Partial<utils.AdapterOptions> | undefined) => new NspanelUi(options);
} else {
	// otherwise start the instance directly
	(() => new NspanelUi())();
}
