import { t } from '../../../src/lib/i18n';
import React, { useEffect, useRef, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import { DEFAULT_THEME, INK_ON_COLOR } from '../../../src/lib/protocol';
import {
	BORDER,
	fitRect,
	nameFits,
	PLAN_HEIGHT,
	PLAN_WIDTH,
	roomLabel,
	roomTempText,
	seamBridges,
	type Rect,
	type RoomConfig,
	type RoomOpens,
} from '../../../src/lib/floorplan';
import { opensOf, roomHasFunction, tilesOf } from '../../../src/lib/roompage';
import { iconOf, PAGE_ICON_PATHS, type PageConfig } from '../../../src/lib/pages';
import RoomPageEditor from './roompage-editor';
import { useConfirm } from './confirm';
import {
	addRect,
	addRoom,
	clampRect,
	deleteRect,
	findRectAt,
	freeRect,
	handleEdges,
	GRID,
	handlePositions,
	type Handle,
	MIN_SIZE,
	moveRect,
	patchRoom,
	type RectRef,
	rectFromDrag,
	reorderRoom,
	resizeRect,
	setRect,
	snapEdges,
	snapMove,
} from '../../../src/lib/editor-model';
import IdField from './id-field';
import IdListField from './id-list-field';
import NumberField from './number-field';
import Empty from './empty';

type Drag =
	| { kind: 'create'; x0: number; y0: number }
	| { kind: 'move'; ref: RectRef; orig: Rect; x0: number; y0: number }
	| { kind: 'resize'; ref: RectRef; handle: Handle; orig: Rect; x0: number; y0: number };

type Tool = 'select' | 'room' | 'part';

interface Props {
	/** reads the values shown in the tiles */
	socket: Connection;
	rooms: RoomConfig[];
	/** own pages a tap on a tile can open */
	pages?: PageConfig[];
	/** a PIN is set, without one protected tiles stay locked */
	hasPin: boolean;
	/** jumps to the page in the page settings, or right into its editor */
	onOpenPage?: (id: string, design?: boolean) => void;
	onChange: (rooms: RoomConfig[]) => void;
	/** opens the datapoint dialog; `apply` receives the chosen id */
	onPick: (current: string, apply: (id: string) => void) => void;
	/** shown in the toolbar before the tools (floor buttons) */
	toolbarStart?: React.ReactNode;
	/** shown in the side panel while nothing is selected (floor settings) */
	idlePanel?: React.ReactNode;
}

/** colors of the floor plan as the display draws it (off and border are fixed in the HMI) */
const COLORS = {
	bg: DEFAULT_THEME.bg,
	on: 'var(--panel-accent)',
	off: '#2B303A',
	border: '#5B6577',
	text: DEFAULT_THEME.text,
	muted: DEFAULT_THEME.muted,
	select: 'var(--select)',
	attention: 'var(--panel-accent)',
};

/**
 * Draws and edits the floor plan the way it appears on the panel (440 x 240 pixels), with a properties panel.
 *
 * @param props rooms, change handler and the datapoint picker
 */
export default function FloorplanEditor(props: Props): React.JSX.Element {
	const { rooms, onChange, onPick } = props;
	const svgRef = useRef<SVGSVGElement>(null);
	const drag = useRef<Drag | null>(null);
	const [selected, setSelected] = useState<RectRef | null>(null);
	const [draft, setDraft] = useState<Rect | null>(null);
	const [tool, setTool] = useState<Tool>('select');
	const [preview, setPreview] = useState(false);
	const [view, setView] = useState<'plan' | 'room'>('plan');
	const [confirm, confirmDialog] = useConfirm();
	const [values, setValues] = useState<Record<string, unknown>>({});
	const valueIds = [...new Set(rooms.flatMap(entry => [entry.tempId, entry.humId]).filter(id => !!id))].join('\n');

	// the real temperatures, refreshed every few seconds
	useEffect(() => {
		let alive = true;
		const read = (): void => {
			for (const id of valueIds.split('\n').filter(entry => entry !== '')) {
				props.socket
					.getState(id)
					.then(state => alive && setValues(old => ({ ...old, [id]: state?.val })))
					.catch(() => alive && setValues(old => ({ ...old, [id]: undefined })));
			}
		};
		read();
		const timer = setInterval(read, 5000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, [props.socket, valueIds]);

	const tempOf = (entry: RoomConfig): string => (entry.tempId ? roomTempText(values[entry.tempId]) || '–' : '');
	const humOf = (entry: RoomConfig): string => {
		const value = entry.humId ? values[entry.humId] : undefined;
		const known = value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value));
		return entry.humId ? (known ? `${Math.round(Number(value))} %` : '–') : '';
	};

	const point = (event: React.PointerEvent): { x: number; y: number } => {
		const box = svgRef.current!.getBoundingClientRect();
		return {
			x: ((event.clientX - box.left) * PLAN_WIDTH) / box.width,
			y: ((event.clientY - box.top) * PLAN_HEIGHT) / box.height,
		};
	};

	const onPointerDown = (event: React.PointerEvent<SVGSVGElement>): void => {
		const { x, y } = point(event);
		svgRef.current!.focus();
		svgRef.current!.setPointerCapture(event.pointerId);
		const handle = (event.target as SVGElement).getAttribute('data-handle') as Handle | null;
		if (handle && selected) {
			const orig = rooms[selected.room].rects[selected.rect];
			drag.current = { kind: 'resize', ref: selected, handle, orig, x0: x, y0: y };
			return;
		}
		if (tool !== 'select') {
			drag.current = { kind: 'create', x0: x, y0: y };
			setDraft(rectFromDrag(x, y, x, y));
			return;
		}
		const hit = findRectAt(rooms, x, y);
		if (hit) {
			setSelected(hit);
			drag.current = { kind: 'move', ref: hit, orig: rooms[hit.room].rects[hit.rect], x0: x, y0: y };
			return;
		}
		setSelected(null);
		drag.current = { kind: 'create', x0: x, y0: y };
		setDraft(rectFromDrag(x, y, x, y));
	};

	// other rectangles of the same room are the magnet targets
	const others = (ref: RectRef): Rect[] => rooms[ref.room].rects.filter((_, j) => j !== ref.rect);

	const onPointerMove = (event: React.PointerEvent<SVGSVGElement>): void => {
		const current = drag.current;
		if (!current) {
			return;
		}
		const { x, y } = point(event);
		if (current.kind === 'create') {
			let next = rectFromDrag(current.x0, current.y0, x, y);
			if (tool === 'part' && selected) {
				next = snapEdges(next, rooms[selected.room].rects, {
					left: true,
					right: true,
					top: true,
					bottom: true,
				});
			}
			setDraft(next);
		} else if (current.kind === 'move') {
			const moved = moveRect(current.orig, x - current.x0, y - current.y0);
			onChange(setRect(rooms, current.ref, snapMove(moved, others(current.ref))));
		} else {
			const resized = resizeRect(current.orig, current.handle, x - current.x0, y - current.y0);
			onChange(setRect(rooms, current.ref, snapEdges(resized, others(current.ref), handleEdges(current.handle))));
		}
	};

	const onPointerUp = (): void => {
		const current = drag.current;
		drag.current = null;
		if (current?.kind === 'create' && draft) {
			if (draft[2] >= MIN_SIZE && draft[3] >= MIN_SIZE) {
				if (tool === 'part' && selected) {
					onChange(addRect(rooms, selected.room, draft));
					setSelected({ room: selected.room, rect: rooms[selected.room].rects.length });
				} else {
					onChange(addRoom(rooms, draft));
					setSelected({ room: rooms.length, rect: 0 });
				}
				setTool('select');
			}
			setDraft(null);
		}
	};

	const removeRoom = (at: number): void =>
		confirm({
			title: t('Kachel „%s“ löschen?', rooms[at]?.name || t('ohne Name')),
			text: t('Ihre Datenpunkte und die Raumseite gehen verloren.'),
			ok: t('Löschen'),
			run: () => {
				onChange(rooms.filter((_, j) => j !== at));
				setSelected(null);
			},
		});

	const removeSelectedRect = (): void => {
		if (selected && rooms[selected.room]?.rects.length === 1) {
			removeRoom(selected.room);
		} else if (selected) {
			onChange(deleteRect(rooms, selected));
			setSelected(null);
		}
	};

	const onKeyDown = (event: React.KeyboardEvent): void => {
		if (!selected) {
			return;
		}
		const step: Record<string, [number, number]> = {
			ArrowLeft: [-GRID, 0],
			ArrowRight: [GRID, 0],
			ArrowUp: [0, -GRID],
			ArrowDown: [0, GRID],
		};
		if (event.key === 'Delete' || event.key === 'Backspace') {
			event.preventDefault();
			removeSelectedRect();
		} else if (step[event.key]) {
			event.preventDefault();
			const [dx, dy] = step[event.key];
			onChange(setRect(rooms, selected, moveRect(rooms[selected.room].rects[selected.rect], dx, dy)));
		}
	};

	const room = selected ? rooms[selected.room] : undefined;
	const rect = selected && room ? room.rects[selected.rect] : undefined;
	const index = selected?.room ?? 0;

	const idField = (label: string, attr: 'stateId' | 'tempId', hint?: string): React.JSX.Element => (
		<IdField
			label={label}
			value={room?.[attr]}
			onChange={id => onChange(patchRoom(rooms, index, { [attr]: id }))}
			onPick={onPick}
			help={hint}
		/>
	);

	const setNumber = (position: 0 | 1 | 2 | 3, value: number): void => {
		if (!selected || !rect) {
			return;
		}
		const next = [...rect] as Rect;
		next[position] = value;
		onChange(setRect(rooms, selected, clampRect(next)));
	};

	const windowIds = room?.windowIds ?? [];

	useEffect(() => {
		if (!selected) {
			setView('plan');
		}
	}, [selected]);

	if (view === 'room' && selected && room) {
		return (
			<RoomPageEditor
				heading={t('Raumseite: %s', room.name)}
				title={room.name}
				chipText={[tempOf(room), humOf(room)].filter(part => part !== '').join('  ')}
				tiles={tilesOf(room)}
				linkPages={props.pages ?? []}
				onOpenPage={props.onOpenPage && (id => props.onOpenPage?.(id, true))}
				hasPin={props.hasPin}
				onTiles={next => onChange(patchRoom(rooms, selected.room, { tiles: next }))}
				onPick={onPick}
				backLabel={t('← Grundriss')}
				onBack={() => setView('plan')}
				extra={idField => (
					<>
						<h3>{t('Kopfzeile der Raumseite')}</h3>
						{idField(t('Temperatur'), room.tempId ?? '', id =>
							onChange(patchRoom(rooms, selected.room, { tempId: id })),
						)}
						{idField(t('Luftfeuchtigkeit'), room.humId ?? '', id =>
							onChange(patchRoom(rooms, selected.room, { humId: id })),
						)}
					</>
				)}
			/>
		);
	}

	return (
		<div>
			<div className="ns-toolbar">
				{props.toolbarStart}
				{props.toolbarStart && <span className="ns-sep" />}
				<button
					type="button"
					className="ns-btn"
					title={t(
						'Legt eine Kachel in Standardgröße auf einen freien Platz, Lage und Größe dann unten einstellen',
					)}
					onClick={() => {
						onChange(addRoom(rooms, freeRect(rooms)));
						setSelected({ room: rooms.length, rect: 0 });
						setTool('select');
					}}
				>
					{t('＋ Kachel anlegen')}
				</button>
				<button
					type="button"
					className={`ns-btn${tool === 'room' ? ' on' : ''}`}
					aria-pressed={tool === 'room'}
					title={t('Neue Kachel mit der Maus aufziehen')}
					onClick={() => setTool(tool === 'room' ? 'select' : 'room')}
				>
					{t('▭ Kachel zeichnen')}
				</button>
				<button
					type="button"
					className={`ns-btn${tool === 'part' ? ' on' : ''}`}
					aria-pressed={tool === 'part'}
					disabled={!selected}
					title={t('Fügt der gewählten Kachel ein weiteres Rechteck hinzu (L-Form)')}
					onClick={() => setTool(tool === 'part' ? 'select' : 'part')}
				>
					{t('＋ Teil (L-Form)')}
				</button>
				<button
					type="button"
					className={`ns-btn${preview ? ' on' : ''}`}
					onClick={() => setPreview(!preview)}
				>
					{t('Licht-Vorschau')}
				</button>
			</div>

			<div className="ns-editor">
				<div>
					<div className="ns-canvas">
						<svg
							ref={svgRef}
							data-testid="plan"
							shapeRendering="crispEdges"
							viewBox={`0 0 ${PLAN_WIDTH} ${PLAN_HEIGHT}`}
							style={{
								background: COLORS.bg,
								touchAction: 'none',
								cursor: tool === 'select' ? 'default' : 'crosshair',
							}}
							tabIndex={0}
							onPointerDown={onPointerDown}
							onPointerMove={onPointerMove}
							onPointerUp={onPointerUp}
							onKeyDown={onKeyDown}
						>
							{rooms.map((r, i) => {
								const target = opensOf(r).startsWith('page:')
									? (props.pages ?? []).find(entry => entry.id === opensOf(r).slice(5))
									: undefined;
								// a tile of a page: the trash page "needs attention" in the preview
								const attention = !!target && preview && target.type === 'trash';
								const on = target ? attention : preview && !!r.stateId;
								const dim = !target && !roomHasFunction(r);
								const fill = dim
									? COLORS.bg
									: on
										? target
											? COLORS.attention
											: COLORS.on
										: COLORS.off;
								// as on the panel: cut at the visible edge
								const shown = r.rects.map(fitRect);
								const label = roomLabel(shown, r.name, !!r.tempId);
								const [rx, ry, rw, rh] = shown[label.index];
								const status = target
									? target.type === 'trash'
										? t('morgen: Gelber Sack')
										: t('%s Kacheln', (target.tiles ?? []).length)
									: '';
								const ink = attention ? INK_ON_COLOR : COLORS.text;
								const inkMuted = attention ? INK_ON_COLOR : COLORS.muted;
								return (
									<g key={r.id + i}>
										{shown.map(([x, y, w, h], j) => (
											<rect
												key={`b${j}`}
												data-testid={`rect-${i}-${j}`}
												x={x}
												y={y}
												width={w}
												height={h}
												fill={dim ? COLORS.off : COLORS.border}
											/>
										))}
										{shown.map(([x, y, w, h], j) => (
											<rect
												key={`f${j}`}
												x={x + BORDER}
												y={y + BORDER}
												width={w - 2 * BORDER}
												height={h - 2 * BORDER}
												fill={fill}
											/>
										))}
										{seamBridges(shown).map(([x, y, w, h], j) => (
											<rect
												key={`s${j}`}
												x={x}
												y={y}
												width={w}
												height={h}
												fill={fill}
											/>
										))}
										{target && (
											<g style={{ pointerEvents: 'none' }}>
												{rh - 4 >= 64 && (
													<svg
														x={rx + 8}
														y={ry + 6}
														width={28}
														height={28}
														viewBox="0 0 24 24"
														fill="none"
														stroke={inkMuted}
														strokeWidth={2}
														strokeLinecap="round"
														strokeLinejoin="round"
													>
														<path d={PAGE_ICON_PATHS[iconOf(target)]} />
													</svg>
												)}
												<text
													x={rx + 8}
													y={
														rh - 4 >= 64
															? rw >= 100 && rh - 4 >= 88
																? ry + rh - 34
																: ry + rh - 12
															: ry + 20
													}
													fontSize={14}
													fontWeight={700}
													fill={ink}
												>
													{r.name}
												</text>
												{rw >= 100 && rh - 4 >= 88 && (
													<text
														x={rx + 8}
														y={ry + rh - 10}
														fontSize={12}
														fontWeight={600}
														fill={inkMuted}
													>
														{status}
													</text>
												)}
											</g>
										)}
										{!target && (
											<text
												x={rx + 8}
												y={ry + 24}
												fontSize={17}
												fontWeight={700}
												fill={dim ? COLORS.muted : COLORS.text}
												style={{ pointerEvents: 'none' }}
											>
												{r.name}
											</text>
										)}
										{!target && label.temp !== 'none' && (
											<text
												x={label.temp === 'beside' ? rx + rw - 22 : rx + 8}
												y={
													label.temp === 'beside'
														? ry + 24
														: ry + rh - (label.temp === 'small' ? 9 : 12)
												}
												textAnchor={label.temp === 'beside' ? 'end' : undefined}
												fontSize={label.temp === 'large' ? 24 : 18}
												fontWeight={600}
												fill={dim ? COLORS.muted : COLORS.text}
												style={{ pointerEvents: 'none' }}
											>
												{tempOf(r)}
											</text>
										)}
									</g>
								);
							})}
							{room?.rects.map(([x, y, w, h], j) => (
								<rect
									key={`sel${j}`}
									x={x}
									y={y}
									width={w}
									height={h}
									fill="none"
									stroke={COLORS.select}
									strokeWidth={j === selected!.rect ? 2 : 1}
									strokeDasharray={j === selected!.rect ? undefined : '4 3'}
									style={{ pointerEvents: 'none' }}
								/>
							))}
							{rect &&
								handlePositions(rect).map(h => (
									<rect
										key={h.handle}
										data-handle={h.handle}
										x={h.x - 4}
										y={h.y - 4}
										width={8}
										height={8}
										fill="var(--knob)"
										stroke={COLORS.select}
										strokeWidth={2}
										style={{ cursor: `${h.handle}-resize` }}
									/>
								))}
							{draft && (
								<rect
									x={draft[0]}
									y={draft[1]}
									width={draft[2]}
									height={draft[3]}
									fill="rgba(59,130,246,.15)"
									stroke={COLORS.select}
									strokeDasharray="4 3"
								/>
							)}
						</svg>
					</div>
					<p className="ns-help">
						{t(
							'Kachel anklicken = auswählen und verschieben · Punkte ziehen = Größe · Pfeiltasten schieben · Entf löscht das Rechteck · auf leere Fläche ziehen = neue Kachel · „＋ Teil“ braucht eine gewählte Kachel',
						)}
					</p>
				</div>

				<div className="ns-props">
					{room && rect && selected ? (
						<>
							<div className="ns-props-head">
								<h3>{t('Kachel: %s', room.name || '—')}</h3>
								<div className="ns-actions">
									<button
										type="button"
										className="ns-btn"
										disabled={index === 0}
										title={t('Liegt unter den anderen Kacheln')}
										onClick={() => {
											onChange(reorderRoom(rooms, index, -1));
											setSelected({ ...selected, room: index - 1 });
										}}
									>
										{t('In den Hintergrund')}
									</button>
									<button
										type="button"
										className="ns-btn"
										disabled={index === rooms.length - 1}
										title={t('Liegt über den anderen Kacheln')}
										onClick={() => {
											onChange(reorderRoom(rooms, index, 1));
											setSelected({ ...selected, room: index + 1 });
										}}
									>
										{t('In den Vordergrund')}
									</button>
									<button
										type="button"
										className="ns-btn danger"
										onClick={() => removeRoom(index)}
									>
										{t('Kachel löschen')}
									</button>
								</div>
							</div>
							<div className="ns-fields">
								<label className="ns-field">
									{t('Anzeigename')}
									<input
										data-testid={`name-${index}`}
										value={room.name}
										onChange={e => onChange(patchRoom(rooms, index, { name: e.target.value }))}
									/>
									{!nameFits(room.rects, room.name, !!room.tempId) && (
										<small className="ns-warn">
											{t('⚠ Zu lang für diese Kachel, wird auf dem Panel abgeschnitten.')}
										</small>
									)}
									{!!room.tempId &&
										!opensOf(room).startsWith('page:') &&
										roomLabel(room.rects.map(fitRect), room.name, true).temp === 'none' && (
											<small className="ns-warn">
												{t('⚠ Kein Platz für die Temperatur. Kachel größer ziehen.')}
											</small>
										)}
								</label>
								<label className="ns-field">
									{t('Antippen im Grundriss')}
									<select
										value={opensOf(room)}
										onChange={e =>
											onChange(patchRoom(rooms, index, { opens: e.target.value as RoomOpens }))
										}
									>
										<option value="room">{t('öffnet die Raumseite')}</option>
										<option value="light">{t('schaltet nur das Licht')}</option>
										{(props.pages ?? []).map(entry => (
											<option
												key={entry.id}
												value={`page:${entry.id}`}
											>
												{t('öffnet die Seite „')}
												{entry.name}“
											</option>
										))}
									</select>
								</label>
								<div className="ns-field-action">
									{opensOf(room) === 'room' && (
										<button
											type="button"
											className="ns-btn primary"
											onClick={() => setView('room')}
										>
											{t('Raumseite gestalten →')}
										</button>
									)}
									{opensOf(room).startsWith('page:') && (
										<button
											type="button"
											className="ns-btn primary"
											onClick={() => props.onOpenPage?.(opensOf(room).slice(5))}
										>
											{t('Seite bearbeiten →')}
										</button>
									)}
								</div>
							</div>
							{!roomHasFunction(room) && !opensOf(room).startsWith('page:') && (
								<p className="ns-hint">
									{t(
										'Keine Funktion: Tippen bewirkt nichts, die Kachel erscheint auf dem Panel abgedunkelt. Licht-Datenpunkt, Kacheln oder eine Seite festlegen.',
									)}
								</p>
							)}
							{!opensOf(room).startsWith('page:') && (
								<>
									<h3>{t('Datenpunkte')}</h3>
									<div className="ns-fields">
										{idField(t('Licht (Indikator, Antippen schaltet)'), 'stateId')}
										{idField(t('Temperatur'), 'tempId')}
										<IdListField
											key={room.id}
											label={t('Fenster offen (true = offen)')}
											values={windowIds}
											onChange={ids => onChange(patchRoom(rooms, index, { windowIds: ids }))}
											onPick={onPick}
										/>
									</div>
								</>
							)}
							<h3>{t('Position und Größe')}</h3>
							{room.rects.length > 1 && (
								<div className="ns-chips">
									{room.rects.map((_, j) => (
										<button
											key={j}
											type="button"
											className={`ns-btn${j === selected.rect ? ' on' : ''}`}
											onClick={() => setSelected({ room: selected.room, rect: j })}
										>
											{t('Teil')} {j + 1}
										</button>
									))}
								</div>
							)}
							<div className="ns-row">
								{(['X', 'Y', t('Breite'), t('Höhe')] as const).map((label, k) => (
									<label
										key={label}
										className="ns-field"
									>
										{label}
										<NumberField
											value={rect[k]}
											min={0}
											max={k % 2 === 0 ? PLAN_WIDTH : PLAN_HEIGHT}
											integer
											onCommit={value =>
												value !== undefined && setNumber(k as 0 | 1 | 2 | 3, value)
											}
										/>
									</label>
								))}
							</div>
							{room.rects.length > 1 && (
								<button
									type="button"
									className="ns-btn danger"
									onClick={removeSelectedRect}
								>
									{t('Dieses Teil löschen')}
								</button>
							)}
						</>
					) : (
						<>
							{props.idlePanel}
							<h3>
								{t('Kacheln dieser Etage (')}
								{rooms.length})
							</h3>
							{rooms.length === 0 && (
								<Empty
									text={t(
										'Noch keine Kachel auf dieser Etage. Eine Kachel steht für einen Raum: Licht, Temperatur, Fenster oder eine Seite.',
									)}
									action={t('＋ Kachel anlegen')}
									onAction={() => {
										onChange(addRoom(rooms, freeRect(rooms)));
										setSelected({ room: rooms.length, rect: 0 });
										setTool('select');
									}}
								/>
							)}
							<div className="ns-list">
								{rooms.map((r, i) => (
									<button
										key={r.id + i}
										type="button"
										data-testid={`room-${i}`}
										onClick={() => setSelected({ room: i, rect: 0 })}
									>
										<span>
											{!nameFits(r.rects, r.name, !!r.tempId) && (
												<span
													className="ns-warn"
													title={t('Name zu lang, wird auf dem Panel abgeschnitten')}
												>
													⚠{' '}
												</span>
											)}
											{r.name || '—'}
										</span>
										<small>
											{[
												r.stateId && t('Licht'),
												r.tempId && 'Temp.',
												r.windowIds?.length && t('Fenster'),
												!roomHasFunction(r) &&
													!opensOf(r).startsWith('page:') &&
													t('keine Funktion'),
											]
												.filter(Boolean)
												.join(' · ')}
										</small>
									</button>
								))}
							</div>
						</>
					)}
				</div>
			</div>
			{confirmDialog}
		</div>
	);
}
