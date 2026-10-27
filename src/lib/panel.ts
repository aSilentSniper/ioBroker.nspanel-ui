/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import { floorplanMessages, type RoomView } from './floorplan';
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

export const TILES_PAGE_ID = 'p1';
export const PLAN_PAGE_ID = 'p2';
export const MAX_TILES = 6;

export type PageName = 'tiles' | 'plan';

export interface PanelOptions {
	/** Tasmota topic of the panel, e.g. "nspanel_dev" */
	topic: string;
	/** publishes an MQTT message */
	publish: (topic: string, payload: string) => Promise<void>;
	/** current tiles of the tile page, index = slot */
	getTiles: () => TileView[];
	/** current rooms of the floor plan */
	getRooms: () => RoomView[];
	/** a tile was tapped */
	onTap: (slot: number) => void;
	/** a room of the floor plan was tapped (index into getRooms) */
	onRoomTap: (index: number) => void;
	/** finds the room under a tap, -1 if none */
	hitTest: (x: number, y: number) => number;
	/** title bar text of the tile page */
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
	private page: PageName = 'tiles';

	/** @param options connections to the outside world */
	public constructor(options: PanelOptions) {
		this.options = options;
	}

	/** topics the owner has to subscribe to */
	public get subscriptions(): string[] {
		return [`tele/${this.options.topic}/RESULT`, `tele/${this.options.topic}/LWT`];
	}

	/** page the panel currently shows */
	public get currentPage(): PageName {
		return this.page;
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
				if (event.action === 'tap' && this.page === 'tiles') {
					this.options.onTap(event.slot);
				}
				break;
			case 'xy':
				if (this.page === 'plan' && event.page === PLAN_PAGE_ID) {
					const room = this.options.hitTest(event.x, event.y);
					if (room >= 0) {
						this.options.onRoomTap(room);
					}
				}
				break;
			case 'nav':
				await this.navigate(event.direction);
				break;
			default:
				this.options.log?.debug(`ignored panel message: ${text}`);
		}
	}

	/**
	 * Switches the page; "next" and "prev" toggle between the two pages, "home" goes to the tiles.
	 *
	 * @param direction value of the nav event
	 */
	public async navigate(direction: string): Promise<void> {
		if (direction === 'home' || direction === 'back') {
			this.page = 'tiles';
		} else if (direction === 'next' || direction === 'prev') {
			this.page = this.page === 'tiles' ? 'plan' : 'tiles';
		} else {
			return;
		}
		await this.sendPage();
	}

	/** Sends theme, time and the complete current page. */
	public async sendPage(): Promise<void> {
		const head = [themeMessage(), timeMessage(new Date())];
		if (this.page === 'plan') {
			await this.send([
				...head,
				pageMessage('fp', 'GRUNDRISS', '< KACHELN', PLAN_PAGE_ID),
				...floorplanMessages(this.options.getRooms()),
			]);
			return;
		}
		const tiles = this.options.getTiles().slice(0, MAX_TILES);
		await this.send([
			...head,
			pageMessage('grid6', this.options.title, 'GRUNDRISS >', TILES_PAGE_ID),
			...tiles.map((tile, slot) => tileMessage(slot, tile)),
		]);
	}

	/**
	 * Sends one changed tile (only while the tile page is shown).
	 *
	 * @param slot slot number, starting at 0
	 */
	public async sendTile(slot: number): Promise<void> {
		const tile = this.options.getTiles()[slot];
		if (this.page === 'tiles' && tile && slot < MAX_TILES) {
			await this.send([tileMessage(slot, tile)]);
		}
	}

	/** Redraws the floor plan (only while it is shown). */
	public async sendRooms(): Promise<void> {
		if (this.page === 'plan') {
			await this.send(floorplanMessages(this.options.getRooms()));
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
