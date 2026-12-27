import React, { useLayoutEffect, useRef, useState } from 'react';
import { t } from '../../../src/lib/i18n';
import type { DrawnPage } from '../../../src/lib/draw';
import DrawnPreview from './drawn-preview';
import PreviewFrame from './preview-frame';

/** a part of the page that opens its settings */
export interface Region {
	key: string;
	/** names the part and heads its settings */
	label: string;
	/** place on the panel: left, top, width, height */
	rect: [number, number, number, number];
	/** nothing there yet: a dashed frame with this text */
	empty?: string;
	/** a click does this instead of opening settings */
	run?: () => void;
	settings?: React.ReactNode;
}

const GAP = 10;
/** parts higher than this have their settings beside them, the others below */
const TALL = 160;

/**
 * Preview of a page that is edited in the picture: a click on a part opens its settings right there.
 *
 * @param props content
 * @param props.page the page as the panel shows it
 * @param props.regions parts to click, later ones lie on top
 * @param props.open key of the part whose settings are open
 * @param props.onOpen opens a part, undefined closes
 */
export default function PictureEditor(props: {
	page: DrawnPage;
	regions: Region[];
	open: string | undefined;
	onOpen: (key: string | undefined) => void;
}): React.JSX.Element {
	const { regions, open, onOpen } = props;
	const frame = useRef<HTMLDivElement>(null);
	const box = useRef<HTMLDivElement>(null);
	const [place, setPlace] = useState({ left: 0, top: 0, room: 0 });
	const region = regions.find(entry => entry.key === open && entry.settings);

	// runs after every change: the settings can grow, the window can change its size
	const arrange = (): void => {
		const part = frame.current?.querySelector(`[data-region="${open}"] rect`)?.getBoundingClientRect();
		const outer = frame.current?.getBoundingClientRect();
		if (!region || !part || !outer || !box.current) {
			return;
		}
		const right = part.right - outer.left + GAP;
		const beside = region.rect[3] > TALL && right + box.current.offsetWidth <= outer.width;
		const left = beside ? right : part.left - outer.left;
		const top = (beside ? part.top : part.bottom + GAP) - outer.top;
		const next = {
			left: Math.round(Math.max(0, Math.min(left, outer.width - box.current.offsetWidth))),
			top: Math.round(top),
			room: Math.round(top + box.current.offsetHeight + GAP),
		};
		if (next.left !== place.left || next.top !== place.top || next.room !== place.room) {
			setPlace(next);
		}
	};
	useLayoutEffect(arrange);
	useLayoutEffect(() => {
		window.addEventListener('resize', arrange);
		return () => window.removeEventListener('resize', arrange);
	});

	// the keyboard goes on in the settings, Escape closes them
	useLayoutEffect(() => box.current?.focus({ preventScroll: true }), [region?.key]);

	const close = (): void => {
		const back = frame.current?.querySelector<SVGElement>(`[data-region="${open}"]`);
		onOpen(undefined);
		back?.focus();
	};
	const activate = (entry: Region): void => {
		if (entry.run) {
			entry.run();
		} else {
			onOpen(entry.key === open ? undefined : entry.key);
		}
	};

	return (
		<div
			ref={frame}
			className="ns-picture"
			style={{ minHeight: region ? place.room : undefined }}
			onClick={e => {
				// beside the parts and the settings
				if (!(e.target as Element).closest('.ns-region, .ns-bubble, .ns-modal-back')) {
					onOpen(undefined);
				}
			}}
		>
			<PreviewFrame>
				<DrawnPreview page={props.page}>
					{regions.map(entry => {
						const [x, y, w, h] = entry.rect;
						return (
							<g
								key={entry.key}
								data-region={entry.key}
								className={`ns-region${entry.key === open ? ' on' : ''}${entry.empty ? ' empty' : ''}`}
								role="button"
								tabIndex={0}
								aria-label={entry.label}
								aria-expanded={entry.run ? undefined : entry.key === open}
								onClick={() => activate(entry)}
								onKeyDown={e => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										activate(entry);
									}
								}}
							>
								<title>{entry.label}</title>
								<rect
									x={x}
									y={y}
									width={w}
									height={h}
									rx={Math.min(14, h / 2)}
								/>
								{entry.empty && (
									<text
										x={x + w / 2}
										y={y + h / 2 + 5}
										textAnchor="middle"
									>
										{entry.empty}
									</text>
								)}
							</g>
						);
					})}
				</DrawnPreview>
			</PreviewFrame>
			{region && (
				<div
					key={region.key}
					ref={box}
					className="ns-bubble"
					role="dialog"
					tabIndex={-1}
					aria-label={region.label}
					style={{ left: place.left, top: place.top }}
					onKeyDown={e => {
						if (e.key === 'Escape') {
							close();
						}
					}}
				>
					<div className="ns-bubble-head">
						<b>{region.label}</b>
						<button
							type="button"
							className="ns-btn"
							title={t('Schließen')}
							aria-label={t('Schließen')}
							onClick={close}
						>
							✕
						</button>
					</div>
					{region.settings}
				</div>
			)}
		</div>
	);
}
