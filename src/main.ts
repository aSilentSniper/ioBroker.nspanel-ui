/*
 * ioBroker.nspanel-ui
 * Floor plan and screensaver of the NSPanel, connected to the panels over MQTT.
 */
import { join } from 'node:path';
import * as utils from '@iobroker/adapter-core';
import { connect, type MqttClient } from 'mqtt';
import {
	brokerFromInstance,
	brokerSource,
	instanceProblem,
	needsPassword,
	type BrokerTarget,
	type MqttInstance,
} from './lib/broker';
import {
	demoDepartures,
	DEMO_CAR_FOLDER,
	DEMO_CAR_PATHS,
	DEMO_ROBOT_FOLDER,
	DEMO_ROBOT_PATHS,
	demoCarStep,
	demoRobotStep,
	DEMO_SHUTTERS,
	demoShutterStep,
	DEMO_STATES,
	demoValues,
	isDevServer,
} from './lib/demo';
import {
	DEVICE_COUNT,
	latestTasmota,
	tasmotaUpgradeCommand,
	updateName,
	updatesToReport,
	type UpdateKind,
} from './lib/device';
import { PanelRuntime } from './lib/panel-runtime';
import { panelPath, panelProblems, panelsOf, settingsFor } from './lib/panelconfig';
import { language, setLanguage, t } from './lib/i18n';
import { HMI_VERSION } from './lib/protocol';
import { addressFor, DRIVER_FILE, driverCommand, TFT_FILE, tftCommand, UpdateServer } from './lib/updates';
import { adapterTimers } from './lib/timers';

const HEARTBEAT_MS = 30_000;
/** updates that were reported as a notification of ioBroker, so that each one is reported once */
const REPORTED_UPDATES = 'info.reportedUpdates';
const NOTIFICATION = { scope: 'nspanel-ui', category: 'updateAvailable' } as const;
/** the newest Tasmota release is looked up once a day */
const TASMOTA_CHECK_MS = 24 * 60 * 60 * 1000;
const TASMOTA_RELEASES = 'https://api.github.com/repos/arendst/Tasmota/releases/latest';
const DEFAULT_UPDATE_PORT = 8099;

/**
 * What of an MQTT adapter instance the connection depends on.
 *
 * @param object the instance object, null when it was deleted
 */
function brokerFingerprint(object: ioBroker.Object | null | undefined): string {
	return object ? JSON.stringify([object.native, object.common.host, object.common.enabled]) : '';
}

/**
 * Where ioBroker is, from its system settings.
 *
 * @param common common part of system.config
 */
function positionOf(common: unknown): { latitude: number; longitude: number } | undefined {
	const place = common as { latitude?: unknown; longitude?: unknown } | undefined;
	const [latitude, longitude] = [Number(place?.latitude), Number(place?.longitude)];
	return place?.latitude && place.longitude && Number.isFinite(latitude) && Number.isFinite(longitude)
		? { latitude, longitude }
		: undefined;
}

class NspanelUi extends utils.Adapter {
	/** running in the dev-server: demo datapoints and demo pages */
	private dev = false;
	private demoTimer: ioBroker.Interval | undefined;
	private demoShutters: ioBroker.Interval | undefined;
	private mqtt: MqttClient | undefined;
	private runtimes: PanelRuntime[] = [];
	private heartbeat: ioBroker.Interval | undefined;
	private tasmotaCheck: ioBroker.Interval | undefined;
	/** newest Tasmota release, empty until it was read */
	private tasmotaLatest = '';
	private updates: UpdateServer | undefined;
	/** language of ioBroker, for its notifications; the panel can have another one */
	private systemLanguage: string | undefined;
	private readonly values = new Map<string, ioBroker.StateValue>();
	/** object of the chosen MQTT adapter instance, and what of it this connection was built from */
	private brokerObject = '';
	private brokerBuiltFrom = '';

