/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import { floorplanMessages, type RoomView } from './floorplan';
import {
	dimMessage,
	pageMessage,
	parseEvent,
	parseResult,
	sendPayload,
	themeMessage,
	tileMessage,
	timeMessage,
	type TileView,
} from './protocol';
import { weatherMessages, type WeatherView } from './weather';

export const TILES_PAGE_ID = 'p1';
export const PLAN_PAGE_ID = 'p2';
export const SAVER_PAGE_ID = 'p3';
export const MAX_TILES = 6;

export type PageName = 'tiles' | 'plan' | 'saver';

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
	/** current weather for the screensaver */
	getWeather?: () => WeatherView;
	/** backlight in percent while the panel is in use / in the screensaver */
	dimActive?: number;
	dimSaver?: number;
	/** the user touched the panel (restarts the idle timer) */
	onActivity?: () => void;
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
	/** page to return to after the screensaver */
	private lastPage: 'tiles' | 'plan' = 'tiles';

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
		if (event.type === 'btn' || event.type === 'xy' || event.type === 'nav' || event.type === 'wake') {
			this.options.onActivity?.();
		}
		switch (event.type) {
			case 'hello':
				this.options.log?.debug(`hello from panel (tft ${event.tftVersion}, proto ${event.protoVersion})`);
				await this.sendPage();
				break;
			case 'wake':
				if (this.page === 'saver') {
					this.page = this.lastPage;
					await this.sendPage();
				}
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
		if (this.page === 'saver') {
			return;
		}
		if (direction === 'home' || direction === 'back') {
			this.page = 'tiles';
		} else if (direction === 'next' || direction === 'prev') {
			this.page = this.page === 'tiles' ? 'plan' : 'tiles';
		} else {
			return;
		}
		await this.sendPage();
	}

	/** Switches to the screensaver (idle timer ran out). */
	public async showSaver(): Promise<void> {
		if (this.page === 'saver') {
			return;
		}
		this.lastPage = this.page;
		this.page = 'saver';
		await this.sendPage();
	}

	/** Redraws the weather (only while the screensaver is shown). */
	public async sendWeather(): Promise<void> {
		if (this.page === 'saver' && this.options.getWeather) {
			await this.send(weatherMessages(this.options.getWeather()));
		}
	}

	/** Sends theme, time and the complete current page. */
	public async sendPage(): Promise<void> {
		if (this.page === 'saver') {
			// the time must come after the page switch, the panel only draws it on the screensaver
			await this.send([
				themeMessage(),
				dimMessage(this.options.dimSaver ?? 20),
				pageMessage('saver', '', '', SAVER_PAGE_ID),
				timeMessage(new Date()),
				...(this.options.getWeather ? weatherMessages(this.options.getWeather()) : []),
			]);
			return;
		}
		const head = [themeMessage(), dimMessage(this.options.dimActive ?? 100), timeMessage(new Date())];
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
