import React from 'react';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import { FONT, rgb565ToHex, type DrawnPage } from '../../../src/lib/draw';

/** size of the fonts of the panel */
const FONT_SIZE: Record<number, number> = { 0: 24, 1: 32, 2: 96, 3: 48, 4: 22, 5: 17, 6: 24, 7: 28, 8: 28 };
const NUMBER_FONTS: number[] = [FONT.num24, FONT.num32, FONT.num48, FONT.num96];

/**
 * One message of the panel as a picture.
 *
 * @param message the message
 * @param key key of the element
 */
function shape(message: string, key: number): React.JSX.Element | null {
	const [, kind, ...fields] = message.split('~');
	const [a, b, c, d, color] = fields.slice(0, 5).map(Number);
	if (kind === 'f' || kind === 'b') {
		return (
			<rect
				key={key}
				x={a}
				y={b}
				width={c}
				height={d}
				rx={kind === 'b' ? Number(fields[5]) : 0}
				fill={rgb565ToHex(color)}
			/>
		);
	}
	if (kind === 'l') {
		return (
			<line
				key={key}
				x1={a}
				y1={b}
				x2={c}
				y2={d}
				stroke={rgb565ToHex(color)}
			/>
		);
	}
	if (kind !== 't') {
		return null;
	}
	const font = Number(fields[6]);
	const align = Number(fields[7]);
	return (
		<text
			key={key}
			x={align === 0 ? a : align === 1 ? a + c / 2 : a + c}
			y={b + d / 2}
			dominantBaseline="central"
			textAnchor={align === 0 ? 'start' : align === 1 ? 'middle' : 'end'}
			fontSize={FONT_SIZE[font]}
			fontWeight={NUMBER_FONTS.includes(font) ? 800 : 700}
			style={{
				fontFamily:
					font === FONT.mdi
						? "'NSPanel MDI'"
						: NUMBER_FONTS.includes(font)
							? "'Barlow Condensed', sans-serif"
							: 'Manrope, sans-serif',
			}}
			fill={rgb565ToHex(color)}
		>
			{fields.slice(8).join('~')}
		</text>
	);
}

/**
 * A page the adapter draws itself, from the same messages as the panel.
 *
 * @param props content
 * @param props.page the page
 */
export default function DrawnPreview(props: { page: DrawnPage }): React.JSX.Element {
	const { page } = props;
	return (
		<svg
			width={480}
			height={320}
			viewBox="0 0 480 320"
			role="img"
			aria-label={`Vorschau ${page.title}`}
			style={{ background: DEFAULT_THEME.bg, display: 'block', userSelect: 'none' }}
		>
			<rect
				x={16}
				y={14}
				width={44}
				height={36}
				rx={12}
				fill={DEFAULT_THEME.tile}
			/>
			<path
				d="M42 24l-8 8 8 8"
				stroke={DEFAULT_THEME.muted}
				strokeWidth={2.4}
				fill="none"
				strokeLinecap="round"
			/>
			<text
				x={70}
				y={42}
				fontSize={30}
				fontWeight={800}
				fontFamily="'Barlow Condensed', sans-serif"
				letterSpacing={1}
				fill={DEFAULT_THEME.text}
			>
				{page.title}
			</text>
			{page.chip && (
				<text
					x={456}
					y={38}
					fontSize={14}
					fontWeight={700}
					fontFamily="Manrope, sans-serif"
					textAnchor="end"
					fill={DEFAULT_THEME.muted}
				>
					{page.chip}
				</text>
			)}
			{page.groups.flat().map((message, i) => shape(message, i))}
		</svg>
	);
}
