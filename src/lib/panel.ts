/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import {
	pageMessage,
	parseEvent,
	parseResult,
	sendPayload,
	themeMessage,
	tileMessage,
	timeMessage,
	type TileView,
} from './protocol';

export const PAGE_ID = 'p1';
export const MAX_TILES = 6;

export interface PanelOptions {
	/** Tasmota topic of the panel, e.g. "nspanel_dev" */
	topic: string;
	/** publishes an MQTT message */
	publish: (topic: string, payload: string) => Promise<void>;
	/** current tiles of the page, index = slot */
	getTiles: () => TileView[];
	/** a tile was tapped */
	onTap: (slot: number) => void;
	/** title bar texts */
	title: string;
	log?: {
		debug(msg: string): void;
		warn(msg: string): void;
	};
}

/**
 * Talks to one panel: answers its messages and keeps the display up to date.
 * Knows nothing about MQTT clients or ioBroker, so it is easy to test.
 */
export class Panel {
	private readonly options: PanelOptions;

	/** @param options connections to the outside world */
	public constructor(options: PanelOptions) {
		this.options = options;
	}

	/** topics the owner has to subscribe to */
	public get subscriptions(): string[] {
		return [`tele/${this.options.topic}/RESULT`, `tele/${this.options.topic}/LWT`];
	}

	/**
	 * Feed every incoming MQTT message here.
	 *
	 * @param topic MQTT topic
	 * @param payload MQTT payload as text
	 */
	public async handleMqtt(topic: string, payload: string): Promise<void> {
		if (topic === `tele/${this.options.topic}/LWT`) {
			if (payload === 'Online') {
				await this.sendPage();
			}
			return;
		}
		if (topic !== `tele/${this.options.topic}/RESULT`) {
			return;
		}
		const text = parseResult(payload);
		if (text === undefined) {
			return;
		}
		const event = parseEvent(text);
		switch (event.type) {
			case 'hello':
				this.options.log?.debug(`hello from panel (tft ${event.tftVersion}, proto ${event.protoVersion})`);
				await this.sendPage();
				break;
			case 'btn':
				if (event.action === 'tap') {
					this.options.onTap(event.slot);
				}
				break;
			default:
				this.options.log?.debug(`ignored panel message: ${text}`);
		}
	}

	/** Sends theme, time, page header and all tiles. */
	public async sendPage(): Promise<void> {
		const tiles = this.options.getTiles().slice(0, MAX_TILES);
		await this.send([
			themeMessage(),
			timeMessage(new Date()),
			pageMessage('grid6', this.options.title, '', PAGE_ID),
			...tiles.map((tile, slot) => tileMessage(slot, tile)),
		]);
	}

	/**
	 * Sends one changed tile.
	 *
	 * @param slot slot number, starting at 0
	 */
	public async sendTile(slot: number): Promise<void> {
		const tile = this.options.getTiles()[slot];
		if (tile && slot < MAX_TILES) {
			await this.send([tileMessage(slot, tile)]);
		}
	}

	/** Sends the clock, which is also the heartbeat. */
	public async sendTime(): Promise<void> {
		await this.send([timeMessage(new Date())]);
	}

	private async send(messages: string[]): Promise<void> {
		try {
			await this.options.publish(`cmnd/${this.options.topic}/NspSend`, sendPayload(messages));
		} catch (error) {
			this.options.log?.warn(`Sending to panel failed: ${(error as Error).message}`);
		}
	}
}
