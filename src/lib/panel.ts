/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import {
	floorNames,
	floorOf,
	floorPageOf,
	type FloorPages,
	isTitleTap,
	titleWithTurn,
	floorplanMessages,
	headerMessage,
	hitTest,
	tabAt,
	type RoomView,
	type Rect,
} from './floorplan';
import {
	clean,
	dimMessage,
	nextBatch,
	pageMessage,
	parseEvent,
	parseResult,
	sendPayload,
	swipeOf,
	themeMessage,
	timeMessage,
	BACK_TAP_WIDTH,
} from './protocol';
import {
	drawnHeaderMessage,
	drawnTapAt,
	FONT,
	isBackTap,
	themeOf,
	type DrawnPage,
	type DrawnTap,
	type Theme,
} from './draw';
import {
	roomContentMessages,
	roomHeaderMessage,
	isTurnTap,
	roomTapAt,
	turnTo,
	tileAt,
	type PageTile,
	type PageTileInfo,
	type RoomPage,
	type TilePart,
} from './roompage';
import { symbolGlyph } from './symbols';
import { departureChange, departuresHeaderMessage, departuresMessages, type DeparturesPage } from './departurepage';
import {
	pinHint,
	pinKeyMessage,
	PIN_LENGTH,
	PIN_LOCK_MS,
	PIN_MISSING,
	pinMessages,
	pinMissingPage,
	pinStateMessage,
	pinTapAt,
	PIN_TRIES,
	type PinKey,
	type PinView,
} from './pinpage';
import {
	serviceHeaderMessage,
	serviceMessages,
	serviceTapAt,
	type ServiceAction,
	type ServicePage,
} from './servicepage';
import { musicHeaderMessage, musicMessages, musicTapAt, type MusicCommand, type MusicPage } from './musicpage';
import { networkHeaderMessage, networkMessages, networkTapAt, type NetworkPage } from './networkpage';
import { boxesHeaderMessage, boxesMessages, type BoxesPage } from './powerpage';
import { screenHeaderMessage, screenMessages, screenTapAt, type ScreenCommand, type ScreenPage } from './screenpage';
import {
	nextShutterPage,
	shutterAt,
	shuttersHeaderMessage,
	shuttersMessages,
	shutterTapAt,
	type ShutterCommand,
	type ShuttersPage,
	type ShutterView,
} from './shutterpage';
import { trashHeaderMessage, trashMessages, trashTapAt, type TrashPage } from './trashpage';
import { weatherMessages, type WeatherView } from './weather';
import { fireworksMessage, SCENE_MESSAGE, type Fireworks, type SaverDecoration } from './season';
import { TOUCH_DETAIL, TOUCH_TARGETS, touchResult, touchTestPage, type TouchPoint } from './touchtest';
import { t } from './i18n';
import { nodeTimers, type TimerHandle, type Timers } from './timers';

export const PLAN_PAGE_ID = 'p2';
export const SAVER_PAGE_ID = 'p3';
export const ROOM_PAGE_ID = 'p4';
/** the drawing area starts here on the screen */
const PLAN_LEFT = 16;
const PLAN_TOP = 64;
/** left edge of the drawing area of the floor plan on the screen (design x) */
const PLAN_ORIGIN = 20;
/** chip in the header of the menu (x 324..450 like on every page), the arrow at its right end */
const MENU_CHIP_LEFT = 324;
const MENU_CHIP_ARROW = 418;

export type PageName = 'plan' | 'saver' | 'room' | 'menu' | 'page' | 'pin' | 'detail' | 'fireworks';

/** key of the detail that lies over everything until it is confirmed */
export const NOTICE_DETAIL = 'notice';

/** entry of the menu: one tile */
export interface MenuEntry {
	id: string;
	/** what the tile shows, the same as a page tile on a room page */
	page: PageTileInfo;
}

/** so long a PIN key stays lit at least: a quick tap would hardly be seen */
const KEY_LIT_MS = 150;
/** without a message that the finger was lifted (it got lost) */
const KEY_LIT_MAX_MS = 3000;

/** gives the broker time to forward one message before the next one replaces it */
const SEND_GAP_MS = 100;

/** a press on the title that lasts this long opens the service page */
const LONG_PRESS_MS = 1000;
/** the title of the floor plan ends before the floor tabs at the latest */
const TITLE_WIDTH = 240;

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
	| { kind: 'music'; page: MusicPage }
	| { kind: 'service'; page: ServicePage }
	| { kind: 'drawn'; page: DrawnPage };
/** what was done on an own page */
export type PageAction =
	| { kind: 'tile'; slot: number; part: TilePart }
	| { kind: 'done' }
	| { kind: 'button' }
	| { kind: 'shutters'; items: number[]; command: ShutterCommand }
	| { kind: 'screen'; command: ScreenCommand }
	| { kind: 'music'; player: number; command: MusicCommand }
	| { kind: 'favorites'; player: number }
	| { kind: 'service'; action: ServiceAction }
	| { kind: 'tileLong'; slot: number }
	| { kind: 'shutterLong'; index: number }
	| { kind: 'drawn'; action: string; ratio: number };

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
	/** a tile of the room page was held down */
	onTileLong?: (roomIndex: number, slot: number) => void;
	/** content of a detail page */
	getDetail?: (key: string) => DrawnPage | undefined;
	/** something on a detail page was tapped */
	onDetailTap?: (key: string, tap: DrawnTap) => void;
	/** entries of the menu (own pages shown there) */
	getMenu?: () => MenuEntry[];
	/** content of an own page */
	getPage?: (id: string) => PageView | undefined;
	/** something on an own page was tapped */
	onPageAction?: (id: string, action: PageAction) => void;
	/** floor names from the settings (rooms may add more) */
	floors?: string[];
	/** tile page a floor shows instead of the floor plan, by floor name */
	floorPages?: FloorPages;
	/** text in the header of the floor plan */
	planTitle?: string;
	/** current weather for the screensaver */
	getWeather?: () => WeatherView;
	/** seasonal decoration of the screensaver right now */
	getDecoration?: () => SaverDecoration | undefined;
	/** the fireworks were tapped away */
	onFireworksDone?: () => void;
	/** the fireworks go on when the night begins */
	fireworksAtNight?: boolean;
	/** backlight in percent while the panel is in use / in the screensaver */
	dimActive?: number;
	dimSaver?: number;
	/** seconds a touch wakes the panel at night, 0 = it stays dark */
	nightWake?: number;
	/** backlight in percent at night, 0 = off */
	nightDim?: number;
	/** at night the first tap only lights up the screensaver, the second one opens the start page */
	nightLightFirst?: boolean;
	/** the user touched the panel (restarts the idle timer) */
	onActivity?: () => void;
	/** accent color like "#FF6B2C" */
	accent?: string;
	/** where the panel starts and comes back to: "plan", "menu" or "page:<id>" */
	startPage?: string;
	/** milliseconds between two MQTT messages to the panel */
	sendGap?: number;
	/** timers of the adapter, so none fires after unload (default: Node's own) */
	timers?: Timers;
	/** the page asks for the PIN first */
	isProtected?: (id: string) => boolean;
	/** false while the settings have no PIN: the keypad stays locked and says so */
	pinSet?: () => boolean;
	/** is this the PIN? */
	checkPin?: (pin: string) => boolean;
	/** page a long press on the title of the floor plan opens */
	longPressPage?: string;
	/** the panel said hello: versions of its display software */
	onHello?: (tftVersion: string, model: string) => void;
	/** the display software is HMI_CENTERED or newer */
	isCentered?: () => boolean;
	/** added to every tap, in design pixels: the touch of some panels sits a little off */
	touchShift?: { x: number; y: number };
	log?: {
		debug(msg: string): void;
		warn(msg: string): void;
	};
}

