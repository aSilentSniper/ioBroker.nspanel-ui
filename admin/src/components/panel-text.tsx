import React from 'react';
import { ALIGN, FONT, textWidth, wrapWidth, type Font } from '../../../src/lib/draw';
import { plainText } from '../../../src/lib/protocol';

const NUMBER_FAMILY = "'Barlow Condensed', sans-serif";
const TEXT_FAMILY = 'Manrope, sans-serif';
const SYMBOL_FAMILY = "'NSPanel MDI'";

/**
 * Fonts of the panel in the browser. Their names count the line height in pixels, the letters are smaller: these
 * sizes give the letter widths of the real fonts (src/lib/font-widths.ts).
 */
const FONTS: Record<Font, { size: number; family: string; line: number }> = {
	[FONT.body]: { size: 17.7, family: TEXT_FAMILY, line: 24 },
	[FONT.text]: { size: 16.5, family: TEXT_FAMILY, line: 22 },
	[FONT.small]: { size: 12.7, family: TEXT_FAMILY, line: 17 },
	[FONT.num24]: { size: 20.3, family: NUMBER_FAMILY, line: 24 },
	[FONT.num32]: { size: 20.3, family: NUMBER_FAMILY, line: 24 },
	[FONT.num48]: { size: 40.2, family: NUMBER_FAMILY, line: 48 },
	[FONT.num96]: { size: 80.7, family: NUMBER_FAMILY, line: 96 },
	[FONT.symbol]: { size: 28, family: SYMBOL_FAMILY, line: 32 },
	[FONT.mdi]: { size: 28, family: SYMBOL_FAMILY, line: 32 },
};

interface Props {
	/** field of the text in design coordinates, like the panel gets it */
	x: number;
	y: number;
	w: number;
	h: number;
	font: Font;
	fill: string;
	/** 0 left, 1 center, 2 right */
	align?: number;
	/** more than one line: broken between words from the top of the field */
	lines?: number;
	children: string;
}

/**
 * What the panel shows of a text: letters that do not fit into the field are missing.
 *
 * @param text the text
 * @param width room in pixels
 * @param font font of the panel
 */
function visible(text: string, width: number, font: Font): string {
	let end = text.length;
	while (end > 1 && textWidth(text.slice(0, end), font) > width) {
		end--;
	}
	return text.slice(0, end);
}

/**
 * A text of a preview, as large and as wide as on the panel and cut off at the same letter.
 *
 * @param props field, font and text
 */
export default function PanelText(props: Props): React.JSX.Element {
	const { x, y, w, h, font, fill, align = ALIGN.left } = props;
	const { size, family, line } = FONTS[font];
	const symbol = family === SYMBOL_FAMILY;
	const text = plainText(props.children);
	const rows = props.lines ? wrapWidth(text, w, font, props.lines) : [text];
	return (
		<>
			{rows.map((entry, i) => {
				const shown = symbol ? entry : visible(entry, w, font);
				return (
					<text
						key={i}
						x={align === ALIGN.left ? x : align === ALIGN.center ? x + w / 2 : x + w}
						y={props.lines ? y + i * line + line / 2 : y + h / 2}
						dominantBaseline="central"
						textAnchor={align === ALIGN.left ? 'start' : align === ALIGN.center ? 'middle' : 'end'}
						fontSize={size}
						fontWeight={symbol ? undefined : 800}
						// a style: the class of an outer element must not win over it
						style={{ fontFamily: family, pointerEvents: 'none', whiteSpace: 'pre' }}
						textLength={symbol || shown.length < 2 ? undefined : textWidth(shown, font)}
						lengthAdjust="spacingAndGlyphs"
						fill={fill}
					>
						{shown}
					</text>
				);
			})}
		</>
	);
}
