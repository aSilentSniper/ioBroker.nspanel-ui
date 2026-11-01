import React, { useState } from 'react';
import type { PageConfig, ShutterConfig } from '../../../src/lib/pages';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import {
	buildShuttersPage,
	DIRECTION,
	MAX_SHUTTER_GROUPS,
	shownShutters,
	type ShuttersPage,
} from '../../../src/lib/shutterpage';
import { useConfirm } from './confirm';

interface Props {
	page: PageConfig;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)', onAccent: 'var(--panel-on-accent)' };
const ROLE_COLORS = [C.text, C.info, C.muted, C.accent];
const TILE_WIDTH = 216;
const TILE_HEIGHT = 83;

/**
 * a button with an arrow or a stop square
 *
 * @param props
 * @param props.x
 * @param props.y
 * @param props.w
 * @param props.h
 * @param props.shape
 * @param props.active
 */
function Button(props: {
	x: number;
	y: number;
	w: number;
	h: number;
	shape: 'up' | 'down' | 'stop';
	active?: boolean;
}): React.JSX.Element {
	const { x, y, w, h, shape, active } = props;
	const [cx, cy] = [x + w / 2, y + h / 2];
	const ink = active ? C.onAccent : C.text;
	return (
		<g>
			<rect
				x={x}
				y={y}
				width={w}
				height={h}
				rx={8}
				fill={active ? C.accent : C.tileAlt}
			/>
			{shape === 'stop' ? (
				<rect
					x={cx - 6}
					y={cy - 6}
					width={12}
					height={12}
					fill={ink}
				/>
			) : (
				<path
					d={
						shape === 'up'
							? `M${cx - 8} ${cy + 4}L${cx} ${cy - 4}L${cx + 8} ${cy + 4}`
							: `M${cx - 8} ${cy - 4}L${cx} ${cy + 4}L${cx + 8} ${cy - 4}`
					}
					fill="none"
					stroke={ink}
					strokeWidth={2.4}
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			)}
		</g>
	);
}

/**
 * The page in original size, drawn from the same data as the panel.
 *
 * @param props content and the filter that is shown
 * @param props.page
 * @param props.filter
 */
function Preview(props: { page: ShuttersPage; filter: number }): React.JSX.Element {
	const { page, filter } = props;
	const { items, pages } = shownShutters(page, { filter, page: 0 });
	const filters = ['ALLE', ...page.groups];
	return (
		<svg
			width={480}
			height={320}
			viewBox="0 0 480 320"
			style={{ background: C.bg, fontFamily: 'Manrope, sans-serif' }}
		>
			<text
				x={74}
				y={42}
				fontSize={26}
				fontWeight={800}
				fill={C.text}
			>
				{page.title}
			</text>
			{pages > 1 && (
				<text
					x={456}
					y={38}
					fontSize={15}
					fontWeight={600}
					fill={C.muted}
					textAnchor="end"
				>
					1 / {pages}
				</text>
			)}
			<rect
				x={20}
				y={64}
				width={440}
				height={58}
				rx={14}
				fill={C.tile}
			/>
			{filters.map((name, i) => (
				<g key={name}>
					<rect
						x={27 + i * 64}
						y={71}
						width={58}
						height={44}
						rx={8}
						fill={i === filter ? C.accent : C.tileAlt}
					/>
					<text
						x={56 + i * 64}
						y={99}
						fontSize={15}
						fontWeight={800}
						textAnchor="middle"
						fill={i === filter ? C.onAccent : C.text}
					>
						{name.toUpperCase().slice(0, 5)}
					</text>
				</g>
			))}
			{(['up', 'stop', 'down'] as const).map((shape, i) => (
				<Button
					key={shape}
					x={297 + i * 54}
					y={71}
					w={48}
					h={44}
					shape={shape}
				/>
			))}
			{items.map((item, slot) => {
				const x = 20 + (slot % 2) * (TILE_WIDTH + 8);
				const y = 130 + Math.floor(slot / 2) * (TILE_HEIGHT + 8);
				const moving = item.moving !== DIRECTION.none;
				return (
					<g key={item.index}>
						<rect
							x={x}
							y={y}
							width={TILE_WIDTH}
							height={TILE_HEIGHT}
							rx={14}
							fill={C.tile}
						/>
						<text
							x={x + 12}
							y={y + 26}
							fontSize={13}
							fontWeight={700}
							fill={C.muted}
						>
							{item.name}
						</text>
						<text
							x={x + 12}
							y={y + 64}
							fontSize={30}
							fontWeight={800}
							fill={ROLE_COLORS[item.role]}
						>
							{moving ? (item.moving === DIRECTION.up ? '▲ ' : '▼ ') : ''}
							{item.text}
						</text>
						<Button
							x={x + 114}
							y={y + 20}
							w={44}
							h={44}
							shape="up"
						/>
						<Button
							x={x + 164}
							y={y + 20}
							w={44}
							h={44}
							shape={moving && item.canStop ? 'stop' : 'down'}
							active={moving && item.canStop}
						/>
					</g>
				);
			})}
		</svg>
	);
}

/**
 * Settings of the shutter page: the list of shutters with their datapoints, next to the preview.
 *
 * @param props page and change handlers
 */
