/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
// Pages the adapter draws itself: the panel only knows a few shapes (dr~...), so new pages need no new display software.
import type { Rect } from './floorplan';
import { FONT_WIDTHS } from './font-widths';
import { clean, DEFAULT_THEME, hexToRgb565, onAccentColor, plainText, BACK_TAP_WIDTH } from './protocol';

export type StateValue = string | number | boolean | null;
export type Getter = (id: string) => StateValue | undefined;
export interface Write {
	id: string;
	value: StateValue;
}

/** fonts of the panel */
export const FONT = { small: 5, text: 4, body: 0, num24: 6, num32: 1, num48: 3, num96: 2, symbol: 7, mdi: 8 } as const;
export type Font = (typeof FONT)[keyof typeof FONT];

/** average width of a letter, for the length hints and for letters a font does not have */
const LETTER_WIDTH: Record<number, number> = { 0: 12, 1: 13, 2: 38, 3: 20, 4: 11, 5: 9, 6: 10, 7: 32, 8: 32 };

export const ALIGN = { left: 0, center: 1, right: 2 } as const;

/** design coordinates of the safe area below the header */
export const AREA = { left: 20, top: 64, width: 440, bottom: 304 } as const;
/** smallest area a finger hits reliably, in pixels */
export const MIN_TARGET = 44;
/** room of the title in the header (HMI: x 64, 256 wide) */
export const HEADER_TITLE = { left: 74, end: 330 } as const;
const HEADER_BOTTOM = 60;
const BACK_WIDTH = BACK_TAP_WIDTH;

export const ALARM_RED = '#D92D20';

export interface Theme {
	bg: number;
	tile: number;
	tileAlt: number;
	text: number;
	muted: number;
	accent: number;
	onAccent: number;
	ok: number;
	warn: number;
	info: number;
	/** an alarm stays red, whatever the accent color is */
	alarm: number;
	/** display software from HMI_CENTERED on: symbols in the middle, round PIN keys */
	centered?: boolean;
}

/**
 * Colors as numbers of the panel.
 *
 * @param accent accent color like "#FF6B2C"
 */
export function themeOf(accent: string = DEFAULT_THEME.accent): Theme {
	return {
		bg: hexToRgb565(DEFAULT_THEME.bg),
		tile: hexToRgb565(DEFAULT_THEME.tile),
		tileAlt: hexToRgb565(DEFAULT_THEME.tileAlt),
		text: hexToRgb565(DEFAULT_THEME.text),
		muted: hexToRgb565(DEFAULT_THEME.muted),
		accent: hexToRgb565(accent),
		onAccent: hexToRgb565(onAccentColor(accent)),
		ok: hexToRgb565(DEFAULT_THEME.ok),
		warn: hexToRgb565(DEFAULT_THEME.warn),
		info: hexToRgb565(DEFAULT_THEME.info),
		alarm: hexToRgb565(ALARM_RED),
	};
}

/** a place on the screen that does something; on a slider the position counts */
export interface Hit {
	rect: Rect;
	action: string;
}

export interface DrawnPage {
	title: string;
	chip: string;
	/** messages by part of the screen: a change redraws only the part it is in */
	groups: string[][];
	hits: Hit[];
}

export interface DrawnTap {
	action: string;
	/** how far along the place the finger was, 0..1 */
	ratio: number;
}

interface TextStyle {
	font?: Font;
	color?: number;
	bg?: number;
	align?: number;
}

/**
 * About how many letters fit into a width, for the length hints in the admin.
 *
 * @param width room in pixels
 * @param font font of the panel
 */
export function lettersFor(width: number, font: Font): number {
	return Math.max(1, Math.floor(width / LETTER_WIDTH[font]));
}

/**
 * Shortens a text to what fits.
 *
 * @param text the text
 * @param width room in pixels
 * @param font font of the panel
 */
export function fit(text: string, width: number, font: Font): string {
	// measure what the panel gets: "…" becomes "..." only later, in sendPayload
	const plain = plainText(text);
	if (textWidth(plain, font) <= width) {
		return plain;
	}
	let end = plain.length - 1;
	while (end > 1 && textWidth(`${plain.slice(0, end).trimEnd()}.`, font) > width) {
		end--;
	}
	return `${plain.slice(0, Math.max(1, end)).trimEnd()}.`;
}

/**
 * The biggest font a text fits in without being shortened.
 *
 * @param text the text
 * @param width room in pixels
 * @param fonts fonts from big to small
 * @returns the font, the last one if the text is too long for all
 */
export function fontFor(text: string, width: number, fonts: readonly Font[]): Font {
	return fonts.find(font => textWidth(text, font) <= width) ?? fonts[fonts.length - 1];
}

