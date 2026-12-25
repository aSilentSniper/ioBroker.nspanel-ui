import React from 'react';
import { ALIGN, FONT } from '../../../src/lib/draw';
import { t } from '../../../src/lib/i18n';
import type { Box, BoxesPage } from '../../../src/lib/powerpage';
import { DEFAULT_THEME, INK_ON_COLOR } from '../../../src/lib/protocol';
import PanelHeader from './panel-header';
import PanelText from './panel-text';

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)' };

function roleColor(role: number): { fill: string; ink: string } {
	const fills = [C.accent, C.ok, C.warn, C.info, C.tile];
	return {
		fill: fills[role] ?? C.accent,
		ink: role === 4 ? C.text : role === 0 ? 'var(--panel-on-accent)' : INK_ON_COLOR,
	};
}

function BoxShape(props: { box: Box }): React.JSX.Element {
	const { box } = props;
	if (box.kind === 'hero') {
		const { fill, ink } = roleColor(box.role);
		return (
			<g>
				<rect
					x={box.x}
					y={box.y}
					width={box.w}
					height={box.h}
					rx={16}
					fill={fill}
				/>
				<PanelText
					x={box.x + 14}
					y={box.y + 10}
					w={box.w - 28}
					h={26}
					font={FONT.num24}
					fill={ink}
				>
					{box.label}
				</PanelText>
				<PanelText
					x={box.x + 14}
					y={box.y + box.h - 100}
					w={box.w - 28}
					h={96}
					font={FONT.num96}
					fill={ink}
				>
					{box.value}
				</PanelText>
				<PanelText
					x={box.x + box.w - 14 - (box.unit.length * 18 + 6)}
					y={box.y + box.h - 44}
					w={box.unit.length * 18 + 6}
					h={32}
					font={FONT.num32}
					fill={ink}
					align={ALIGN.right}
				>
					{box.unit}
				</PanelText>
			</g>
		);
	}
	if (box.kind === 'card') {
		return (
			<g>
				<rect
					x={box.x}
					y={box.y}
					width={box.w}
					height={box.h}
					rx={16}
					fill={C.tile}
				/>
				<PanelText
					x={box.x + 14}
					y={box.y + 8}
					w={box.w - 28}
					h={20}
					font={FONT.small}
					fill={C.muted}
				>
					{box.label}
				</PanelText>
				<PanelText
					x={box.x + 14}
					y={box.y + 30}
					w={box.w - 28}
					h={36}
					font={FONT.num32}
					fill={C.text}
				>
					{box.value}
				</PanelText>
			</g>
		);
	}
	if (box.kind === 'row') {
		return (
			<g>
				<PanelText
					x={box.x}
					y={box.y}
					w={box.w / 2}
					h={20}
					font={FONT.small}
					fill={C.muted}
				>
					{box.label}
				</PanelText>
				<PanelText
					x={box.x + box.w / 2}
					y={box.y}
					w={box.w / 2}
					h={20}
					font={FONT.small}
					fill={C.text}
					align={ALIGN.right}
				>
					{box.text}
				</PanelText>
				<rect
					x={box.x}
					y={box.y + 24}
					width={box.w}
					height={6}
					rx={3}
					fill={C.tileAlt}
				/>
				<rect
					x={box.x}
					y={box.y + 24}
					width={(box.w * box.percent) / 100}
					height={6}
					rx={3}
					fill={C.text}
				/>
			</g>
		);
	}
	const { fill, ink } = roleColor(box.role);
	return (
		<g>
			<rect
				x={box.x}
				y={box.y}
				width={box.w}
				height={box.h}
				rx={16}
				fill={fill}
			/>
			<PanelText
				x={box.x + 14}
				y={box.y + (box.h - 32) / 2}
				w={box.w - 28}
				h={32}
				font={FONT.num32}
				fill={ink}
				align={ALIGN.center}
			>
				{box.label}
			</PanelText>
		</g>
	);
}

/** area of the chip in the header */
const CHIP_AREA = { x: 334, y: 16, w: 126, h: 30 };

/**
 * The page as on the panel (480 x 320): elements are clicked to configure them.
 *
 * @param props
 * @param props.page what the panel shows
 * @param props.elements element of each box
 * @param props.selected selected element
 * @param props.configured is the element set up (otherwise it is drawn dim)
 * @param props.onSelect click handler
 * @param props.chip element of the chip in the header
 */
export default function BoxesPreview<Element extends string>(props: {
	page: BoxesPage;
	elements: Element[];
	selected: Element | undefined;
	configured: (element: Element) => boolean;
	onSelect?: (element: Element) => void;
	/** element of the chip in the header */
	chip?: Element;
}): React.JSX.Element {
	const { page, elements, selected, configured, onSelect, chip } = props;
	// the frame of the selected element: the phase card for the bars, else the box itself
	const frameIndex = elements.findIndex(element => element === selected);
	const frameBox = frameIndex >= 0 ? page.boxes[frameIndex] : undefined;
	const frame =
		selected !== undefined && selected === chip
			? CHIP_AREA
			: frameBox && frameBox.kind !== 'row'
				? { x: frameBox.x, y: frameBox.y, w: frameBox.w, h: frameBox.h }
				: undefined;
	return (
		<svg
			viewBox="0 0 480 320"
			width={480}
			height={320}
			role="img"
			aria-label={t('Vorschau %s', page.title)}
			style={{ background: C.bg, display: 'block', fontFamily: 'Manrope, sans-serif', userSelect: 'none' }}
		>
			<PanelHeader
				title={page.title}
				chip={page.chip}
			/>
			{page.chip && chip && (
				<g
					style={{ cursor: 'pointer' }}
					onClick={() => onSelect?.(chip)}
				>
					<rect
						x={CHIP_AREA.x}
						y={CHIP_AREA.y}
						width={CHIP_AREA.w}
						height={CHIP_AREA.h}
						fill={C.bg}
						// dim like the other elements without a datapoint
						opacity={configured(chip) ? 0 : 0.6}
						pointerEvents="all"
					/>
				</g>
			)}
			{page.boxes.map((box, i) => {
				const element = elements[i];
				return (
					<g
						key={i}
						style={{ cursor: 'pointer' }}
						opacity={configured(element) ? 1 : 0.4}
						onClick={() => onSelect?.(element)}
					>
						<BoxShape box={box} />
					</g>
				);
			})}
			{frame && (
				<rect
					x={frame.x - 2}
					y={frame.y - 2}
					width={frame.w + 4}
					height={frame.h + 4}
					rx={18}
					fill="none"
					stroke="var(--select)"
					strokeWidth={3}
					style={{ pointerEvents: 'none' }}
				/>
			)}
		</svg>
	);
}
