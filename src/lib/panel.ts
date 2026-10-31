/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import { floorNames, floorOf, floorplanMessages, headerMessage, hitTest, tabAt, type RoomView } from './floorplan';
import {
	clean,
	dimMessage,
	nextBatch,
	pageMessage,
	parseEvent,
	parseResult,
	sendPayload,
	themeMessage,
	timeMessage,
} from './protocol';
import {
	roomHeaderMessage,
	roomTapAt,
	roomTileMessages,
	type PageTile,
	type RoomPage,
	type TilePart,
} from './roompage';
import { departureChange, departuresHeaderMessage, departuresMessages, type DeparturesPage } from './departurepage';
import { musicHeaderMessage, musicMessages, musicTapAt, type MusicCommand, type MusicPage } from './musicpage';
import { networkHeaderMessage, networkMessages, networkTapAt, type NetworkPage } from './networkpage';
import { boxesHeaderMessage, boxesMessages, type BoxesPage } from './powerpage';
import { screenHeaderMessage, screenMessages, screenTapAt, type ScreenCommand, type ScreenPage } from './screenpage';
import {
	nextShutterPage,
	shuttersHeaderMessage,
	shuttersMessages,
	shutterTapAt,
	type ShutterCommand,
	type ShuttersPage,
	type ShutterView,
} from './shutterpage';
import { trashHeaderMessage, trashMessages, trashTapAt, type TrashPage } from './trashpage';
import { weatherMessages, type WeatherView } from './weather';

export const PLAN_PAGE_ID = 'p2';
export const SAVER_PAGE_ID = 'p3';
export const ROOM_PAGE_ID = 'p4';
/** the drawing area starts here on the screen */
const PLAN_LEFT = 16;
const PLAN_TOP = 64;
/** left edge of the drawing area of the floor plan on the screen (design x) */
const PLAN_ORIGIN = 20;

export type PageName = 'plan' | 'saver' | 'room' | 'menu' | 'page';

/** entry of the menu: one tile */
export interface MenuEntry {
	id: string;
	name: string;
	/** number of the symbol picture 0..6 */
	icon: number;
	status: string;
	/** shown highlighted (orange) */
	attention: boolean;
}

/** gives the broker time to forward one message before the next one replaces it */
const SEND_GAP_MS = 100;

/** tiles per menu page */
const MENU_TILES = 6;

/** content of an own page */
export type PageView =
	| { kind: 'tiles'; page: RoomPage }
	| { kind: 'trash'; page: TrashPage }
	| { kind: 'departures'; page: DeparturesPage }
	| { kind: 'boxes'; page: BoxesPage }
	| { kind: 'shutters'; page: ShuttersPage }
	| { kind: 'screen'; page: ScreenPage }
	| { kind: 'network'; page: NetworkPage }
	| { kind: 'music'; page: MusicPage };
/** what was done on an own page */
export type PageAction =
	| { kind: 'tile'; slot: number; part: TilePart }
	| { kind: 'done' }
	| { kind: 'button' }
	| { kind: 'shutters'; items: number[]; command: ShutterCommand }
	| { kind: 'screen'; command: ScreenCommand }
	| { kind: 'music'; player: number; command: MusicCommand };

/** menu button in the header of the floor plan (screen coordinates) */
const MENU_BUTTON = { x: 408, width: 72, height: 56 };

