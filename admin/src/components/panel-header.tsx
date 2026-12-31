import React from 'react';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import { ALIGN, FONT, fontFor, headerTitle, type Font } from '../../../src/lib/draw';
import { MAX_FLOORS, tabLeft } from '../../../src/lib/floorplan';
import PanelText from './panel-text';

/**
 * Head of the floor plan the way the panel draws `fp~hdr`: title, floor tabs and the menu button.
 *
 * @param props content
 * @param props.title title on the left
 * @param props.floors names of the floors
 * @param props.active number of the shown floor
 */
export function PlanHeader(props: { title: string; floors: string[]; active: number }): React.JSX.Element {
	const floors = props.floors.slice(0, MAX_FLOORS);
	return (
		<g aria-hidden="true">
			<PanelText
				x={20}
				y={16}
				w={tabLeft(0, Math.max(1, floors.length)) - 28}
				h={32}
				font={FONT.num32}
				fill={DEFAULT_THEME.text}
			>
				{props.title}
			</PanelText>
			{floors.map((name, i) => (
				<React.Fragment key={name}>
					<rect
						x={tabLeft(i, floors.length)}
						y={16}
						width={44}
						height={32}
						rx={6}
						fill={i === props.active ? 'var(--panel-accent)' : DEFAULT_THEME.tile}
					/>
					<PanelText
						x={tabLeft(i, floors.length)}
						y={16}
						w={44}
						h={32}
						font={FONT.body}
						fill={i === props.active ? 'var(--panel-on-accent)' : DEFAULT_THEME.text}
						align={ALIGN.center}
					>
						{name}
					</PanelText>
				</React.Fragment>
			))}
			<rect
				x={416}
				y={16}
				width={44}
				height={32}
				rx={6}
				fill={DEFAULT_THEME.tile}
			/>
			<path
				d="M427 27.5h22M427 32.5h22M427 37.5h22"
				stroke={DEFAULT_THEME.text}
				strokeWidth={3}
			/>
		</g>
	);
}

/**
 * Head of every sub page the way the panel draws `rm~hdr`: back button, title, optional chip on the right.
 * Panel coordinates of the HMI plus the 10 pixels the display is shifted to the left.
 *
 * @param props content
 * @param props.title title of the page
 * @param props.chip text right in the head (date, temperature, page count), empty = none
 * @param props.wide place and text of a chip that is wider than usual
 * @param props.turn page of a room with several pages, e.g. 1/2: a second chip that turns the page
 */
export default function PanelHeader(props: {
	title: string;
	chip?: string;
	turn?: string;
	wide?: { x: number; w: number; font: Font; text: string };
}): React.JSX.Element {
	const { turn, wide } = props;
	const chip = wide?.text ?? props.chip;
	// like the panel: a long title is shortened, with two chips even more
	const title = headerTitle(props.title, turn ? (chip ? 260 : 386) : undefined);
	const [chipX, chipWidth] = turn ? [266, 120] : wide ? [wide.x, wide.w] : [334, 126];
	return (
		<g aria-hidden="true">
			<rect
				x={20}
				y={14}
				width={44}
				height={36}
				rx={11}
				fill={DEFAULT_THEME.tile}
			/>
			<path
				d="M46 24 L39 32 L46 40"
				fill="none"
				stroke={DEFAULT_THEME.muted}
				strokeWidth={2.4}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<PanelText
				x={74}
				y={14}
				w={256}
				h={36}
				font={FONT.num32}
				fill={DEFAULT_THEME.text}
			>
				{title}
			</PanelText>
			{chip && (
				<>
					<rect
						x={chipX}
						y={16}
						width={chipWidth}
						height={30}
						rx={9}
						fill={DEFAULT_THEME.tile}
					/>
					<PanelText
						x={turn ? chipX + 3 : chipX}
						y={16}
						w={turn ? chipWidth - 6 : chipWidth}
						h={30}
						font={turn ? fontFor(chip, chipWidth - 6, [FONT.text, FONT.small]) : (wide?.font ?? FONT.body)}
						fill={DEFAULT_THEME.text}
						align={ALIGN.center}
					>
						{chip}
					</PanelText>
				</>
			)}
			{turn && (
				<>
					<rect
						x={392}
						y={16}
						width={68}
						height={30}
						rx={9}
						fill={DEFAULT_THEME.tileAlt}
					/>
					<PanelText
						x={397}
						y={16}
						w={34}
						h={30}
						font={FONT.text}
						fill={DEFAULT_THEME.text}
						align={ALIGN.center}
					>
						{turn}
					</PanelText>
					<path
						d="M439 25 L445 31 L439 37"
						fill="none"
						stroke="var(--panel-accent)"
						strokeWidth={2.4}
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</>
			)}
		</g>
	);
}
