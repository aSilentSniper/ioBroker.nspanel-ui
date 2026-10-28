/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import { floorNames, floorOf, floorplanMessages, headerMessage, hitTest, tabAt, type RoomView } from './floorplan';
import { dimMessage, pageMessage, parseEvent, parseResult, sendPayload, themeMessage, timeMessage } from './protocol';
import { weatherMessages, type WeatherView } from './weather';

export const PLAN_PAGE_ID = 'p2';
export const SAVER_PAGE_ID = 'p3';
/** the drawing area starts here on the screen */
const PLAN_LEFT = 16;
const PLAN_TOP = 64;

export type PageName = 'plan' | 'saver';

export interface PanelOptions {
	/** Tasmota topic of the panel, e.g. "nspanel_dev" */
	topic: string;
	/** publishes an MQTT message */
	publish: (topic: string, payload: string) => Promise<void>;
	/** current rooms of the floor plan */
	getRooms: () => RoomView[];
	/** a room of the floor plan was tapped (index into getRooms, over all floors) */
	onRoomTap: (index: number) => void;
	/** floor names from the settings (rooms may add more) */
	floors?: string[];
	/** text in the header of the floor plan */
	planTitle?: string;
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
	private page: PageName = 'plan';
	/** index of the floor shown on the floor plan */
	private floor = 0;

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
					this.page = 'plan';
					await this.sendPage();
				}
				break;
			case 'xy':
				if (this.page === 'saver') {
					// any touch ends the screensaver (the same full-screen hotspot sends it)
					this.page = 'plan';
					await this.sendPage();
				} else if (this.page === 'plan' && event.page === PLAN_PAGE_ID) {
					await this.handlePlanTap(event.x, event.y);
				}
				break;
			case 'nav':
				if (this.page !== 'saver' && (event.direction === 'home' || event.direction === 'back')) {
					this.page = 'plan';
					await this.sendPage();
				}
				break;
			default:
				this.options.log?.debug(`ignored panel message: ${text}`);
		}
	}

	/**
	 * Tap on the floor plan page. Positions are relative to the drawing area, so the header
	 * (above it) has negative y.
	 *
	 * @param x tap x relative to the drawing area
	 * @param y tap y relative to the drawing area
	 */
	private async handlePlanTap(x: number, y: number): Promise<void> {
		if (y < 0) {
			const tab = tabAt(x + PLAN_LEFT, y + PLAN_TOP, this.floors().length);
			if (tab >= 0 && tab !== this.floor) {
				this.floor = tab;
				await this.sendPage();
			}
			return;
		}
		const shown = this.roomsOnFloor();
		const hit = hitTest(
			shown.map(entry => entry.room),
			x,
			y,
		);
		if (hit >= 0) {
			this.options.onRoomTap(shown[hit].index);
		}
	}

	private floors(): string[] {
		return floorNames(this.options.floors ?? [], this.options.getRooms());
	}

	/** rooms of the shown floor with their index in the complete list */
	private roomsOnFloor(): { room: RoomView; index: number }[] {
		const floors = this.floors();
		const name = floors[Math.min(this.floor, floors.length - 1)];
		return this.options
			.getRooms()
			.map((room, index) => ({ room, index }))
			.filter(entry => floorOf(entry.room, floors) === name);
	}

	/** Switches to the screensaver (idle timer ran out). */
	public async showSaver(): Promise<void> {
		if (this.page === 'saver') {
			return;
		}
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
		const floors = this.floors();
		this.floor = Math.min(this.floor, floors.length - 1);
		const title = this.options.planTitle ?? 'HAUS';
		await this.send([
			themeMessage(),
			dimMessage(this.options.dimActive ?? 100),
			timeMessage(new Date()),
			pageMessage('fp', title, '', PLAN_PAGE_ID),
			headerMessage(title, floors, this.floor),
			...floorplanMessages(this.roomsOnFloor().map(entry => entry.room)),
		]);
	}

	/** Redraws the floor plan (only while it is shown). */
	public async sendRooms(): Promise<void> {
		if (this.page === 'plan') {
			await this.send(floorplanMessages(this.roomsOnFloor().map(entry => entry.room)));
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