/**
 * Width of a text on the panel, from the letter widths of its fonts.
 *
 * @param text the text
 * @param font font number
 */
export function textWidth(text: string, font: Font): number {
	const widths = FONT_WIDTHS[font];
	return [...plainText(text)].reduce(
		(sum, letter) => sum + (widths?.[letter.charCodeAt(0) - 32] || LETTER_WIDTH[font]),
		0,
	);
}

/**
 * Breaks a text into lines.
 *
 * @param text the text
 * @param letters letters per line
 * @param lines most lines
 */
export function wrap(text: string, letters: number, lines: number): string[] {
	const result: string[] = [];
	for (const word of text.split(/\s+/).filter(part => part !== '')) {
		const last = result[result.length - 1];
		if (last !== undefined && `${last} ${word}`.length <= letters) {
			result[result.length - 1] = `${last} ${word}`;
		} else {
			result.push(word.slice(0, letters));
		}
	}
	return result.slice(0, lines);
}

/**
 * Breaks a text into lines by its real width, like the panel does.
 *
 * @param text the text
 * @param width room in pixels
 * @param font font of the panel
 * @param lines most lines
 */
export function wrapWidth(text: string, width: number, font: Font, lines: number): string[] {
	const result: string[] = [];
	for (const word of text.split(' ')) {
		const last = result[result.length - 1];
		if (last !== undefined && textWidth(`${last} ${word}`, font) <= width) {
			result[result.length - 1] = `${last} ${word}`;
		} else {
			result.push(word);
		}
	}
	return result.slice(0, lines);
}

/**
 * Number from a datapoint.
 *
 * @param value its value
 */
