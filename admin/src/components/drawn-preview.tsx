import { t } from '../../../src/lib/i18n';
import React from 'react';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import { rgb565ToHex, type DrawnPage, type Font } from '../../../src/lib/draw';
import PanelHeader from './panel-header';
import PanelText from './panel-text';

/** all pictures a page can show have this size: the cars */
const PICTURE_SIZE = { w: 112, h: 232 } as const;

/**
 * One message of the panel as a picture.
 *
 * @param message the message
 * @param key key of the element
 */
export function shape(message: string, key: number): React.JSX.Element | null {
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
	if (kind === 'p') {
		// the pictures of the display software, named after their numbers
		return (
			<image
				key={key}
				x={a}
				y={b}
				width={PICTURE_SIZE.w}
				height={PICTURE_SIZE.h}
				href={`cars/${c}.png`}
			/>
		);
	}
	if (kind !== 't') {
		return null;
	}
	const font = Number(fields[6]) as Font;
	return (
		<PanelText
			key={key}
			x={a}
			y={b}
			w={c}
			h={d}
			font={font}
			align={Number(fields[7])}
			fill={rgb565ToHex(color)}
		>
			{fields.slice(8).join('~')}
		</PanelText>
	);
}

/**
 * A page the adapter draws itself, from the same messages as the panel.
 *
 * @param props content
 * @param props.page the page
 * @param props.children drawn on top
 */
export default function DrawnPreview(props: { page: DrawnPage; children?: React.ReactNode }): React.JSX.Element {
	const { page } = props;
	return (
		<svg
			width={480}
			height={320}
			viewBox="0 0 480 320"
			role="img"
			aria-label={t('Vorschau %s', page.title)}
			style={{ background: DEFAULT_THEME.bg, display: 'block', userSelect: 'none' }}
		>
			<PanelHeader
				title={page.title}
				chip={page.chip}
			/>
			{page.groups.flat().map((message, i) => shape(message, i))}
			{props.children}
		</svg>
	);
}