	public constructor(options: Partial<utils.AdapterOptions> = {}) {
		super({
			...options,
			name: 'nspanel-ui',
		});
		this.on('ready', this.onReady.bind(this));
		this.on('stateChange', this.onStateChange.bind(this));
		this.on('message', this.onMessage.bind(this));
		this.on('unload', this.onUnload.bind(this));
		// the settings of the chosen MQTT adapter changed: connect anew
		this.on('objectChange', (id, object) => {
			if (id === this.brokerObject && brokerFingerprint(object) !== this.brokerBuiltFrom) {
				this.log.info(`${id} changed, restarting`);
				this.restart();
			}
		});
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
		this.log.info(`${this.dev ? 'Dev-Server: demo data and demo page on' : 'Real installation: no demo data'}`);
		// texts on the panel: the chosen language, else the one of ioBroker
		const system = await this.getForeignObjectAsync('system.config');
		this.systemLanguage = (system?.common as { language?: string } | undefined)?.language;
		setLanguage(this.config.panelLanguage || this.systemLanguage);

		const root = join(__dirname, '..');
		this.updates = new UpdateServer(
			{ [TFT_FILE]: join(root, 'hmi'), [DRIVER_FILE]: join(root, 'berry') },
			Number(this.config.updatePort) || DEFAULT_UPDATE_PORT,
			adapterTimers(this),
		);

		const panels = panelsOf(this.config);
		const problems = panelProblems(panels);
		for (const panel of panels) {
			if (problems[panel.id]) {
				this.log.warn(`Panel "${panel.name}" is skipped: ${problems[panel.id]}`);
			}
		}
		this.runtimes = panels
			.filter(panel => !problems[panel.id])
			.map(
				panel =>
					new PanelRuntime(
						{
							adapter: this,
							dev: this.dev,
							values: this.values,
							position: positionOf(system?.common),
							publish: (topic, payload) => this.publish(topic, payload),
							shippedTft: () => (this.updates?.fileOf(TFT_FILE) ? HMI_VERSION : ''),
							update: async (id, what) => {
								try {
									await this.startUpdate(id, what);
								} catch (error) {
									this.log.warn(`Update failed: ${(error as Error).message}`);
								}
							},
						},
						panel,
						settingsFor(this.config, panel),
					),
			);
		await this.cleanObjects(panels.map(panel => panel.id));
		for (const runtime of this.runtimes) {
			await runtime.createStates();
		}

		for (const stateId of new Set(this.runtimes.flatMap(runtime => runtime.stateIds))) {
			const state = await this.getForeignStateAsync(stateId);
			if (!state && !this.runtimes.some(runtime => runtime.isOptional(stateId))) {
				this.log.warn(`Datapoint ${stateId} does not exist`);
			}
			this.values.set(stateId, state?.val ?? null);
			await this.subscribeForeignStatesAsync(stateId);
		}
		const target = await this.brokerTarget();
		if (target) {
			this.startMqtt(target);
		}
	}

	/** The broker from the settings: an URL, or the settings of an instance of the MQTT adapter. */
	private async brokerTarget(): Promise<BrokerTarget | undefined> {
		if (brokerSource(this.config.mqttSource) === 'external') {
			return {
				url: this.config.mqttUrl,
				user: this.config.mqttUser,
				password: this.config.mqttPassword,
				selfSigned: false,
			};
		}
		const id = this.config.mqttInstance || 'mqtt.0';
		this.brokerObject = `system.adapter.${id}`;
		await this.subscribeForeignObjectsAsync(this.brokerObject);
		const object = await this.getForeignObjectAsync(this.brokerObject);
		this.brokerBuiltFrom = brokerFingerprint(object);
		const native = (object?.native ?? {}) as Record<string, unknown>;
		const instance: MqttInstance | undefined = object
			? {
					id,
					type: native.type as string,
					bind: native.bind as string,
					port: native.port as number,
					ssl: native.ssl === true,
					url: native.url as string,
					user: native.user as string,
					// ioBroker keeps the password of another instance from us (protectedNative): our own copy
					pass: this.config.mqttPassword,
					host: object.common.host,
					enabled: object.common.enabled,
				}
			: undefined;
		const problem = instanceProblem(instance);
		if (problem || !instance) {
			this.log.error(`MQTT adapter ${id}: ${problem}`);
			return undefined;
		}
		if (needsPassword(instance) && !instance.pass) {
			this.log.warn(
				`MQTT adapter ${id} asks for a login (user "${instance.user}"): enter its password under Connection, ioBroker does not hand it to other adapters`,
			);
		}
		const host = await this.getForeignObjectAsync(`system.host.${instance.host}`);
		const addresses = ((host?.common as { address?: string[] } | undefined)?.address ?? []).map(String);
		return brokerFromInstance(instance, instance.host === this.host, addresses);
	}

