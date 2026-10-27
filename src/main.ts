/*
 * ioBroker.nspanel-ui
 * Durchstich: one page with up to six toggle tiles, connected to the panel over MQTT.
 */
import * as utils from '@iobroker/adapter-core';
import { connect, type MqttClient } from 'mqtt';
import { MAX_TILES, Panel } from './lib/panel';
import type { TileView } from './lib/protocol';

const HEARTBEAT_MS = 30_000;
const DEMO_STATES = ['licht', 'steckdose'];

class NspanelUi extends utils.Adapter {
	private mqtt: MqttClient | undefined;
	private panel: Panel | undefined;
	private heartbeat: ioBroker.Interval | undefined;
	private tiles: ioBroker.TileConfig[] = [];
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

		this.tiles = (this.config.tiles ?? []).filter(t => t.label && t.stateId).slice(0, MAX_TILES);
		if (this.config.tiles?.length > MAX_TILES) {
			this.log.warn(`Only the first ${MAX_TILES} tiles are shown`);
		}

		for (const tile of this.tiles) {
			const state = await this.getForeignStateAsync(tile.stateId);
			if (!state) {
				this.log.warn(`Datapoint ${tile.stateId} does not exist`);
			}
			this.values.set(tile.stateId, state?.val ?? null);
			await this.subscribeForeignStatesAsync(tile.stateId);
		}

		this.panel = new Panel({
			topic: this.config.panelTopic,
			title: 'NSPANEL UI',
			publish: async (topic, payload) => {
				await this.mqtt?.publishAsync(topic, payload);
			},
			getTiles: () => this.tiles.map(tile => this.viewOf(tile)),
			onTap: slot => void this.onTap(slot),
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

	private viewOf(tile: ioBroker.TileConfig): TileView {
		const value = this.values.get(tile.stateId);
		if (typeof value === 'boolean') {
			return { label: tile.label, value: value ? 'AN' : 'AUS', active: value };
		}
		return { label: tile.label, value: value === null || value === undefined ? '-' : String(value), active: false };
	}

	private async onTap(slot: number): Promise<void> {
		const tile = this.tiles[slot];
		if (!tile) {
			return;
		}
		const value = this.values.get(tile.stateId);
		if (typeof value !== 'boolean') {
			this.log.warn(`Tile "${tile.label}": only boolean datapoints can be toggled in this version`);
			return;
		}
		this.log.debug(`Tap on "${tile.label}" -> ${tile.stateId} = ${!value}`);
		await this.setForeignStateAsync(tile.stateId, !value);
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
		const slot = this.tiles.findIndex(tile => tile.stateId === id);
		if (slot < 0) {
			return;
		}
		this.values.set(id, state ? state.val : null);
		void this.panel?.sendTile(slot);
	}
}
if (require.main !== module) {
	// Export the constructor in compact mode
	module.exports = (options: Partial<utils.AdapterOptions> | undefined) => new NspanelUi(options);
} else {
	// otherwise start the instance directly
	(() => new NspanelUi())();
}