export function numberOf(value: StateValue | undefined): number | undefined {
	const parsed = typeof value === 'string' && value !== '' ? Number(value) : value;
	return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Keeps a number in range.
 *
 * @param value the number
 * @param low smallest
 * @param high biggest
 */
export function clamp(value: number, low: number, high: number): number {
	return Math.min(high, Math.max(low, value));
}

/** collects what a page draws and where it can be touched */
export class Canvas {
	private readonly groups: string[][] = [[]];
	private readonly hits: Hit[] = [];

	public constructor(public readonly theme: Theme) {}

	/** What follows is redrawn on its own when it changes; it has to draw its own background. */
	public part(): this {
		if (this.groups[this.groups.length - 1].length > 0) {
			this.groups.push([]);
		}
		return this;
	}

	private add(message: string): this {
		this.groups[this.groups.length - 1].push(message);
		return this;
	}

	public fill(x: number, y: number, w: number, h: number, color: number): this {
		return this.add(`dr~f~${x}~${y}~${w}~${h}~${color}`);
	}

	public box(x: number, y: number, w: number, h: number, color = this.theme.tile, radius = 14): this {
		return this.add(`dr~b~${x}~${y}~${w}~${h}~${color}~${radius}`);
	}

	public line(x1: number, y1: number, x2: number, y2: number, color: number): this {
		return this.add(`dr~l~${x1}~${y1}~${x2}~${y2}~${color}`);
	}

	/**
	 * A picture of the display software, only from HMI_CENTERED on. It has no background of its own: draw one first.
	 *
	 * @param x left
	 * @param y top
	 * @param id number of the picture
	 */
	public picture(x: number, y: number, id: number): this {
		return this.add(`dr~p~${x}~${y}~${id}~0~0`);
	}

	public text(x: number, y: number, w: number, h: number, text: string, style: TextStyle = {}): this {
		const font = style.font ?? FONT.text;
		const color = style.color ?? this.theme.text;
		const bg = style.bg ?? this.theme.tile;
		return this.add(
			`dr~t~${x}~${y}~${w}~${h}~${color}~${bg}~${font}~${style.align ?? 0}~${clean(fit(text, w, font))}`,
		);
	}

	public hit(x: number, y: number, w: number, h: number, action: string): this {
		this.hits.push({ rect: [x, y, w, h], action });
		return this;
	}

	/**
	 * A button, in the accent color while it is on.
	 *
	 * @param x left
	 * @param y top
	 * @param w width
	 * @param h height
	 * @param label text
	 * @param action what a tap does
	 * @param on drawn in the accent color
	 * @param font font of the text
	 */
	public button(
		x: number,
		y: number,
		w: number,
		h: number,
		label: string,
		action: string,
		on = false,
		font: Font = FONT.num24,
	): this {
		const color = on ? this.theme.accent : this.theme.tileAlt;
		this.box(x, y, w, h, color, 10);
		this.text(x + 4, y + 4, w - 8, h - 8, label, {
			font,
			color: on ? this.theme.onAccent : this.theme.text,
			bg: color,
			align: ALIGN.center,
		});
		// fingers need 44 x 44 pixels: smaller buttons hit a little beyond their edge
		const growX = Math.max(0, MIN_TARGET - w);
		const growY = Math.max(0, MIN_TARGET - h);
		return this.hit(x - Math.floor(growX / 2), y - Math.floor(growY / 2), w + growX, h + growY, action);
	}

	/**
	 * A bar filled up to a position; a tap sets it.
	 *
	 * @param x left
	 * @param y top
	 * @param w width
	 * @param h height
	 * @param ratio position 0..1
	 * @param action what a tap does
	 * @param color filled part
	 */
	public bar(x: number, y: number, w: number, h: number, ratio: number, action: string, color?: number): this {
		const filled = Math.round(w * clamp(ratio, 0, 1));
		if (filled > 0) {
			this.fill(x, y, filled, h, color ?? this.theme.accent);
		}
		if (filled < w) {
			this.fill(x + filled, y, w - filled, h, this.theme.tileAlt);
		}
		return this.hit(x, y - 8, w, h + 16, action);
	}

	/**
	 * Color steps next to each other, for color and color temperature. They never change, so they get their own part.
	 *
	 * @param x left
	 * @param y top
	 * @param w width
	 * @param h height
	 * @param colors colors from left to right
	 * @param action what a tap does
	 */
	public steps(x: number, y: number, w: number, h: number, colors: number[], action: string): this {
		colors.forEach((color, i) => {
			const left = Math.round((w * i) / colors.length);
			const right = Math.round((w * (i + 1)) / colors.length);
			this.fill(x + left, y, right - left, h, color);
		});
		return this.hit(x, y - 8, w, h + 16, action);
	}

	public build(title: string, chip = ''): DrawnPage {
		return {
			title: title.toUpperCase(),
			chip,
			groups: this.groups.filter(group => group.length > 0),
			hits: this.hits,
		};
	}
}

/**
 * Title in the header, shortened to its room before the chip.
 *
 * @param title the title
 * @param end left edge of what follows it
 */
export function headerTitle(title: string, end: number = HEADER_TITLE.end): string {
	return fit(title, end - HEADER_TITLE.left, FONT.num32);
}

/**
 * Header of a drawn page, it clears the screen.
 *
 * @param page the page
 */
export function drawnHeaderMessage(page: DrawnPage): string {
	return `rm~hdr~${clean(headerTitle(page.title))}~${clean(page.chip)}`;
}

/**
 * Is it the back arrow of a drawn page?
 *
 * @param x design x
 * @param y design y
 */
export function isBackTap(x: number, y: number): boolean {
	return x < BACK_WIDTH && y < HEADER_BOTTOM;
}

/**
 * What a tap on a drawn page hits; later places lie on top of earlier ones.
 *
 * @param page the page
 * @param x design x
 * @param y design y
 */
export function drawnTapAt(page: DrawnPage, x: number, y: number): DrawnTap | undefined {
	for (let i = page.hits.length - 1; i >= 0; i--) {
		const [left, top, width, height] = page.hits[i].rect;
		if (x >= left && x < left + width && y >= top && y < top + height) {
			return { action: page.hits[i].action, ratio: clamp((x - left) / Math.max(1, width - 1), 0, 1) };
		}
	}
	return undefined;
}

/**
 * RGB565 back to "#rrggbb", for the preview in the admin.
 *
 * @param value 16 bit color
 */
export function rgb565ToHex(value: number): string {
	const r = Math.round(((value >> 11) & 31) * (255 / 31));
	const g = Math.round(((value >> 5) & 63) * (255 / 63));
	const b = Math.round((value & 31) * (255 / 31));
	return `#${[r, g, b].map(part => part.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Color from hue, for the color bar.
 *
 * @param hue 0..360
 * @returns "#rrggbb"
 */
export function hueToHex(hue: number): string {
	const part = ((hue % 360) + 360) % 360;
	const channel = (shift: number): number => {
		const k = (shift + part / 60) % 6;
		return Math.round(255 * (1 - clamp(Math.min(k, 4 - k), 0, 1)));
	};
	return `#${[channel(5), channel(3), channel(1)].map(value => value.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Hue of a color.
 *
 * @param hex "#rrggbb"
 * @returns 0..360, undefined without a usable color
 */
export function hexToHue(hex: string): number | undefined {
	const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
	if (!match) {
		return undefined;
	}
	const [r, g, b] = match.slice(1).map(part => parseInt(part, 16));
	const high = Math.max(r, g, b);
	const span = high - Math.min(r, g, b);
	if (span === 0) {
		return 0;
	}
	const sector = high === r ? ((g - b) / span + 6) % 6 : high === g ? (b - r) / span + 2 : (r - g) / span + 4;
	return Math.round(sector * 60);
}