	/**
	 * Removes the states of removed panels and those from before the panel list.
	 *
	 * @param ids ids of the panels that exist
	 */
	private async cleanObjects(ids: string[]): Promise<void> {
		const objects = await this.getAdapterObjectsAsync();
		for (const id of Object.keys(objects)) {
			const match = new RegExp(`^${this.namespace.replace('.', '\\.')}\\.panels\\.([^.]+)$`).exec(id);
			if (match && !ids.includes(match[1])) {
				await this.delObjectAsync(panelPath(match[1]), { recursive: true });
			}
			// values the panel used to change itself
			const settings = new RegExp(`^${this.namespace.replace('.', '\\.')}\\.(panels\\.[^.]+\\.settings)$`).exec(
				id,
			);
			if (settings) {
				await this.delObjectAsync(settings[1], { recursive: true });
			}
		}
		for (let index = 1; index <= DEVICE_COUNT; index++) {
			for (const name of [`relay${index}`, `button${index}`]) {
				if (objects[`${this.namespace}.${name}`]) {
					await this.delObjectAsync(name);
				}
			}
		}
	}

	/**
	 * Publishes a message; timers call this too, so a lost connection must not end the adapter.
	 *
	 * @param topic MQTT topic
	 * @param payload MQTT payload
	 */
	private async publish(topic: string, payload: string): Promise<void> {
		try {
			await this.mqtt?.publishAsync(topic, payload);
		} catch (error) {
			this.log.warn(`MQTT: ${topic} not sent: ${(error as Error).message}`);
		}
	}

	/**
	 * Connects to the broker and keeps the connection.
	 *
	 * @param target address and login of the broker
	 */
	private startMqtt(target: BrokerTarget): void {
		const client = connect(target.url, {
			username: target.user || undefined,
			password: target.password || undefined,
			// the MQTT adapter as broker with SSL mostly has a self-signed certificate
			rejectUnauthorized: !target.selfSigned,
			reconnectPeriod: 5000,
			clientId: `iobroker-${this.namespace}`,
		});
		this.mqtt = client;

		client.on('connect', () => {
			this.log.info(`Connected to MQTT broker ${target.url}, ${this.runtimes.length} panel(s)`);
			void this.setState('info.connection', true, true);
			client.subscribe(
				this.runtimes.flatMap(runtime => runtime.subscriptions),
				error => {
					if (error) {
						this.log.error(`Subscribe failed: ${error.message}`);
					}
				},
			);
			for (const runtime of this.runtimes) {
				void runtime.connected();
			}
		});
		client.on('close', () => void this.setState('info.connection', false, true));
		client.on('error', error => this.log.warn(`MQTT: ${error.message}`));
		client.on('message', (topic, payload) => {
			for (const runtime of this.runtimes) {
				runtime.handleMessage(topic, payload.toString());
			}
		});

		this.heartbeat = this.setInterval(() => {
			for (const runtime of this.runtimes) {
				runtime.tick();
			}
			void this.reportUpdates();
		}, HEARTBEAT_MS);

		void this.checkTasmota();
		this.tasmotaCheck = this.setInterval(() => void this.checkTasmota(), TASMOTA_CHECK_MS);
	}

	/** Versions the adapter brings and the newest Tasmota, empty when unknown. */
	private newestVersions(): { tft: string; driver: string; tasmota: string } {
		return {
			tft: this.updates?.fileOf(TFT_FILE) ? HMI_VERSION : '',
			driver: this.updates?.shippedDriver ?? '',
			tasmota: this.tasmotaLatest,
		};
	}