export interface PanelOptions {
	/** Tasmota topic of the panel, e.g. "nspanel_dev" */
	topic: string;
	/** publishes an MQTT message */
	publish: (topic: string, payload: string) => Promise<void>;
	/** current rooms of the floor plan */
	getRooms: () => RoomView[];
	/** a room of the floor plan was tapped (index into getRooms, over all floors) */
	onRoomTap: (index: number) => void;
	/** content of the room page of a room (index into getRooms) */
	getRoomPage?: (index: number) => RoomPage | undefined;
	/** a tile of the room page was tapped */
	onTileTap?: (roomIndex: number, slot: number, part: TilePart) => void;
	/** entries of the menu (own pages shown there) */
	getMenu?: () => MenuEntry[];
	/** content of an own page */
	getPage?: (id: string) => PageView | undefined;
	/** something on an own page was tapped */
	onPageAction?: (id: string, action: PageAction) => void;
	/** floor names from the settings (rooms may add more) */
	floors?: string[];
	/** text in the header of the floor plan */
	planTitle?: string;
	/** current weather for the screensaver */
	getWeather?: () => WeatherView;
	/** backlight in percent while the panel is in use / in the screensaver */
	dimActive?: number;
	dimSaver?: number;
	/** seconds a touch wakes the panel at night, 0 = it stays dark */
	nightWake?: number;
	/** the user touched the panel (restarts the idle timer) */
	onActivity?: () => void;
	/** accent color like "#FF6B2C" */
	accent?: string;
	/** where the panel starts and comes back to: "plan", "menu" or "page:<id>" */
	startPage?: string;
	/** milliseconds between two MQTT messages to the panel */
	sendGap?: number;
	/** the panel said hello: versions of its display software */
	onHello?: (tftVersion: string, model: string) => void;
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
	/** room shown on the room page (index into getRooms) */
	private room = 0;
	/** own page shown (page 'page') */
	private ownPage = '';
	/** page of the menu that is shown */
	private menuPage = 0;
	/** filter and page of the shutter page */
	private shutters: ShutterView = { filter: 0, page: 0 };
	/** the network page shows its big QR code */
	private networkQr = false;
	/** player of the music page, behind the last one all of them */
	private musicPlayer = 0;
	/** where the back arrow of an own page leads */
	private backTo: 'plan' | 'menu' = 'plan';
	/** a page opened from a tile: where the back arrow leads instead */
	private returnTo: { page: PageName; ownPage: string; backTo: 'plan' | 'menu' } | undefined;
	/** night: the backlight is off, a touch wakes the panel only for a while */
	private night = false;

	/** @param options connections to the outside world */
	public constructor(options: PanelOptions) {
		this.options = options;
		this.openStart();
	}

	/** Goes to the start page; a start page that no longer exists falls back to the floor plan. */
	private openStart(): void {
		const start = this.options.startPage ?? 'plan';
		if (start === 'menu') {
			this.page = 'menu';
		} else if (start.startsWith('page:') && this.options.getPage?.(start.slice(5))) {
			this.openPage(start.slice(5), 'plan');
		} else {
			this.page = 'plan';
		}
	}

	/** is the panel on its start page? */
	private get atStart(): boolean {
		const start = this.options.startPage ?? 'plan';
		return this.page === 'page' ? start === `page:${this.ownPage}` : this.page === start;
	}

	/** Comes back to the start page (nobody used the panel for a while). */
	public async goHome(): Promise<void> {
		if (this.page !== 'saver' && !this.atStart) {
			this.openStart();
			await this.sendPage();
		}
	}

	private planMessages(): string[] {
		return floorplanMessages(
			this.roomsOnFloor().map(entry => entry.room),
			this.options.accent,
		);
	}

	/** topics the owner has to subscribe to */
	public get subscriptions(): string[] {
		return [`tele/${this.options.topic}/RESULT`, `tele/${this.options.topic}/LWT`];
	}

	/** is it night (backlight off)? */
	public get isNight(): boolean {
		return this.night;
	}

	/** the touch may not wake the panel at all: night and no wake time */
	private get sleeping(): boolean {
		return this.night && this.page === 'saver' && !((this.options.nightWake ?? 0) > 0);
	}

	/**
	 * Switches the night on or off. At night the screensaver is shown with the backlight off.
	 *
	 * @param on night yes or no
	 * @param send draw the page right away (not before the connection is up)
	 */
	public async setNight(on: boolean, send = true): Promise<void> {
		if (on === this.night) {
			return;
		}
		this.night = on;
		if (on) {
			this.page = 'saver';
		}
		if (send && (on || this.page === 'saver')) {
			await this.sendPage();
		}
	}