/** what is shown, to come back to it */
/** where the back arrow of a page opened from a tile leads, and where it goes on from there */
interface ReturnTo {
	page: PageName;
	ownPage: string;
	backTo: 'plan' | 'menu';
	tilePage: number;
	returnTo: ReturnTo | undefined;
	/** steps behind this one */
	depth: number;
}
/** tile pages can open each other in a circle: the way back ends after so many steps */
const MAX_RETURN_STEPS = 8;

interface Snapshot {
	page: PageName;
	ownPage: string;
	backTo: 'plan' | 'menu';
	room: number;
	tilePage: number;
	returnTo: ReturnTo | undefined;
	detail: string;
	detailFrom: Snapshot | undefined;
}

/**
 * A tile or departure row starts a new part; what is drawn on it belongs to it.
 *
 * @param message message of the screen
 */
function isTileMessage(message: string): boolean {
	return !message.startsWith('dr~');
}

/** Clears below the header. */
const CLEAR = 'fp~clr';

/**
 * The round corners of a box reach one pixel further than the box, so beyond the area the panel clears
 * (x 10..449, y 64..303): these strips to the right and below go with it.
 *
 * @param theme colors of the panel
 */
function clearMessages(theme: Theme): string[] {
	return [CLEAR, `dr~f~460~64~2~242~${theme.bg}`, `dr~f~20~304~442~2~${theme.bg}`];
}

/**
 * Whether a changed group can be sent alone: a tile paints its whole place, whatever was drawn on it before.
 * Other groups may leave something behind when they get shorter.
 *
 * @param before messages of the group so far
 * @param after new messages of the group
 */
function replaces(before: string[], after: string[]): boolean {
	if (before.length === after.length) {
		return true;
	}
	const place = (group: string[]): string => group[0].split('~').slice(0, 3).join('~');
	return after[0].startsWith('rm~t~') && place(before) === place(after);
}

/**
 * What to send of a changed group: the smaller messages when every change has one, otherwise all of it.
 *
 * @param before messages of the group so far
 * @param after new messages of the group
 * @param shorten a smaller message for a change, if there is one
 */
function changedPart(
	before: string[],
	after: string[],
	shorten?: (before: string, after: string) => string | undefined,
): string[] {
	if (!shorten || before.length !== after.length) {
		return after;
	}
	const small: string[] = [];
	for (const [i, message] of after.entries()) {
		if (message !== before[i]) {
			const shorter = shorten(before[i], message);
			if (shorter === undefined) {
				return after;
			}
			small.push(shorter);
		}
	}
	return small;
}

/**
 * area a message of a drawn page paints; undefined for lines and pictures: they lie on a box of their part
 *
 * @param message
 */
function paintedArea(message: string): Rect | undefined {
	const [, kind, x, y, w, h] = message.split('~');
	return kind === 'l' || kind === 'p' ? undefined : [Number(x), Number(y), Number(w), Number(h)];
}

/**
 * Messages of the changed parts of a drawn page, and of the later parts they paint over.
 *
 * @param before parts so far
 * @param after new parts
 */
export function repaint(before: string[], after: string[]): string[] {
	const painted: Rect[] = [];
	const result: string[] = [];
	for (const [i, part] of after.entries()) {
		const messages = part.split('\n');
		const areas = messages.map(paintedArea).filter((area): area is Rect => !!area);
		const covered = (): boolean =>
			areas.some(([x, y, w, h]) =>
				painted.some(
					([left, top, width, height]) => x < left + width && left < x + w && y < top + height && top < y + h,
				),
			);
		if (part !== before[i] || covered()) {
			result.push(...messages);
			painted.push(...areas);
		}
	}
	return result;
}

/**
 * Talks to one panel: answers its messages and keeps the display up to date.
 * Knows nothing about MQTT clients or ioBroker, so it is easy to test.
 */
export class Panel {
	private readonly options: PanelOptions;
	private readonly timers: Timers;
	private page: PageName = 'plan';
	/** index of the floor shown on the floor plan */
	private floor = 0;
	/** room shown on the room page (index into getRooms) */
	private room = 0;
	/** own page shown (page 'page') */
	private ownPage = '';
	/** page of the menu that is shown */
	private menuPage = 0;
	/** page of the room or of the tiles page that is shown */
	private tilePage = 0;
	/** page of the tiles a floor shows instead of its plan */
	private floorTurn = 0;
	/** filter and page of the shutter page */
	private shutters: ShutterView = { filter: 0, page: 0 };
	/** pages opened with the PIN, until the screensaver or the lock */
	private readonly unlocked = new Set<string>();
	/** the keypad is shown: what it opens and how far the input is */
	private pin:
		| {
				target: string;
				from: 'plan' | 'menu';
				entry: string;
				returnTo: Panel['returnTo'];
				/** the keypad confirms an action: where it was opened, what it is for and what happens then */
				action?: { title: string; back: Snapshot; run: () => void };
		  }
		| undefined;
	private pinFails = 0;
	private pinLockedUntil = 0;
	/** when the finger went down, for the long press */
	private pressedAt = 0;
	/** waits for a long press while the finger is down (HMI 0.5.0) */
	private pressTimer: TimerHandle;
	/** the long press acted already, the lifted finger does nothing more */
	private longDone = false;
	/** the network page shows its big QR code */
	private networkQr = false;
	/** player of the music page, behind the last one all of them */
	private musicPlayer = 0;
	/** where the back arrow of an own page leads */
	private backTo: 'plan' | 'menu' = 'plan';
	/** a page opened from a tile: where the back arrow leads instead */
	private returnTo: ReturnTo | undefined;
	/** night: the backlight is off, a touch wakes the panel only for a while */
	private night = false;
	/** night: a first tap lit up the screensaver, the next one opens the start page */
	private lit = false;
	/** the detail page that is shown */
	private detail = '';
	/** where a detail page goes back to */
	private detailFrom: Snapshot | undefined;
	/** year and text of the fireworks */
	private fireworks: Fireworks | undefined;
	/** the winter scene covers the screensaver */
	private sceneShown = false;
	/** taps of the touch measurement so far */
	private touchTaps: TouchPoint[] = [];