export default function ShutterEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onBack, onPick } = props;
	const items = page.shutters?.items ?? [];
	const [selected, setSelected] = useState(0);
	const [filter, setFilter] = useState(0);
	const [confirm, confirmDialog] = useConfirm();
	const item: ShutterConfig | undefined = items[selected];

	const setItems = (next: ShutterConfig[]): void => onPatch({ shutters: { ...page.shutters, items: next } });
	const patch = (changes: Partial<ShutterConfig>): void =>
		setItems(items.map((entry, i) => (i === selected ? { ...entry, ...changes } : entry)));

	// sample positions, the fourth one moves
	const samples = [100, 60, 0, 35];
	const shown = buildShuttersPage(
		page.name,
		page.shutters,
		id => samples[items.findIndex(entry => entry.levelId === id) % samples.length] ?? 100,
		id => (items.findIndex(entry => entry.levelId === id) === 3 ? DIRECTION.down : DIRECTION.none),
	);
	const groupCount = new Set(items.map(entry => (entry.group ?? '').trim()).filter(Boolean)).size;

	const idField = (label: string, value: string, set: (id: string) => void, help?: string): React.JSX.Element => (
		<div className="ns-field">
			{label}
			<div className="ns-pick">
				<input
					value={value}
					placeholder="kein Datenpunkt"
					onChange={e => set(e.target.value)}
				/>
				<button
					type="button"
					onClick={() => onPick(value, set)}
				>
					…
				</button>
			</div>
			{help && <small>{help}</small>}
		</div>
	);

	return (
		<div>
			<div className="ns-toolbar">
				<button
					type="button"
					className="ns-btn"
					onClick={onBack}
				>
					← Seiten
				</button>
				<span className="ns-sep" />
				<h2 className="ns-title">Seite: {page.name}</h2>
			</div>
			<div className="ns-editor">
				<div>
					<div
						className="ns-canvas"
						style={{ padding: 24, display: 'flex', justifyContent: 'center' }}
					>
						<Preview
							page={shown}
							filter={Math.min(filter, shown.groups.length)}
						/>
					</div>
					<div className="ns-chips">
						{['ALLE', ...shown.groups].map((name, i) => (
							<button
								key={name}
								type="button"
								className={`ns-btn${i === filter ? ' on' : ''}`}
								onClick={() => setFilter(i)}
							>
								{name}
							</button>
						))}
					</div>
					<p className="ns-hint">
						Vorschau in Originalgröße mit Beispielwerten, das vierte Rollo fährt gerade. Ab fünf Rollos
						blättert das Panel mit der Anzeige oben rechts.
					</p>
				</div>
				<div className="ns-props">
					<h3>Rollos ({items.length})</h3>
					<div className="ns-list">
						{items.map((entry, i) => (
							<button
								key={i}
								type="button"
								data-testid={`shutter-${i}`}
								className={i === selected ? 'on' : ''}
								onClick={() => setSelected(i)}
							>
								{entry.name || '—'}
								<small>{entry.group}</small>
							</button>
						))}
					</div>
					<button
						type="button"
						className="ns-btn"
						onClick={() => {
							setItems([...items, { name: `Rollo ${items.length + 1}`, levelId: '' }]);
							setSelected(items.length);
						}}
					>
						＋ Rollo
					</button>
					{item && (
						<>
							<h3>{item.name || '—'}</h3>
							<label className="ns-field">
								Name
								<input
									value={item.name}
									onChange={e => patch({ name: e.target.value })}
								/>
							</label>
							<label className="ns-field">
								Gruppe (Filter oben)
								<input
									value={item.group ?? ''}
									maxLength={5}
									placeholder="EG"
									onChange={e => patch({ group: e.target.value })}
								/>
								{groupCount > MAX_SHUTTER_GROUPS && (
									<small className="ns-warn">
										⚠ Es passen nur {MAX_SHUTTER_GROUPS} Gruppen auf das Panel.
									</small>
								)}
							</label>
							{idField(
								'Position',
								item.levelId,
								id => patch({ levelId: id }),
								'0 bis 100, zeigt den Stand',
							)}
							{idField(
								'Sollposition (optional)',
								item.setId ?? '',
								id => patch({ setId: id }),
								'Nur nötig, wenn das Gerät einen eigenen Datenpunkt zum Fahren hat',
							)}
							{idField(
								'Stopp (optional)',
								item.stopId ?? '',
								id => patch({ stopId: id }),
								'Wird auf true gesetzt, ohne ihn gibt es keinen Stopp-Knopf',
							)}
							{idField(
								'Lamellen (optional)',
								item.tiltId ?? '',
								id => patch({ tiltId: id }),
								'0 bis 100, langes Drücken auf dem Panel zeigt den Regler',
							)}
							<div className="ns-switchrow">
								<span>
									Umgekehrt zählen
									<small>Der Datenpunkt meldet 100 = zu</small>
								</span>
								<button
									type="button"
									role="switch"
									aria-checked={!!item.invert}
									aria-label="Umgekehrt zählen"
									className={`ns-switch${item.invert ? ' on' : ''}`}
									onClick={() => patch({ invert: !item.invert })}
								>
									<span />
								</button>
							</div>
							<button
								type="button"
								className="ns-btn danger"
								onClick={() =>
									confirm({
										title: `Rollo „${item.name || 'ohne Name'}“ entfernen?`,
										text: 'Seine Datenpunkte gehen verloren.',
										ok: 'Entfernen',
										run: () => {
											setItems(items.filter((_, i) => i !== selected));
											setSelected(Math.max(0, selected - 1));
										},
									})
								}
							>
								Rollo entfernen
							</button>
						</>
					)}
				</div>
			</div>
			{confirmDialog}
		</div>
	);
}