	/** Reports new updates of the panels as a notification of ioBroker, and takes it back once they are installed. */
	private async reportUpdates(): Promise<void> {
		try {
			const stored = (await this.getStateAsync(REPORTED_UPDATES))?.val;
			const before = JSON.parse(String(stored || '{}')) as Record<string, string>;
			const panels = this.runtimes.map(runtime => runtime.versions);
			const next = updatesToReport(before, panels, this.newestVersions());
			const value = JSON.stringify(next);
			if (value === JSON.stringify(before)) {
				return;
			}
			if (this.host && Object.keys(before).length) {
				const instance = `system.adapter.${this.namespace}`;
				// without a filter all notifications of ioBroker would go: both spellings, whatever the controller reads
				await this.sendToHostAsync(this.host, 'clearNotifications', {
					scope: NOTIFICATION.scope,
					category: NOTIFICATION.category,
					instance,
					scopeFilter: NOTIFICATION.scope,
					categoryFilter: NOTIFICATION.category,
					instanceFilter: instance,
				});
			}
			const panelLanguage = language();
			setLanguage(this.systemLanguage);
			const messages = panels.flatMap(({ id, name }) =>
				(['tft', 'driver', 'tasmota'] as const)
					.filter(what => next[`${id}:${what}`])
					.map(what => t('„%s“: %s %s ist verfügbar', name, updateName(what), next[`${id}:${what}`])),
			);
			setLanguage(panelLanguage);
			for (const message of messages) {
				await this.registerNotification(NOTIFICATION.scope, NOTIFICATION.category, message);
			}
			await this.setStateAsync(REPORTED_UPDATES, value, true);
		} catch (error) {
			this.log.warn(`Updates not reported: ${(error as Error).message}`);
		}
	}