	/** @param options connections to the outside world */
	public constructor(options: PanelOptions) {
		this.options = options;
		this.timers = options.timers ?? nodeTimers;
		this.openStart();
	}

	/** A touch on the screensaver: opens the start page, at night on request only after a first tap for the light. */
	private async leaveSaver(): Promise<void> {
		if (this.night && this.options.nightLightFirst && !this.lit) {
			this.lit = true;
			// the picture stays the same, so the light alone is enough
			await this.send([dimMessage(this.options.dimActive ?? 100)]);
			return;
		}
		this.openStart();
		await this.sendPage();
	}

	/** backlight of the screensaver */
	private get saverDim(): number {
		if (this.night) {
			return this.lit ? (this.options.dimActive ?? 100) : (this.options.nightDim ?? 0);
		}
		return this.options.dimSaver ?? 8;
	}

	/** Goes to the start page; a start page that no longer exists falls back to the floor plan. */
	private openStart(): void {
		const start = this.options.startPage ?? 'plan';
		if (start === 'menu') {
			this.page = 'menu';
		} else if (
			start.startsWith('page:') &&
			this.options.getPage?.(start.slice(5)) &&
			!this.options.isProtected?.(start.slice(5))
		) {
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
		if (this.page !== 'saver' && this.page !== 'fireworks' && !this.atStart) {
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

	/** is it night (backlight off or very low)? */
	public get isNight(): boolean {
		return this.night;
	}

	/** the touch may not wake the panel at all: night and no wake time */
	private get sleeping(): boolean {
		return this.night && this.page === 'saver' && !((this.options.nightWake ?? 0) > 0);
	}

	/**
	 * Switches the night on or off. At night the screensaver is shown with the backlight off or very low.
	 *
	 * @param on night yes or no
	 * @param send draw the page right away (not before the connection is up)
	 */
	public async setNight(on: boolean, send = true): Promise<void> {
		if (on === this.night) {
			return;
		}
		this.night = on;
		this.lit = false;
		if (on && this.page === 'fireworks' && this.options.fireworksAtNight) {
			return;
		}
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
			case 'press':
				this.pressedAt = Date.now();
				this.longDone = false;
				if (this.pressTimer) {
					this.timers.clearTimeout(this.pressTimer);
					this.pressTimer = undefined;
				}
				if (event.x !== undefined && event.y !== undefined && event.page === ROOM_PAGE_ID) {
					this.lightKey(event.x, event.y);
				}
				// HMI 0.5.0 says where the finger is: a long press acts after a second, not only when it is lifted
				if (event.x !== undefined && event.y !== undefined && event.page && this.longPressCounts()) {
					const touch = { type: 'xy' as const, page: event.page, x: event.x, y: event.y };
					this.pressTimer = this.timers.setTimeout(() => {
						this.pressTimer = undefined;
						this.longDone = true;
						void this.handleTouch(touch, true);
					}, LONG_PRESS_MS);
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
				if (this.page === 'fireworks') {
					await this.tapFireworks();
				} else if (this.page === 'saver' && !this.sleeping) {
					await this.leaveSaver();
				}
				break;
			case 'xy': {
				this.releaseKey();
				if (this.pressTimer) {
					this.timers.clearTimeout(this.pressTimer);
					this.pressTimer = undefined;
				}
				if (this.longDone) {
					// the long press already acted while the finger was down
					this.longDone = false;
					this.pressedAt = 0;
					break;
				}
				// swiping turns the pages of the menu and of the tiles (HMI 0.6.0 says where the finger was lifted)
				const step = this.sleeping ? 0 : swipeOf(event);
				if (step !== 0 && this.page === 'menu') {
					this.pressedAt = 0;
					await this.turnMenuPage(step);
					break;
				}
				if (step !== 0 && this.shownTiles()?.turn) {
					this.pressedAt = 0;
					await this.turnTilePage(step);
					break;
				}
				await this.handleTouch(event, this.heldLong());
				break;
			}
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
	 * @param long the finger stayed down
	 */
	private async handlePlanTap(x: number, y: number, long: boolean): Promise<void> {
		if (y < 0) {
			if (x + PLAN_ORIGIN >= MENU_BUTTON.x && y + PLAN_TOP < MENU_BUTTON.height) {
				this.page = 'menu';
				await this.sendPage();
				return;
			}
			const tab = tabAt(x + PLAN_ORIGIN, y + PLAN_TOP, this.floors().length);
			if (tab >= 0 && tab !== this.floor) {
				this.floor = tab;
				this.floorTurn = 0;
				await this.sendPage();
			} else if (
				this.floorTiles()?.page.turn &&
				isTitleTap(x + PLAN_ORIGIN, y + PLAN_TOP, this.floors().length)
			) {
				await this.turnTilePage(1);
			}
			return;
		}
		const own = this.floorTiles();
		if (own) {
			const held = long ? tileAt(own.page.tiles, x + PLAN_ORIGIN, y + PLAN_TOP) : undefined;
			const tap = roomTapAt(own.page.tiles, x + PLAN_ORIGIN, y + PLAN_TOP);
			if (held !== undefined) {
				this.options.onPageAction?.(own.id, { kind: 'tileLong', slot: held });
			} else if (tap?.kind === 'tile') {
				this.options.onPageAction?.(own.id, { kind: 'tile', slot: tap.slot, part: tap.part });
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
			this.enterPage(opens.slice(5), 'plan');
			await this.sendPage();
		} else if (opens === 'room' && this.options.getRoomPage?.(shown[hit].index)) {
			this.room = shown[hit].index;
			this.tilePage = 0;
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
	 * @param long the finger stayed down
	 */
	private async handleRoomTap(x: number, y: number, long: boolean): Promise<void> {
		const page = this.roomView();
		if (!page) {
			return;
		}
		if (isTurnTap(page, x, y)) {
			await this.turnTilePage(1);
			return;
		}
		const held = long ? tileAt(page.tiles, x, y) : undefined;
		if (held !== undefined) {
			this.options.onTileLong?.(this.room, held);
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

	/** the room page as it is on the screen */
	private roomView(): RoomPage | undefined {
		const page = this.options.getRoomPage?.(this.room);
		return page && turnTo(page, this.tilePage);
	}

	/** the own page as it is on the screen */
	private ownView(): PageView | undefined {
		const view = this.options.getPage?.(this.ownPage);
		return view?.kind === 'tiles' ? { ...view, page: turnTo(view.page, this.tilePage) } : view;
	}

	/** the tile page the shown floor has instead of a plan; a page that is gone or protected leaves the plan */
	private floorTiles(): { id: string; page: RoomPage } | undefined {
		const floors = this.floors();
		const id = floorPageOf(this.options.floorPages, floors[Math.min(this.floor, floors.length - 1)]);
		const view = id && !this.options.isProtected?.(id) ? this.options.getPage?.(id) : undefined;
		return id && view?.kind === 'tiles' ? { id, page: turnTo(view.page, this.floorTurn) } : undefined;
	}

	/** colors of the panel, and what its display software can do */
	private get theme(): Theme {
		return { ...themeOf(this.options.accent), centered: this.options.isCentered?.() === true };
	}

	/** what the shown floor consists of: its key, what clears the area first and the content */
	private floorContent(): { key: string; clear: string[]; content: string[]; turn: string } {
		const tiles = this.floorTiles();
		if (!tiles) {
			return { key: `plan:${this.floor}`, clear: [], content: this.planMessages(), turn: '' };
		}
		const turn = this.turnKey(tiles.page);
		return {
			key: `plan:${this.floor}:${tiles.id}:${turn}`,
			clear: [CLEAR],
			// the header belongs to the floor plan, the page stands there behind the title
			content: this.tileMessages({ ...tiles.page, turn: undefined }),
			turn: tiles.page.turn ? `${tiles.page.turn.index + 1}/${tiles.page.turn.count}` : '',
		};
	}

	/** the tiles on the screen, of a room, of a tiles page or of a floor */
	private shownTiles(): RoomPage | undefined {
		if (this.page === 'room') {
			return this.roomView();
		}
		if (this.page === 'plan') {
			return this.floorTiles()?.page;
		}
		const view = this.page === 'page' ? this.ownView() : undefined;
		return view?.kind === 'tiles' ? view.page : undefined;
	}

	/**
	 * Tells the pages of a room apart: another page or another number of pages needs the whole screen.
	 *
	 * @param page what is shown
	 */
	private turnKey(page: RoomPage): string {
		return page.turn ? `${page.turn.index}/${page.turn.count}` : '';
	}

	private ownPageKey(view: PageView): string {
		return `page:${this.ownPage}${view.kind === 'tiles' ? `:${this.turnKey(view.page)}` : ''}`;
	}

	/**
	 * Shows the next or the previous tiles, round and round.
	 *
	 * @param step 1 for the next page, -1 for the one before
	 */
	private async turnTilePage(step: number): Promise<void> {
		const turn = this.shownTiles()?.turn;
		if (turn) {
			const next = (turn.index + step + turn.count) % turn.count;
			if (this.page === 'plan') {
				this.floorTurn = next;
			} else {
				this.tilePage = next;
			}
			await this.sendPage();
		}
	}

	private openPage(id: string, from: 'plan' | 'menu'): void {
		this.ownPage = id;
		this.backTo = from;
		this.page = 'page';
		this.tilePage = 0;
		this.shutters = { filter: 0, page: 0 };
		this.networkQr = false;
		this.musicPlayer = 0;
		this.returnTo = undefined;
	}

	/**
	 * Opens a page, a protected one through the keypad.
	 *
	 * @param id page id
	 * @param from where the back arrow leads
	 * @param returnTo where it leads instead, for pages opened from a tile
	 */
	private enterPage(id: string, from: 'plan' | 'menu', returnTo?: Panel['returnTo']): void {
		if (this.options.isProtected?.(id) && !this.unlocked.has(id)) {
			this.pin = { target: id, from, entry: '', returnTo };
			this.page = 'pin';
			return;
		}
		this.openPage(id, from);
		this.returnTo = returnTo;
	}

	private pinView(triesLeft?: number): PinView {
		if (this.options.pinSet?.() === false) {
			return { digits: 0, hint: t(PIN_MISSING) };
		}
		const lockedFor = Math.max(0, this.pinLockedUntil - Date.now());
		return { digits: this.pin?.entry.length ?? 0, hint: pinHint(lockedFor, triesLeft) };
	}

	/**
	 * A tap on the keypad.
	 *
	 * @param x design x
	 * @param y design y
	 */
	private async handlePinTap(x: number, y: number): Promise<void> {
		const tap = pinTapAt(x, y);
		const pin = this.pin;
		if (!tap || !pin) {
			return;
		}
		if (tap.kind === 'back') {
			this.pin = undefined;
			if (pin.action) {
				this.restore(pin.action.back);
			} else {
				// nothing was opened yet: a tile page still knows where it leads back to
				this.page = pin.returnTo?.page ?? pin.from;
			}
			await this.sendPage();
			return;
		}
		if (this.options.pinSet?.() === false) {
			// the hint page instead of the keypad: only the back arrow does something
			return;
		}
		if (Date.now() < this.pinLockedUntil) {
			await this.send([pinStateMessage(this.pinView())]);
			return;
		}
		if (tap.key === 'del') {
			pin.entry = pin.entry.slice(0, -1);
		} else if (tap.key !== 'ok' && pin.entry.length < PIN_LENGTH) {
			pin.entry += tap.key;
		}
		if (tap.key !== 'ok') {
			await this.send([pinStateMessage(this.pinView())]);
			return;
		}
		if (this.options.checkPin?.(pin.entry)) {
			this.pinFails = 0;
			this.pin = undefined;
			if (pin.action) {
				this.restore(pin.action.back);
				pin.action.run();
				await this.sendPage();
				return;
			}
			this.unlocked.add(pin.target);
			this.openPage(pin.target, pin.from);
			this.returnTo = pin.returnTo;
			await this.sendPage();
			return;
		}
		pin.entry = '';
		this.pinFails++;
		if (this.pinFails >= PIN_TRIES) {
			this.pinFails = 0;
			this.pinLockedUntil = Date.now() + PIN_LOCK_MS;
			await this.send([pinStateMessage(this.pinView())]);
			return;
		}
		await this.send([pinStateMessage(this.pinView(PIN_TRIES - this.pinFails))]);
	}

	/** the PIN key that is lit under the finger */
	private litKey: { key: PinKey; since: number; timer: TimerHandle } | undefined;

	/**
	 * Lights up the PIN key the finger is on.
	 *
	 * @param x where the finger is, before the correction
	 * @param y where the finger is, before the correction
	 */
	private lightKey(x: number, y: number): void {
		this.darkenKey();
		if (this.page !== 'pin' || this.sleeping || this.options.pinSet?.() === false) {
			return;
		}
		const shift = this.options.touchShift ?? { x: 0, y: 0 };
		const tap = pinTapAt(x + shift.x + PLAN_LEFT, y + shift.y + PLAN_TOP);
		if (tap?.kind !== 'key') {
			return;
		}
		void this.send(pinKeyMessage(tap.key, true, this.theme));
		this.litKey = {
			key: tap.key,
			since: Date.now(),
			timer: this.timers.setTimeout(() => this.darkenKey(), KEY_LIT_MAX_MS),
		};
	}

	/** The finger was lifted: the key goes dark in a moment. */
	private releaseKey(): void {
		if (this.litKey) {
			this.timers.clearTimeout(this.litKey.timer);
			const left = Math.max(0, this.litKey.since + KEY_LIT_MS - Date.now());
			this.litKey.timer = this.timers.setTimeout(() => this.darkenKey(), left);
		}
	}

	private darkenKey(): void {
		const lit = this.litKey;
		if (lit) {
			this.timers.clearTimeout(lit.timer);
			this.litKey = undefined;
			// the right PIN opened another page meanwhile
			if (this.page === 'pin') {
				void this.send(pinKeyMessage(lit.key, false, this.theme));
			}
		}
	}

	private snapshot(): Snapshot {
		return {
			page: this.page,
			ownPage: this.ownPage,
			backTo: this.backTo,
			room: this.room,
			tilePage: this.tilePage,
			returnTo: this.returnTo,
			detail: this.detail,
			detailFrom: this.detailFrom,
		};
	}

	private restore(from: Snapshot): void {
		this.page = from.page;
		this.ownPage = from.ownPage;
		this.backTo = from.backTo;
		this.room = from.room;
		this.tilePage = from.tilePage;
		this.returnTo = from.returnTo;
		this.detail = from.detail;
		this.detailFrom = from.detailFrom;
	}

	/**
	 * Asks for the PIN before something happens.
	 *
	 * @param title title of the keypad
	 * @param run what happens with the right PIN
	 */
	public async askPin(title: string, run: () => void): Promise<void> {
		this.pin = {
			target: '',
			from: 'plan',
			entry: '',
			returnTo: undefined,
			action: { title, back: this.snapshot(), run },
		};
		this.page = 'pin';
		await this.sendPage();
	}

	/**
	 * Lays a detail page over what is shown.
	 *
	 * @param key which detail
	 */
	public async showDetail(key: string): Promise<void> {
		if (!this.detailPage(key) || (this.page === 'detail' && this.detail === key)) {
			return;
		}
		if (this.page !== 'detail') {
			this.detailFrom = this.snapshot();
		}
		this.detail = key;
		this.page = 'detail';
		await this.sendPage();
	}

	/** Closes the detail page. */
	public async closeDetail(): Promise<void> {
		if (this.page !== 'detail') {
			return;
		}
		const from = this.detailFrom;
		this.detailFrom = undefined;
		this.detail = '';
		if (from) {
			this.restore(from);
		} else {
			this.page = 'plan';
		}
		await this.sendPage();
	}

	/** detail page that is shown, or '' */
	public get shownDetail(): string {
		return this.page === 'detail' ? this.detail : '';
	}

	/** Redraws what changed on the detail page. */
	public async sendDetail(): Promise<void> {
		const page = this.page === 'detail' ? this.detailPage(this.detail) : undefined;
		if (page) {
			await this.sendDrawn(`detail:${this.detail}`, page);
		}
	}

	/**
	 * Content of a detail page; the touch measurement belongs to the panel itself.
	 *
	 * @param key which detail
	 */
	private detailPage(key: string): DrawnPage | undefined {
		return key === TOUCH_DETAIL ? touchTestPage(this.theme, this.touchTaps) : this.options.getDetail?.(key);
	}

	/** Shows five crosses one after the other and then how far the taps were off. */
	public async startTouchTest(): Promise<void> {
		this.touchTaps = [];
		if (this.page === 'detail' && this.detail === TOUCH_DETAIL) {
			await this.sendPage();
			return;
		}
		await this.showDetail(TOUCH_DETAIL);
	}

	/**
	 * A tap on the touch measurement, without correction.
	 *
	 * @param x design x
	 * @param y design y
	 */
	private async touchTestTap(x: number, y: number): Promise<void> {
		if (this.touchTaps.length < TOUCH_TARGETS.length) {
			this.touchTaps.push({ x, y });
			const result = this.touchTaps.length === TOUCH_TARGETS.length ? touchResult(this.touchTaps) : undefined;
			if (result) {
				this.options.log?.debug(
					`Touch measured: taps ${JSON.stringify(this.touchTaps)}, off by x ${result.dx} y ${result.dy}, spread ${result.spread}`,
				);
			}
		} else if (drawnTapAt(this.detailPage(TOUCH_DETAIL)!, x, y)?.action === 'again') {
			this.touchTaps = [];
		}
		await this.sendDetail();
	}

	/**
	 * Tap on a detail page.
	 *
	 * @param x screen x
	 * @param y screen y
	 */
	private async handleDetailTap(x: number, y: number): Promise<void> {
		if (this.detail === TOUCH_DETAIL) {
			if (isBackTap(x, y)) {
				await this.closeDetail();
			} else {
				await this.touchTestTap(x, y);
			}
			return;
		}
		const page = this.options.getDetail?.(this.detail);
		if (!page) {
			return;
		}
		if (isBackTap(x, y)) {
			if (this.detail === NOTICE_DETAIL) {
				this.options.onDetailTap?.(this.detail, { action: 'ok', ratio: 0 });
			} else {
				await this.closeDetail();
			}
			return;
		}
		const tap = drawnTapAt(page, x, y);
		if (tap) {
			this.options.onDetailTap?.(this.detail, tap);
		}
	}

	/**
	 * Redraws a drawn page: the same layout only sends the parts that changed.
	 *
	 * @param key what is shown, with title and chip: those need the whole screen
	 * @param page the page
	 */
	private async sendDrawn(key: string, page: DrawnPage): Promise<void> {
		const full = `${key}:${page.title}:${page.chip}`;
		const content = page.groups.map(group => group.join('\n'));
		const last = this.shown;
		this.shown = { key: full, messages: content };
		if (last?.key === full && last.messages.length === content.length) {
			const changed = repaint(last.messages, content);
			if (changed.length > 0) {
				await this.send(changed);
			}
			return;
		}
		await this.send([drawnHeaderMessage(page), ...page.groups.flat()]);
	}

	/** Forgets the PIN and leaves the page, the lock of the service page. */
	private async lockPages(): Promise<void> {
		this.unlocked.clear();
		await this.goBack();
	}

	/** Leaves an own page with the back arrow. */
	private async goBack(): Promise<void> {
		const target = this.returnTo;
		this.returnTo = undefined;
		this.page = target?.page ?? this.backTo;
		if (target) {
			this.ownPage = target.ownPage;
			this.backTo = target.backTo;
			this.tilePage = target.tilePage;
			this.returnTo = target.returnTo;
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
		const depth = (this.returnTo?.depth ?? 0) + 1;
		const from: ReturnTo = {
			page: this.page,
			ownPage: this.ownPage,
			backTo: this.backTo,
			tilePage: this.tilePage,
			returnTo: this.page === 'page' && depth <= MAX_RETURN_STEPS ? this.returnTo : undefined,
			depth,
		};
		this.enterPage(id, 'plan', from);
		await this.sendPage();
	}

	/** entries of the shown menu page, with a tile each (for hit testing) */
	private menuTiles(): { entries: MenuEntry[]; tiles: PageTile[]; pages: number } {
		const all = this.options.getMenu?.() ?? [];
		const pages = Math.max(1, Math.ceil(all.length / MENU_TILES));
		this.menuPage = Math.min(this.menuPage, pages - 1);
		const entries = all.slice(this.menuPage * MENU_TILES, (this.menuPage + 1) * MENU_TILES);
		const tiles = entries.map(({ page }, slot): PageTile => ({
			type: 'page',
			slot,
			label: page.name.toUpperCase(),
			big: '',
			sub: page.status,
			active: page.attention === 'accent',
			role: 'text',
			buttons: 0,
			page,
		}));
		return { entries, tiles, pages };
	}

	private menuMessages(): string[] {
		const { tiles, pages } = this.menuTiles();
		const theme = this.theme;
		// with more than one page the chip shows where you are and turns the page, like a button
		const chip = pages > 1 ? `${this.menuPage + 1}/${pages}` : '';
		const arrow = symbolGlyph('chevron-right');
		return [
			`rm~hdr~${t('SEITEN')}~${chip}`,
			...(chip && arrow
				? [`dr~t~${MENU_CHIP_ARROW}~16~28~30~${theme.text}~${theme.tile}~${FONT.mdi}~1~${arrow}`]
				: []),
			...this.tileMessages({ title: '', chip: '', tiles }),
		];
	}

	/**
	 * Shows the next or the previous page of the menu, round and round.
	 *
	 * @param step 1 for the next page, -1 for the one before
	 */
	private async turnMenuPage(step: number): Promise<void> {
		const { pages } = this.menuTiles();
		if (pages < 2) {
			return;
		}
		this.menuPage = (this.menuPage + step + pages) % pages;
		await this.sendPage();
	}

	/**
	 * Tap on the menu.
	 *
	 * @param x screen x
	 * @param y screen y
	 */
	private async handleMenuTap(x: number, y: number): Promise<void> {
		const { entries, tiles, pages } = this.menuTiles();
		if (pages > 1 && x >= MENU_CHIP_LEFT && y < 60) {
			await this.turnMenuPage(1);
			return;
		}
		const tap = roomTapAt(tiles, x, y);
		if (tap?.kind === 'back') {
			this.page = 'plan';
			await this.sendPage();
		} else if (tap?.kind === 'tile' && entries[tap.slot] && this.options.getPage?.(entries[tap.slot].id)) {
			this.enterPage(entries[tap.slot].id, 'menu');
			await this.sendPage();
		}
	}

	/**
	 * Tap on an own page.
	 *
	 * @param x screen x
	 * @param y screen y
	 * @param long the finger stayed down
	 */
	private async handleOwnPageTap(x: number, y: number, long: boolean): Promise<void> {
		const view = this.ownView();
		if (!view) {
			return;
		}
		if (view.kind === 'drawn') {
			if (isBackTap(x, y)) {
				await this.goBack();
				return;
			}
			const tap = drawnTapAt(view.page, x, y);
			if (tap) {
				this.options.onPageAction?.(this.ownPage, { kind: 'drawn', ...tap });
			}
			return;
		}
		if (view.kind === 'tiles') {
			if (isTurnTap(view.page, x, y)) {
				await this.turnTilePage(1);
				return;
			}
			const held = long ? tileAt(view.page.tiles, x, y) : undefined;
			if (held !== undefined) {
				this.options.onPageAction?.(this.ownPage, { kind: 'tileLong', slot: held });
				return;
			}
			const tap = roomTapAt(view.page.tiles, x, y);
			if (tap?.kind === 'back') {
				await this.goBack();
			} else if (tap?.kind === 'tile') {
				this.options.onPageAction?.(this.ownPage, { kind: 'tile', slot: tap.slot, part: tap.part });
			}
			return;
		}
		if (view.kind === 'service') {
			const tap = serviceTapAt(x, y);
			if (tap?.kind === 'back') {
				await this.goBack();
			} else if (tap?.kind === 'lock') {
				await this.lockPages();
			} else if (tap?.kind === 'action') {
				this.options.onPageAction?.(this.ownPage, { kind: 'service', action: tap.action });
			}
			return;
		}
		if (view.kind === 'music') {
			const tap = musicTapAt(view.page, x, y);
			if (tap?.kind === 'back') {
				await this.goBack();
			} else if (tap?.kind === 'favorites') {
				this.options.onPageAction?.(this.ownPage, { kind: 'favorites', player: this.musicPlayer });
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
			const held = long ? shutterAt(view.page, this.shutters, x, y) : undefined;
			if (held !== undefined) {
				this.options.onPageAction?.(this.ownPage, { kind: 'shutterLong', index: held });
				return;
			}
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
			if (x < BACK_TAP_WIDTH && y < 60) {
				await this.goBack();
			}
			return;
		}
		if (view.kind === 'boxes') {
			const button = view.page.button;
			if (x < BACK_TAP_WIDTH && y < 60) {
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

	/**
	 * A touch, short or long.
	 *
	 * @param raw where the finger was, before the correction
	 * @param raw.type
	 * @param raw.page
	 * @param raw.x
	 * @param raw.y
	 * @param long the finger stayed down for a second
	 */
	private async handleTouch(raw: { type: 'xy'; page: string; x: number; y: number }, long: boolean): Promise<void> {
		if (this.sleeping) {
			// night without wake time: the panel stays dark
			return;
		}
		// the measurement needs the taps as they come, everything else gets the correction
		const shift = this.page === 'detail' && this.detail === TOUCH_DETAIL ? undefined : this.options.touchShift;
		const event = shift ? { ...raw, x: raw.x + shift.x, y: raw.y + shift.y } : raw;
		if (this.page === 'fireworks') {
			await this.tapFireworks();
		} else if (this.page === 'saver') {
			// any touch ends the screensaver (the same full-screen hotspot sends it)
			await this.leaveSaver();
		} else if (this.page === 'pin' && event.page === ROOM_PAGE_ID) {
			await this.handlePinTap(event.x + PLAN_LEFT, event.y + PLAN_TOP);
		} else if (this.page === 'detail' && event.page === ROOM_PAGE_ID) {
			await this.handleDetailTap(event.x + PLAN_LEFT, event.y + PLAN_TOP);
		} else if (this.page === 'plan' && event.page === PLAN_PAGE_ID) {
			if (long && this.isTitleOfPlan(event.x + PLAN_LEFT, event.y)) {
				this.enterPage(this.options.longPressPage ?? '', 'plan');
				await this.sendPage();
				return;
			}
			await this.handlePlanTap(event.x + PLAN_LEFT - PLAN_ORIGIN, event.y, long);
		} else if (this.page === 'room' && event.page === ROOM_PAGE_ID) {
			await this.handleRoomTap(event.x + PLAN_LEFT, event.y + PLAN_TOP, long);
		} else if (this.page === 'menu' && event.page === ROOM_PAGE_ID) {
			await this.handleMenuTap(event.x + PLAN_LEFT, event.y + PLAN_TOP);
		} else if (this.page === 'page' && event.page === ROOM_PAGE_ID) {
			await this.handleOwnPageTap(event.x + PLAN_LEFT, event.y + PLAN_TOP, long);
		}
	}

	/** Pages where a long press does something of its own: the plan title, tiles, shutters. */
	private longPressCounts(): boolean {
		return this.page === 'plan' || this.page === 'room' || this.page === 'page';
	}

	/** Did the finger stay down for a while? Every lifted finger asks once. */
	private heldLong(): boolean {
		const held = this.pressedAt > 0 ? Date.now() - this.pressedAt : 0;
		this.pressedAt = 0;
		return held >= LONG_PRESS_MS;
	}

	/**
	 * Is this the title of the floor plan, and does a long press on it open a page?
	 *
	 * @param x screen x
	 * @param y y relative to the drawing area, the header is negative
	 */
	private isTitleOfPlan(x: number, y: number): boolean {
		return (
			!!this.options.longPressPage &&
			!!this.options.getPage?.(this.options.longPressPage) &&
			y < 0 &&
			x < TITLE_WIDTH
		);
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
		if (this.page === 'saver' && this.lit) {
			// nobody tapped a second time: dark again
			this.lit = false;
			await this.send([dimMessage(this.saverDim)]);
			return;
		}
		// the fireworks stay until somebody taps
		if (this.page === 'saver' || this.page === 'fireworks') {
			return;
		}
		// the screensaver means nobody is here: protected pages ask again
		this.unlocked.clear();
		this.pin = undefined;
		this.page = 'saver';
		await this.sendPage();
	}

	/**
	 * Shows the fireworks, but not over a notice or the keypad.
	 *
	 * @param fireworks year and text
	 * @returns false if something more important is shown
	 */
	public async showFireworks(fireworks: Fireworks): Promise<boolean> {
		if (this.page === 'detail' || this.page === 'pin') {
			return false;
		}
		this.fireworks = fireworks;
		this.page = 'fireworks';
		await this.sendPage();
		return true;
	}

	/** Ends the fireworks by themselves: nobody is here, so the screensaver follows. */
	public async endFireworks(): Promise<void> {
		if (this.page === 'fireworks') {
			this.page = 'saver';
			await this.sendPage();
		}
	}

	/**
	 * Covers the screensaver with the winter scene, but not at night. The next page ends it.
	 *
	 * @returns false if the screensaver is not shown
	 */
	public async showScene(): Promise<boolean> {
		if (this.page !== 'saver' || this.night) {
			return false;
		}
		this.sceneShown = true;
		await this.send([SCENE_MESSAGE, timeMessage(new Date())]);
		return true;
	}

	/** Brings the screensaver back, unless another page already ended the scene. */
	public async endScene(): Promise<void> {
		if (this.sceneShown) {
			await this.sendPage();
		}
	}

	/** A touch ends the fireworks; at night without wake time the panel goes dark again. */
	private async tapFireworks(): Promise<void> {
		this.options.onFireworksDone?.();
		if (this.night && !((this.options.nightWake ?? 0) > 0)) {
			this.page = 'saver';
		} else {
			this.openStart();
		}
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
		// set before sending: a value that comes in meanwhile only sends what changed, not the whole page again
		this.shown = undefined;
		this.sceneShown = false;
		if (this.page !== 'saver') {
			this.lit = false;
		}
		if (this.page === 'saver') {
			const decoration = this.options.getDecoration?.();
			// the time must come after the page switch, the panel only draws it on the screensaver
			await this.send([
				themeMessage(this.options.accent),
				dimMessage(this.saverDim),
				pageMessage('saver', '', '', SAVER_PAGE_ID),
				...(decoration?.scene ?? []),
				timeMessage(new Date(), decoration?.line),
				...(this.options.getWeather ? weatherMessages(this.options.getWeather()) : []),
			]);
			return;
		}
		if (this.page === 'fireworks' && this.fireworks) {
			// the display draws them on its own until the next page comes
			await this.send([
				themeMessage(this.options.accent),
				dimMessage(this.options.dimActive ?? 100),
				pageMessage('fw', '', '', SAVER_PAGE_ID),
				fireworksMessage(this.fireworks),
			]);
			return;
		}
		if (this.page === 'detail') {
			const page = this.detailPage(this.detail);
			if (page) {
				this.shown = {
					key: `detail:${this.detail}:${page.title}:${page.chip}`,
					messages: page.groups.map(group => group.join('\n')),
				};
				await this.send([
					themeMessage(this.options.accent),
					dimMessage(this.options.dimActive ?? 100),
					timeMessage(new Date()),
					pageMessage('fp', page.title, '', ROOM_PAGE_ID),
					drawnHeaderMessage(page),
					...page.groups.flat(),
				]);
				return;
			}
			this.page = 'plan';
		}
		if (this.page === 'pin') {
			const pinTitle =
				this.pin?.action?.title ?? this.options.getPage?.(this.pin?.target ?? '')?.page.title ?? '';
			if (this.options.pinSet?.() === false) {
				// no keypad that cannot work: a hint that can be read from a distance
				const page = pinMissingPage(this.theme, pinTitle);
				await this.send([
					themeMessage(this.options.accent),
					dimMessage(this.options.dimActive ?? 100),
					timeMessage(new Date()),
					pageMessage('fp', page.title, '', ROOM_PAGE_ID),
					drawnHeaderMessage(page),
					...page.groups.flat(),
				]);
				return;
			}
			await this.send([
				themeMessage(this.options.accent),
				dimMessage(this.options.dimActive ?? 100),
				timeMessage(new Date()),
				pageMessage('fp', pinTitle, '', ROOM_PAGE_ID),
				`rm~hdr~${clean(pinTitle)}~`,
				...pinMessages(this.pinView()),
			]);
			return;
		}
		if (this.page === 'menu') {
			const [header, ...content] = this.menuMessages();
			this.shown = { key: `menu:${this.menuPage}`, messages: content };
			await this.send([
				themeMessage(this.options.accent),
				dimMessage(this.options.dimActive ?? 100),
				timeMessage(new Date()),
				pageMessage('fp', t('SEITEN'), '', ROOM_PAGE_ID),
				header,
				...content,
			]);
			return;
		}
		if (this.page === 'page') {
			const view = this.ownView();
			if (view) {
				this.shown =
					view.kind === 'drawn'
						? {
								key: `page:${this.ownPage}:${view.page.title}:${view.page.chip}`,
								messages: view.page.groups.map(group => group.join('\n')),
							}
						: { key: this.ownPageKey(view), messages: this.ownPageContent(view) };
				await this.send([
					themeMessage(this.options.accent),
					dimMessage(this.options.dimActive ?? 100),
					timeMessage(new Date()),
					pageMessage('fp', view.page.title, '', ROOM_PAGE_ID),
					this.ownPageHeader(view),
					...this.ownPageContent(view),
				]);
				return;
			}
			this.page = 'plan';
		}
		if (this.page === 'room') {
			const page = this.roomView();
			if (page) {
				this.shown = { key: `room:${this.room}:${this.turnKey(page)}`, messages: this.tileMessages(page) };
				await this.send([
					themeMessage(this.options.accent),
					dimMessage(this.options.dimActive ?? 100),
					timeMessage(new Date()),
					pageMessage('fp', page.title, '', ROOM_PAGE_ID),
					roomHeaderMessage(page),
					...this.tileMessages(page),
				]);
				return;
			}
			this.page = 'plan';
		}
		const floors = this.floors();
		this.floor = Math.min(this.floor, floors.length - 1);
		const title = this.options.planTitle ?? 'HAUS';
		const { key, clear, content, turn } = this.floorContent();
		this.shown = { key, messages: content };
		await this.send([
			themeMessage(this.options.accent),
			dimMessage(this.options.dimActive ?? 100),
			timeMessage(new Date()),
			pageMessage('fp', title, '', PLAN_PAGE_ID),
			headerMessage(turn ? titleWithTurn(title, floors.length, turn) : title, floors, this.floor),
			...clear,
			...content,
		]);
	}

	/** Redraws the floor plan (only while it is shown). */
	public async sendRooms(): Promise<void> {
		if (this.page === 'plan' && this.floorTiles()) {
			const { key, clear, content } = this.floorContent();
			if (this.shown?.key !== key) {
				// another number of pages: the header changes too
				await this.sendPage();
				return;
			}
			await this.sendScreen(key, clear, content, true, isTileMessage);
		} else if (this.page === 'plan') {
			// a room starts with the rectangle that carries its name; seams and further rectangles belong to it
			const isFirstRect = (message: string): boolean =>
				message.startsWith('fp~r~') && (message.split('~')[8] ?? '') !== '';
			await this.sendScreen(`plan:${this.floor}`, [], this.planMessages(), true, isFirstRect);
		}
	}

	/** Redraws the tiles of the room page (only while it is shown). */
	public async sendRoomPage(): Promise<void> {
		const page = this.page === 'room' ? this.roomView() : undefined;
		if (page) {
			await this.sendScreen(
				`room:${this.room}:${this.turnKey(page)}`,
				[roomHeaderMessage(page)],
				this.tileMessages(page),
				true,
				isTileMessage,
			);
		}
	}

	private tileMessages(page: RoomPage): string[] {
		return roomContentMessages(page, this.theme);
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
			case 'service':
				return serviceHeaderMessage(view.page);
			case 'drawn':
				return drawnHeaderMessage(view.page);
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
				return this.tileMessages(view.page);
			case 'boxes':
				return boxesMessages(view.page);
			case 'departures':
				return departuresMessages(view.page);
			case 'shutters':
				return shuttersMessages(view.page, this.shutters, this.theme);
			case 'screen':
				return screenMessages(view.page);
			case 'network':
				return networkMessages(view.page, this.networkQr, this.theme);
			case 'music':
				return musicMessages(view.page, this.musicPlayer);
			case 'service':
				return serviceMessages(view.page);
			case 'drawn':
				return view.page.groups.flat();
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
		if (diffable && last && last.key === key && (startsGroup || last.messages.length === content.length)) {
			let changed: string[] | undefined;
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
				const after = groups(content);
				// the same number of messages can be another number of groups: then a row is gone and has to be cleared
				if (before.length === after.length && after.every((group, i) => replaces(before[i], group))) {
					changed = after.flatMap((group, i) =>
						group.join('\n') === before[i].join('\n') ? [] : changedPart(before[i], group, shorten),
					);
					if (changed.some(message => message.startsWith('fp~')) && !changed.includes('fp~done')) {
						changed.push('fp~done');
					}
				}
			} else {
				changed = content.filter((message, i) => message !== last.messages[i] && message !== CLEAR);
			}
			if (changed) {
				if (changed.length > 0) {
					await this.send(changed);
				}
				return;
			}
		}
		await this.send([...prefix, ...content]);
	}

	/** Redraws the content of the shown own page or of the menu. */
	public async sendOwnPage(): Promise<void> {
		if (this.page === 'menu') {
			const [header, ...content] = this.menuMessages();
			await this.sendScreen(`menu:${this.menuPage}`, [header], content, true, isTileMessage);
		} else if (this.page === 'plan' && this.floorTiles()) {
			await this.sendRooms();
		} else if (this.page === 'page') {
			const view = this.ownView();
			if (view?.kind === 'drawn') {
				await this.sendDrawn(`page:${this.ownPage}`, view.page);
			} else if (view) {
				// tiles clear the screen with their header; the lists clear below it themselves
				await this.sendScreen(
					this.ownPageKey(view),
					view.kind === 'tiles' ? [this.ownPageHeader(view)] : [],
					this.ownPageContent(view),
					true,
					view.kind === 'tiles' || view.kind === 'departures' ? isTileMessage : undefined,
					view.kind === 'departures' ? departureChange : undefined,
				);
			}
		}
	}

	/**
	 * Opens an own page by itself (something happened that the page wants to show).
	 *
	 * @param id page id
	 * @param force an alarm: it comes through at night and over everything
	 */
	public async openPageNow(id: string, force = false): Promise<void> {
		if (this.night && this.page === 'saver' && !force) {
			return; // at night a page does not light up the panel
		}
		if (
			(force || this.page === 'plan' || this.page === 'saver') &&
			this.options.getPage?.(id) &&
			(force || !this.options.isProtected?.(id))
		) {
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
		await this.send([timeMessage(new Date(), this.options.getDecoration?.()?.line)]);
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
		const theme = this.theme;
		this.pending.push(...messages.flatMap(message => (message === CLEAR ? clearMessages(theme) : [message])));
		this.sending ??= this.sendPending();
		return this.sending;
	}

	private async sendPending(): Promise<void> {
		const gap = this.options.sendGap ?? SEND_GAP_MS;
		while (this.pending.length > 0) {
			const waitMs = this.lastSent + gap - Date.now();
			if (waitMs > 0) {
				await this.timers.delay(waitMs);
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
