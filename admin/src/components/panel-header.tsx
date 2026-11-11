import React from 'react';
import { DEFAULT_THEME } from '../../../src/lib/protocol';

/** fonts of the panel as the admin ships them (admin/fonts) */
export const PANEL_FONT = 'Manrope, sans-serif';
export const PANEL_NUMBER_FONT = "'Barlow Condensed', sans-serif";

/**
 * Head of every sub page the way the panel draws `rm~hdr`: back button, title, optional chip on the right.
 * Panel coordinates of the HMI plus the 10 pixels the display is shifted to the left.
 *
 * @param props content
 * @param props.title title of the page
 * @param props.chip text right in the head (date, temperature, page count), empty = none
 */
export default function PanelHeader(props: { title: string; chip?: string }): React.JSX.Element {
	const { title, chip } = props;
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
			<text
				x={74}
				y={32}
				dominantBaseline="central"
				fontSize={32}
				fontWeight={800}
				fontFamily={PANEL_NUMBER_FONT}
				fill={DEFAULT_THEME.text}
			>
				{title}
			</text>
			{chip && (
				<>
					<rect
						x={334}
						y={16}
						width={126}
						height={30}
						rx={9}
						fill={DEFAULT_THEME.tile}
					/>
					<text
						x={397}
						y={31}
						dominantBaseline="central"
						textAnchor="middle"
						fontSize={17}
						fontWeight={700}
						fontFamily={PANEL_FONT}
						fill={DEFAULT_THEME.text}
					>
						{chip}
					</text>
				</>
			)}
		</g>
	);
}
