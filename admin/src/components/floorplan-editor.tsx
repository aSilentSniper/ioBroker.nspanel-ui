import React, { useRef, useState } from 'react';
import Button from '@material-ui/core/Button';
import TextField from '@material-ui/core/TextField';
import Typography from '@material-ui/core/Typography';
import { useTheme } from '@material-ui/core/styles';
import SelectID from '@iobroker/adapter-react/Dialogs/SelectID';
import type Connection from '@iobroker/adapter-react/Connection';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import { BORDER, PLAN_HEIGHT, PLAN_WIDTH, seamBridges, type Rect, type RoomConfig } from '../../../src/lib/floorplan';
import {
	addRect,
	addRoom,
	deleteRect,
	findRectAt,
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

type Drag =
	| { kind: 'create'; x0: number; y0: number }
	| { kind: 'move'; ref: RectRef; orig: Rect; x0: number; y0: number }
	| { kind: 'resize'; ref: RectRef; handle: Handle; orig: Rect; x0: number; y0: number };

interface Props {
	rooms: RoomConfig[];
	onChange: (rooms: RoomConfig[]) => void;
	socket: Connection;
	themeName: string;
	themeType: string;
}

// Editor view: same layout as on the panel, but with more contrast so rooms stay visible in dark and light admin themes
const COLORS = {
	bg: DEFAULT_THEME.bg,
	on: DEFAULT_THEME.accent,
	off: '#2B303A',
	border: '#5B6577',
	text: DEFAULT_THEME.text,
	muted: DEFAULT_THEME.muted,
	select: DEFAULT_THEME.info,
};

/**
 * Draws and edits the floor plan the way it appears on the panel (448 x 244 pixels).
 *
 * @param props rooms, change handler and the connection for the datapoint dialog
 */
export default function FloorplanEditor(props: Props): React.JSX.Element {
	const { rooms, onChange } = props;
	const textColor = useTheme().palette.text.primary;
	const svgRef = useRef<SVGSVGElement>(null);
	const drag = useRef<Drag | null>(null);
	const [selected, setSelected] = useState<RectRef | null>(null);
	const [draft, setDraft] = useState<Rect | null>(null);
	const [addMode, setAddMode] = useState(false);
	const [preview, setPreview] = useState(false);
	const [pickFor, setPickFor] = useState<{ room: number; field: 'stateId' | 'tempId' | 'windowIds' } | null>(null);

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
		if (addMode && selected) {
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

	/**
	 * other rectangles of the same room, the magnet targets
	 *
	 * @param ref
	 */
	const others = (ref: RectRef): Rect[] => rooms[ref.room].rects.filter((_, j) => j !== ref.rect);

	const onPointerMove = (event: React.PointerEvent<SVGSVGElement>): void => {
		const current = drag.current;
		if (!current) {
			return;
		}
		const { x, y } = point(event);
		if (current.kind === 'create') {
			let next = rectFromDrag(current.x0, current.y0, x, y);
			if (addMode && selected) {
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
				if (addMode && selected) {
					onChange(addRect(rooms, selected.room, draft));
					setSelected({ room: selected.room, rect: rooms[selected.room].rects.length });
				} else {
					onChange(addRoom(rooms, draft));
					setSelected({ room: rooms.length, rect: 0 });
				}
				setAddMode(false);
			}
			setDraft(null);
		}
	};

	const removeSelectedRect = (): void => {
		if (selected) {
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

	// text field plus datapoint button for one field of a room
	const field = (
		r: RoomConfig,
		i: number,
		attr: 'stateId' | 'tempId' | 'windowIds',
		label: string,
		value: string,
		width: number,
	): React.JSX.Element => (
		<div style={{ display: 'flex', alignItems: 'flex-end', gap: 4 }}>
			<TextField
				label={label}
				value={value}
				style={{ width }}
				onChange={e =>
					onChange(
						patchRoom(
							rooms,
							i,
							attr === 'windowIds'
								? {
										windowIds: e.target.value
											.split(',')
											.map(id => id.trim())
											.filter(id => id !== ''),
									}
								: { [attr]: e.target.value },
						),
					)
				}
			/>
			<Button
				size="small"
				variant="outlined"
				onClick={() => setPickFor({ room: i, field: attr })}
			>
				…
			</Button>
		</div>
	);

	const room = selected ? rooms[selected.room] : undefined;
	const rect = selected && room ? room.rects[selected.rect] : undefined;

	return (
		<div>
			<div style={{ maxWidth: PLAN_WIDTH * 1.6, marginBottom: 8 }}>
				<svg
					ref={svgRef}
					data-testid="plan"
					shapeRendering="crispEdges"
					viewBox={`0 0 ${PLAN_WIDTH} ${PLAN_HEIGHT}`}
					style={{
						width: '100%',
						background: COLORS.bg,
						border: '1px solid #5B6577',
						borderRadius: 8,
						touchAction: 'none',
						fontFamily: 'Manrope, Arial, sans-serif',
						outline: 'none',
						cursor: addMode ? 'crosshair' : 'default',
						display: 'block',
					}}
					tabIndex={0}
					onPointerDown={onPointerDown}
					onPointerMove={onPointerMove}
					onPointerUp={onPointerUp}
					onKeyDown={onKeyDown}
				>
					{rooms.map((r, i) => {
						const on = preview && !!r.stateId;
						return (
							<g key={r.id + i}>
								{r.rects.map(([x, y, w, h], j) => (
									<rect
										key={`b${j}`}
										data-testid={`rect-${i}-${j}`}
										x={x}
										y={y}
										width={w}
										height={h}
										fill={COLORS.border}
									/>
								))}
								{r.rects.map(([x, y, w, h], j) => (
									<rect
										key={`f${j}`}
										x={x + BORDER}
										y={y + BORDER}
										width={w - 2 * BORDER}
										height={h - 2 * BORDER}
										fill={on ? COLORS.on : COLORS.off}
									/>
								))}
								{seamBridges(r.rects).map(([x, y, w, h], j) => (
									<rect
										key={`s${j}`}
										x={x}
										y={y}
										width={w}
										height={h}
										fill={on ? COLORS.on : COLORS.off}
									/>
								))}
								<text
									x={r.rects[0][0] + r.rects[0][2] / 2}
									y={r.rects[0][1] + 18}
									textAnchor="middle"
									fontSize={12}
									fontWeight={700}
									fill={COLORS.text}
									style={{ pointerEvents: 'none' }}
								>
									{r.name}
								</text>
								{r.stateId && (
									<text
										x={r.rects[0][0] + r.rects[0][2] / 2}
										y={r.rects[0][1] + 34}
										textAnchor="middle"
										fontSize={11}
										fill={COLORS.muted}
										style={{ pointerEvents: 'none' }}
									>
										{preview ? 'AN' : 'AUS'}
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
								fill={COLORS.select}
								stroke={COLORS.bg}
								style={{ cursor: `${h.handle}-resize` }}
							/>
						))}
					{draft && (
						<rect
							x={draft[0]}
							y={draft[1]}
							width={draft[2]}
							height={draft[3]}
							fill="none"
							stroke={COLORS.select}
							strokeDasharray="4 3"
						/>
					)}
				</svg>
			</div>

			<div style={{ marginBottom: 12 }}>
				<Typography
					variant="caption"
					style={{ display: 'block', marginBottom: 8, color: textColor, opacity: 0.9, fontSize: 13 }}
				>
					Auf leere Fläche ziehen = neuer Raum · Raum anklicken = verschieben · Punkte ziehen = Größe ·
					Pfeiltasten schieben · Entf löscht das Rechteck
				</Typography>
				<Button
					variant={addMode ? 'contained' : 'outlined'}
					color="primary"
					size="small"
					disabled={!selected}
					onClick={() => setAddMode(!addMode)}
					style={{ marginRight: 8 }}
				>
					Rechteck zum Raum hinzufügen (L-Form)
				</Button>
				<Button
					variant="outlined"
					size="small"
					disabled={!selected}
					onClick={removeSelectedRect}
					style={{ marginRight: 8 }}
				>
					Rechteck löschen
				</Button>
				<Button
					variant={preview ? 'contained' : 'outlined'}
					size="small"
					onClick={() => setPreview(!preview)}
				>
					Vorschau: {preview ? 'AN' : 'AUS'}
				</Button>
			</div>

			{rooms.map((r, i) => (
				<div
					key={r.id + i}
					data-testid={`room-${i}`}
					style={{
						display: 'flex',
						flexWrap: 'wrap',
						alignItems: 'center',
						gap: 8,
						marginBottom: 16,
						padding: '2px 4px',
						borderLeft: `4px solid ${selected?.room === i ? COLORS.select : 'transparent'}`,
					}}
					onClick={() => setSelected({ room: i, rect: 0 })}
				>
					<TextField
						label="Name"
						value={r.name}
						style={{ width: 200 }}
						inputProps={{ 'data-testid': `name-${i}` }}
						onChange={e => onChange(patchRoom(rooms, i, { name: e.target.value }))}
					/>
					<Button
						size="small"
						disabled={i === 0}
						onClick={e => {
							e.stopPropagation();
							onChange(reorderRoom(rooms, i, -1));
							setSelected(null);
						}}
						title="Nach hinten"
					>
						▼
					</Button>
					<Button
						size="small"
						disabled={i === rooms.length - 1}
						onClick={e => {
							e.stopPropagation();
							onChange(reorderRoom(rooms, i, 1));
							setSelected(null);
						}}
						title="Nach vorne"
					>
						▲
					</Button>
					<Button
						size="small"
						onClick={e => {
							e.stopPropagation();
							onChange(rooms.filter((_, j) => j !== i));
							setSelected(null);
						}}
						title="Raum löschen"
					>
						✕
					</Button>
					<div style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 12 }}>
						{field(r, i, 'stateId', 'Licht (boolean, schaltet beim Antippen)', r.stateId ?? '', 280)}
						{field(r, i, 'tempId', 'Temperatur', r.tempId ?? '', 220)}
						{field(
							r,
							i,
							'windowIds',
							'Fenster (true = offen, mehrere mit Komma)',
							(r.windowIds ?? []).join(', '),
							320,
						)}
					</div>
				</div>
			))}

			{pickFor !== null && (
				<SelectID
					key="select-room-state"
					socket={props.socket}
					themeName={props.themeName}
					themeType={props.themeType}
					title="Datenpunkt wählen"
					selected={pickFor.field === 'windowIds' ? '' : (rooms[pickFor.room]?.[pickFor.field] ?? '')}
					onClose={() => setPickFor(null)}
					onOk={selectedId => {
						const id = (Array.isArray(selectedId) ? selectedId[0] : selectedId) ?? '';
						const ids = rooms[pickFor.room]?.windowIds ?? [];
						if (pickFor.field === 'windowIds') {
							onChange(
								patchRoom(rooms, pickFor.room, {
									windowIds: id && !ids.includes(id) ? [...ids, id] : ids,
								}),
							);
						} else {
							onChange(patchRoom(rooms, pickFor.room, { [pickFor.field]: id }));
						}
						setPickFor(null);
					}}
				/>
			)}
		</div>
	);
}