	/** what the panel shows right now below the header, to send only changes */
	private shown: { key: string; messages: string[] } | undefined;

	/** time of the last full page, for greeting bursts */
	private lastPageSent = 0;

	/** false if a page went out just now, then a hello or online message needs no new one */
	private sendPageAllowed(): boolean {
		return Date.now() - this.lastPageSent > 10000;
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
			if (payload === 'Online' && this.sendPageAllowed()) {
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
				this.options.onHello?.(event.tftVersion, event.model);
				// start-up, retry and online messages come in bursts: one page is enough
				if (this.sendPageAllowed()) {
					await this.sendPage();
				}
				break;
			case 'bad':
				// the driver asks for the model with "connect"; the display does not know that one, it is no damage
				if (event.command === 'connect') {
					break;
				}
				this.options.log?.warn(`Panel got a damaged message (${event.command}), redrawing`);
				if (this.sendPageAllowed()) {
					await this.sendPage();
				}
				break;
			case 'wake':
				if (this.page === 'saver' && !this.sleeping) {
					this.openStart();
					await this.sendPage();
				}
				break;
			case 'xy':
				if (this.sleeping) {
					// night without wake time: the panel stays dark
					break;
				}
				if (this.page === 'saver') {
					// any touch ends the screensaver (the same full-screen hotspot sends it)
					this.openStart();
					await this.sendPage();
				} else if (this.page === 'plan' && event.page === PLAN_PAGE_ID) {
					await this.handlePlanTap(event.x + PLAN_LEFT - PLAN_ORIGIN, event.y);
				} else if (this.page === 'room' && event.page === ROOM_PAGE_ID) {
					await this.handleRoomTap(event.x + PLAN_LEFT, event.y + PLAN_TOP);
				} else if (this.page === 'menu' && event.page === ROOM_PAGE_ID) {
					await this.handleMenuTap(event.x + PLAN_LEFT, event.y + PLAN_TOP);
				} else if (this.page === 'page' && event.page === ROOM_PAGE_ID) {
					await this.handleOwnPageTap(event.x + PLAN_LEFT, event.y + PLAN_TOP);
				}
				break;
			case 'nav':
				if (this.page !== 'saver' && event.direction === 'home') {
					this.openStart();
					await this.sendPage();
				} else if (this.page !== 'saver' && event.direction === 'back') {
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
			if (x + PLAN_ORIGIN >= MENU_BUTTON.x && y + PLAN_TOP < MENU_BUTTON.height) {
				this.page = 'menu';
				await this.sendPage();
				return;
			}
			const tab = tabAt(x + PLAN_ORIGIN, y + PLAN_TOP, this.floors().length);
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
		if (hit < 0) {
			return;
		}
		const opens = shown[hit].room.opens;
		if (opens.startsWith('page:') && this.options.getPage?.(opens.slice(5))) {
			this.openPage(opens.slice(5), 'plan');
			await this.sendPage();
		} else if (opens === 'room' && this.options.getRoomPage?.(shown[hit].index)) {
			this.room = shown[hit].index;
			this.page = 'room';
			await this.sendPage();
		} else {
			this.options.onRoomTap(shown[hit].index);
		}
	}

	/**
	 * Tap on the room page.
	 *
	 * @param x screen x
	 * @param y screen y
	 */
	private async handleRoomTap(x: number, y: number): Promise<void> {
		const page = this.options.getRoomPage?.(this.room);
		if (!page) {
			return;
		}
		const tap = roomTapAt(page.tiles, x, y);
		if (tap?.kind === 'back') {
			this.page = 'plan';
			await this.sendPage();
		} else if (tap?.kind === 'tile') {
			this.options.onTileTap?.(this.room, tap.slot, tap.part);
		}
	}

	private openPage(id: string, from: 'plan' | 'menu'): void {
		this.ownPage = id;
		this.backTo = from;
		this.page = 'page';
		this.shutters = { filter: 0, page: 0 };
		this.networkQr = false;
		this.musicPlayer = 0;
		this.returnTo = undefined;
	}

	/** Leaves an own page with the back arrow. */
	private async goBack(): Promise<void> {
		const target = this.returnTo;
		this.returnTo = undefined;
		this.page = target?.page ?? this.backTo;
		if (target) {
			this.ownPage = target.ownPage;
			this.backTo = target.backTo;
		}
		await this.sendPage();
	}

	/**
	 * Opens a page from a tile; the back arrow leads back to where the tile is.
	 *
	 * @param id page id
	 */
	public async showPage(id: string): Promise<void> {
		if (!this.options.getPage?.(id)) {
			return;
		}
		const from = { page: this.page, ownPage: this.ownPage, backTo: this.backTo };
		this.openPage(id, 'plan');
		this.returnTo = from;
		await this.sendPage();
	}

	/** entries of the shown menu page, with a tile each (for hit testing) */
	private menuTiles(): { entries: MenuEntry[]; tiles: PageTile[]; pages: number } {
		const all = this.options.getMenu?.() ?? [];
		const pages = Math.max(1, Math.ceil(all.length / MENU_TILES));
		this.menuPage = Math.min(this.menuPage, pages - 1);
		const entries = all.slice(this.menuPage * MENU_TILES, (this.menuPage + 1) * MENU_TILES);
		const tiles = entries.map((entry, slot): PageTile => ({
			type: 'window',
			slot,
			label: entry.name,
			big: '',
			sub: '',
			active: false,
			role: 'text',
			buttons: 0,
		}));
		return { entries, tiles, pages };
	}

	private menuMessages(): string[] {
		const { entries, pages } = this.menuTiles();
		return [
			'rm~hdr~SEITEN~',
			`mn~dots~${pages}~${this.menuPage}`,
			...entries.map(
				(entry, slot) =>
					`mn~t~${slot}~${entry.attention ? 1 : 0}~${entry.icon}~${clean(entry.name.toUpperCase())}~${clean(entry.status)}`,
			),
		];
	}

	/**
	 * Tap on the menu.
	 *
	 * @param x screen x
	 * @param y screen y
	 */
	private async handleMenuTap(x: number, y: number): Promise<void> {
		const { entries, tiles, pages } = this.menuTiles();
		if (pages > 1 && x >= 400 && y < 60) {
			this.menuPage = (this.menuPage + 1) % pages;
			await this.sendPage();
			return;
		}
		const tap = roomTapAt(tiles, x, y);
		if (tap?.kind === 'back') {
			this.page = 'plan';
			await this.sendPage();
		} else if (tap?.kind === 'tile' && entries[tap.slot] && this.options.getPage?.(entries[tap.slot].id)) {
			this.openPage(entries[tap.slot].id, 'menu');
			await this.sendPage();
		}
	}

	/**
	 * Tap on an own page.
	 *
	 * @param x screen x
	 * @param y screen y
	 */
	private async handleOwnPageTap(x: number, y: number): Promise<void> {
		const view = this.options.getPage?.(this.ownPage);
		if (!view) {
			return;
		}
		if (view.kind === 'tiles') {
			const tap = roomTapAt(view.page.tiles, x, y);
			if (tap?.kind === 'back') {
				await this.goBack();
			} else if (tap?.kind === 'tile') {
				this.options.onPageAction?.(this.ownPage, { kind: 'tile', slot: tap.slot, part: tap.part });
			}
			return;
		}
		if (view.kind === 'music') {
			const tap = musicTapAt(view.page, x, y);
			if (tap?.kind === 'back') {
				await this.goBack();
			} else if (tap?.kind === 'select') {
				this.musicPlayer = tap.player;
				await this.sendOwnPage();
			} else if (tap?.kind === 'command') {
				this.options.onPageAction?.(this.ownPage, {
					kind: 'music',
					player: this.musicPlayer,
					command: tap.command,
				});
			}
			return;
		}
		if (view.kind === 'network') {
			const tap = networkTapAt(view.page, this.networkQr, x, y);
			if (tap === 'back') {
				await this.goBack();
			} else if (tap === 'qr') {
				this.networkQr = !this.networkQr;
				await this.sendPage();
			}
			return;
		}
		if (view.kind === 'screen') {
			const tap = screenTapAt(view.page, x, y);
			if (tap?.kind === 'back') {
				await this.goBack();
			} else if (tap?.kind === 'command') {
				this.options.onPageAction?.(this.ownPage, { kind: 'screen', command: tap.command });
			}
			return;
		}
		if (view.kind === 'shutters') {
			const tap = shutterTapAt(view.page, this.shutters, x, y);
			if (tap?.kind === 'back') {
				await this.goBack();
			} else if (tap?.kind === 'next') {
				this.shutters = nextShutterPage(view.page, this.shutters);
				await this.sendPage();
			} else if (tap?.kind === 'filter' && tap.filter !== this.shutters.filter) {
				this.shutters = { filter: tap.filter, page: 0 };
				await this.sendPage();
			} else if (tap?.kind === 'command') {
				this.options.onPageAction?.(this.ownPage, { kind: 'shutters', items: tap.items, command: tap.command });
			}
			return;
		}
		if (view.kind === 'departures') {
			if (x < 76 && y < 60) {
				await this.goBack();
			}
			return;
		}
		if (view.kind === 'boxes') {
			const button = view.page.button;
			if (x < 76 && y < 60) {
				await this.goBack();
			} else if (
				button &&
				x >= button[0] &&
				x < button[0] + button[2] &&
				y >= button[1] &&
				y < button[1] + button[3]
			) {
				this.options.onPageAction?.(this.ownPage, { kind: 'button' });
			}
			return;
		}
		const tap = trashTapAt(view.page, x, y);
		if (tap === 'back') {
			await this.goBack();
		} else if (tap === 'done') {
			this.options.onPageAction?.(this.ownPage, { kind: 'done' });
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
		this.lastPageSent = Date.now();
		this.shown = undefined;
		if (this.page === 'saver') {
			// the time must come after the page switch, the panel only draws it on the screensaver
			await this.send([
				themeMessage(this.options.accent),
				dimMessage(this.night ? 0 : (this.options.dimSaver ?? 20)),
				pageMessage('saver', '', '', SAVER_PAGE_ID),
				timeMessage(new Date()),
				...(this.options.getWeather ? weatherMessages(this.options.getWeather()) : []),
			]);
			return;
		}
		if (this.page === 'menu') {
			const [header, ...content] = this.menuMessages();
			await this.send([
				themeMessage(this.options.accent),
				dimMessage(this.options.dimActive ?? 100),
				timeMessage(new Date()),
				pageMessage('fp', 'SEITEN', '', ROOM_PAGE_ID),
				header,
				...content,
			]);
			this.shown = { key: `menu:${this.menuPage}`, messages: content };
			return;
		}
		if (this.page === 'page') {
			const view = this.options.getPage?.(this.ownPage);
			if (view) {
				await this.send([
					themeMessage(this.options.accent),
					dimMessage(this.options.dimActive ?? 100),
					timeMessage(new Date()),
					pageMessage('fp', view.page.title, '', ROOM_PAGE_ID),
					this.ownPageHeader(view),
					...this.ownPageContent(view),
				]);
				this.shown = { key: `page:${this.ownPage}`, messages: this.ownPageContent(view) };
				return;
			}
			this.page = 'plan';
		}
		if (this.page === 'room') {
			const page = this.options.getRoomPage?.(this.room);
			if (page) {
				await this.send([
					themeMessage(this.options.accent),
					dimMessage(this.options.dimActive ?? 100),
					timeMessage(new Date()),
					pageMessage('fp', page.title, '', ROOM_PAGE_ID),
					roomHeaderMessage(page),
					...roomTileMessages(page),
				]);
				this.shown = { key: `room:${this.room}`, messages: roomTileMessages(page) };
				return;
			}
			this.page = 'plan';
		}
		const floors = this.floors();
		this.floor = Math.min(this.floor, floors.length - 1);
		const title = this.options.planTitle ?? 'HAUS';
		const plan = this.planMessages();
		await this.send([
			themeMessage(this.options.accent),
			dimMessage(this.options.dimActive ?? 100),
			timeMessage(new Date()),
			pageMessage('fp', title, '', PLAN_PAGE_ID),
			headerMessage(title, floors, this.floor),
			...plan,
		]);
		this.shown = { key: `plan:${this.floor}`, messages: plan };
	}

	/** Redraws the floor plan (only while it is shown). */
	public async sendRooms(): Promise<void> {
		if (this.page === 'plan') {
			// a room starts with the rectangle that carries its name; seams and further rectangles belong to it
			const isFirstRect = (message: string): boolean =>
				message.startsWith('fp~r~') && (message.split('~')[8] ?? '') !== '';
			await this.sendScreen(`plan:${this.floor}`, [], this.planMessages(), true, isFirstRect);
		}
	}

	/** Redraws the tiles of the room page (only while it is shown). */
	public async sendRoomPage(): Promise<void> {
		const page = this.page === 'room' ? this.options.getRoomPage?.(this.room) : undefined;
		if (page) {
			await this.sendScreen(`room:${this.room}`, [roomHeaderMessage(page)], roomTileMessages(page), true);
		}
	}

	/**
	 * header of an own page; it clears the whole screen
	 *
	 * @param view
	 */
	private ownPageHeader(view: PageView): string {
		switch (view.kind) {
			case 'tiles':
				return roomHeaderMessage(view.page);
			case 'boxes':
				return boxesHeaderMessage(view.page);
			case 'departures':
				return departuresHeaderMessage(view.page);
			case 'shutters':
				return shuttersHeaderMessage(view.page, this.shutters);
			case 'screen':
				return screenHeaderMessage(view.page);
			case 'network':
				return networkHeaderMessage(view.page);
			case 'music':
				return musicHeaderMessage(view.page);
			default:
				return trashHeaderMessage(view.page);
		}
	}

	/**
	 * everything of an own page below the header
	 *
	 * @param view
	 */
	private ownPageContent(view: PageView): string[] {
		switch (view.kind) {
			case 'tiles':
				return roomTileMessages(view.page);
			case 'boxes':
				return boxesMessages(view.page);
			case 'departures':
				return departuresMessages(view.page);
			case 'shutters':
				return shuttersMessages(view.page, this.shutters);
			case 'screen':
				return screenMessages(view.page);
			case 'network':
				return networkMessages(view.page, this.networkQr);
			case 'music':
				return musicMessages(view.page, this.musicPlayer);
			default:
				return trashMessages(view.page);
		}
	}

	/**
	 * Updates the shown screen: the same layout only sends what changed (no flicker, no redraw of the whole screen),
	 * a changed layout sends everything again.
	 *
	 * @param key which screen is shown
	 * @param prefix messages that clear the screen first when everything is sent again
	 * @param content messages of the screen below the header
	 * @param diffable the messages draw their own background, so single ones can be sent alone
	 * @param startsGroup
	 * @param shorten a smaller message for a change, if there is one
	 */
	private async sendScreen(
		key: string,
		prefix: string[],
		content: string[],
		diffable: boolean,
		startsGroup?: (message: string) => boolean,
		shorten?: (before: string, after: string) => string | undefined,
	): Promise<void> {
		const last = this.shown;
		this.shown = { key, messages: content };
		if (diffable && last && last.key === key && last.messages.length === content.length) {
			let changed: string[];
			if (startsGroup) {
				// messages that belong together (a room with its seams) are sent together when one of them changed
				const groups = (messages: string[]): string[][] => {
					const result: string[][] = [];
					for (const message of messages) {
						if (result.length === 0 || startsGroup(message)) {
							result.push([]);
						}
						result[result.length - 1].push(message);
					}
					return result;
				};
				const before = groups(last.messages);
				changed = groups(content)
					.filter((group, i) => group.join('\n') !== before[i]?.join('\n'))
					.flat();
				if (changed.length > 0 && !changed.includes('fp~done')) {
					changed.push('fp~done');
				}
			} else {
				changed = content.flatMap((message, i) =>
					message === last.messages[i] || message === 'fp~clr'
						? []
						: [shorten?.(last.messages[i], message) ?? message],
				);
			}
			if (changed.length > 0) {
				await this.send(changed);
			}
			return;
		}
		await this.send([...prefix, ...content]);
	}

	/** Redraws the content of the shown own page or of the menu. */
	public async sendOwnPage(): Promise<void> {
		if (this.page === 'menu') {
			const [header, ...content] = this.menuMessages();
			await this.sendScreen(`menu:${this.menuPage}`, [header], content, true);
		} else if (this.page === 'page') {
			const view = this.options.getPage?.(this.ownPage);
			if (view) {
				// tiles clear the screen with their header; the lists clear below it themselves
				await this.sendScreen(
					`page:${this.ownPage}`,
					view.kind === 'tiles' ? [this.ownPageHeader(view)] : [],
					this.ownPageContent(view),
					true,
					undefined,
					view.kind === 'departures' ? departureChange : undefined,
				);
			}
		}
	}

	/**
	 * Opens an own page by itself (something happened that the page wants to show).
	 *
	 * @param id page id
	 */
	public async openPageNow(id: string): Promise<void> {
		if (this.night && this.page === 'saver') {
			return; // at night a page does not light up the panel
		}
		if ((this.page === 'plan' || this.page === 'saver') && this.options.getPage?.(id)) {
			this.openPage(id, 'plan');
			await this.sendPage();
		}
	}

	/** own page that is shown, or '' */
	public get shownPage(): string {
		return this.page === 'page' ? this.ownPage : this.page === 'menu' ? '*menu' : '';
	}

	/** room whose page is shown, or -1 */
	public get shownRoom(): number {
		return this.page === 'room' ? this.room : -1;
	}

	/** Sends the clock, which is also the heartbeat. */
	public async sendTime(): Promise<void> {
		await this.send([timeMessage(new Date())]);
	}

	/** messages waiting for their turn, and the running send */
	private pending: string[] = [];
	private sending: Promise<void> | undefined;
	private lastSent = 0;

	/**
	 * Sends messages. What comes in while a send runs goes out together with a gap: a broker that forwards the
	 * current value of a state (the ioBroker mqtt adapter) would drop the first of two quick messages.
	 *
	 * @param messages messages in the order they should be sent
	 */
	private send(messages: string[]): Promise<void> {
		this.pending.push(...messages);
		this.sending ??= this.sendPending();
		return this.sending;
	}

	private async sendPending(): Promise<void> {
		const gap = this.options.sendGap ?? SEND_GAP_MS;
		while (this.pending.length > 0) {
			const wait = this.lastSent + gap - Date.now();
			if (wait > 0) {
				await new Promise(resolve => setTimeout(resolve, wait));
			}
			const { batch, rest } = nextBatch(this.pending);
			this.pending = rest;
			this.lastSent = Date.now();
			try {
				await this.options.publish(`cmnd/${this.options.topic}/NspSend`, sendPayload(batch));
			} catch (error) {
				this.options.log?.warn(`Sending to panel failed: ${(error as Error).message}`);
			}
		}
		this.sending = undefined;
	}
}