	/** Looks up the newest Tasmota release; without internet there is simply no offer. */
	private async checkTasmota(): Promise<void> {
		try {
			const answer = await fetch(TASMOTA_RELEASES, {
				headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ioBroker.nspanel-ui' },
				signal: AbortSignal.timeout(10_000),
			});
			const latest = answer.ok ? latestTasmota(await answer.json()) : undefined;
			if (latest) {
				this.tasmotaLatest = latest;
				this.log.debug(`Newest Tasmota release: ${latest}`);
			}
		} catch (error) {
			this.log.debug(`Tasmota release not read: ${(error as Error).message}`);
		}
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
			await this.setStateChangedAsync('demo.abfahrten', demoDepartures(new Date()), true);
		};
		await animate();
		this.demoTimer = this.setInterval(() => void animate(), 10000);
		this.demoShutters = this.setInterval(() => {
			void this.moveDemoShutters();
			void this.playDemoMusic();
			void this.moveDemo(DEMO_ROBOT_FOLDER, DEMO_ROBOT_PATHS, demoRobotStep);
			void this.moveDemo(DEMO_CAR_FOLDER, DEMO_CAR_PATHS, demoCarStep);
		}, 1000);
	}

	/** The demo song runs on while it plays; next and back start it again. */
	private async playDemoMusic(): Promise<void> {
		const value = async (name: string): Promise<ioBroker.StateValue | undefined> =>
			(await this.getStateAsync(`demo.${name}`))?.val;
		const length = Number(await value('musik_dauer'));
		const position = Number(await value('musik_position'));
		const skip = (await value('musik_weiter')) === true || (await value('musik_zurueck')) === true;
		const next = (await value('musik')) === true ? position + 1 : position;
		await this.setStateChangedAsync('demo.musik_position', skip || next >= length ? 0 : next, true);
		if (skip) {
			await this.setStateAsync('demo.musik_weiter', false, true);
			await this.setStateAsync('demo.musik_zurueck', false, true);
		}
	}

	/**
	 * The demo robot and the demo car take their commands and move on by one second.
	 *
	 * @param folder folder below "demo"
	 * @param paths datapoints in the folder
	 * @param step what changes within a second
	 */
	private async moveDemo(
		folder: string,
		paths: string[],
		step: (now: Record<string, unknown>, seconds: number) => Record<string, ioBroker.StateValue>,
	): Promise<void> {
		const now: Record<string, unknown> = {};
		for (const path of paths) {
			now[path] = (await this.getStateAsync(`demo.${folder}.${path}`))?.val;
		}
		for (const [path, value] of Object.entries(step(now, Math.floor(Date.now() / 1000)))) {
			if (now[path] !== value) {
				await this.setStateAsync(`demo.${folder}.${path}`, value, true);
			}
		}
	}

	/** The demo shutters drive to their target and stop when asked to. */
	private async moveDemoShutters(): Promise<void> {
		for (const [, , name] of DEMO_SHUTTERS) {
			const level = Number((await this.getStateAsync(`demo.${name}`))?.val ?? 0);
			let target = Number((await this.getStateAsync(`demo.${name}_soll`))?.val ?? level);
			if ((await this.getStateAsync(`demo.${name}_stopp`))?.val === true) {
				target = level;
				await this.setStateAsync(`demo.${name}_soll`, target, true);
				await this.setStateAsync(`demo.${name}_stopp`, false, true);
			}
			await this.setStateChangedAsync(`demo.${name}`, demoShutterStep(level, target), true);
		}
	}

	/**
	 * Requests from the admin: what can be updated, and starting an update.
	 *
	 * @param message the request
	 */
	private async onMessage(message: ioBroker.Message): Promise<void> {
		const reply = (answer: Record<string, unknown>): void => {
			if (message.callback) {
				this.sendTo(message.from, message.command, answer, message.callback);
			}
		};
		if (message.command === 'versions') {
			reply(this.newestVersions());
		} else if (message.command === 'touchTest') {
			const { panel } = message.message as { panel: string };
			const runtime = this.runtimes.find(entry => entry.entry.id === panel);
			const error = runtime ? await runtime.startTouchTest() : t('Panel läuft nicht');
			reply(error ? { error } : { ok: true });
		} else if (message.command === 'fireworks') {
			const { panel } = message.message as { panel: string };
			const runtime = this.runtimes.find(entry => entry.entry.id === panel);
			const error = runtime ? await runtime.previewFireworks() : t('Panel läuft nicht');
			reply(error ? { error } : { ok: true });
		} else if (message.command === 'update') {
			const { panel, what } = message.message as { panel: string; what: UpdateKind };
			try {
				await this.startUpdate(panel, what);
				reply({ ok: true });
			} catch (error) {
				this.log.warn(`Update failed: ${(error as Error).message}`);
				reply({ error: (error as Error).message });
			}
		}
	}

	/**
	 * Tells a panel to fetch new software from this adapter.
	 *
	 * @param id panel id
	 * @param what display software or driver
	 */
	private async startUpdate(id: string, what: UpdateKind): Promise<void> {
		const runtime = this.runtimes.find(entry => entry.entry.id === id);
		if (!runtime || !this.updates) {
			throw new Error('Panel läuft nicht');
		}
		if (what === 'tasmota') {
			// Tasmota fetches the release itself from its OtaUrl and restarts
			const command = tasmotaUpgradeCommand(runtime.entry.topic);
			await runtime.updateStarted(what);
			this.log.info(`Tasmota update of "${runtime.entry.name}"`);
			await runtime.sendOnce(command.topic, command.payload);
			return;
		}
		if (!this.updates.fileOf(what === 'tft' ? TFT_FILE : DRIVER_FILE)) {
			throw new Error('Datei fehlt im Adapter');
		}
		const host = this.config.updateHost || (await addressFor(runtime.ip));
		if (!host) {
			throw new Error('Eigene Adresse nicht gefunden, bitte in den Einstellungen eintragen');
		}
		await this.updates.start();
		const base = `http://${host}:${this.updates.port}`;
		const command =
			what === 'tft' ? tftCommand(runtime.entry.topic, base) : driverCommand(runtime.entry.topic, base);
		await runtime.updateStarted(what);
		this.log.info(`Update of "${runtime.entry.name}": ${command.payload}`);
		await runtime.sendOnce(command.topic, command.payload);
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
			if (this.tasmotaCheck) {
				this.clearInterval(this.tasmotaCheck);
			}
			if (this.demoTimer) {
				this.clearInterval(this.demoTimer);
			}
			if (this.demoShutters) {
				this.clearInterval(this.demoShutters);
			}
			for (const runtime of this.runtimes) {
				runtime.stop();
			}
			this.updates?.stop();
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
		const prefix = this.namespace.replace('.', '\\.');
		const relay = new RegExp(`^${prefix}\\.panels\\.([^.]+)\\.relay([1-9])$`).exec(id);
		if (relay) {
			if (state && !state.ack) {
				this.runtimes
					.find(runtime => runtime.entry.id === relay[1])
					?.switchRelay(Number(relay[2]), state.val === true);
			}
			return;
		}
		const command = new RegExp(`^${prefix}\\.panels\\.([^.]+)\\.(notify|buzzer)$`).exec(id);
		if (command) {
			if (state && !state.ack && state.val !== null) {
				this.runtimes.find(runtime => runtime.entry.id === command[1])?.command(command[2], state.val);
			}
			return;
		}
		if (!this.values.has(id)) {
			return;
		}
		this.values.set(id, state ? state.val : null);
		for (const runtime of this.runtimes) {
			runtime.stateChanged(id);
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
