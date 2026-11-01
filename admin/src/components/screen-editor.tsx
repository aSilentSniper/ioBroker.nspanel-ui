import React from 'react';
import type { PageConfig, ScreenConfig } from '../../../src/lib/pages';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import { buildScreenPage, sceneValue, type ScreenPage } from '../../../src/lib/screenpage';
import { useConfirm } from './confirm';

interface Props {
	page: PageConfig;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)', onAccent: 'var(--panel-on-accent)' };
const BUTTONS = [
	{ label: 'HOCH', shape: 'up' },
	{ label: 'STOPP', shape: 'stop' },
	{ label: 'RUNTER', shape: 'down' },
] as const;

/**
 * The page in original size, drawn from the same data as the panel.
 *
 * @param props content of the page
 * @param props.page content
 */
export function ScreenPreview(props: { page: ScreenPage }): React.JSX.Element {
	const { page } = props;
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
			{page.chip && (
				<text
					x={456}
					y={38}
					fontSize={13}
					fontWeight={700}
					fill={C.muted}
					textAnchor="end"
				>
					{page.chip}
				</text>
			)}
			<rect
				x={20}
				y={64}
				width={262}
				height={169}
				rx={14}
				fill={C.tile}
			/>
			<path
				d="M34 80h40M38 80v8M70 80v8M38 90h32M54 90v6"
				fill="none"
				stroke={C.muted}
				strokeWidth={2.4}
				strokeLinecap="round"
			/>
			<text
				x={34}
				y={138}
				fontSize={13}
				fontWeight={700}
				fill={C.muted}
			>
				Status
			</text>
			<text
				x={34}
				y={204}
				fontSize={56}
				fontWeight={800}
				fill={C.text}
			>
				{page.status}
			</text>
			{BUTTONS.map(({ label, shape }, i) => {
				if (shape === 'stop' && !page.canStop) {
					return null;
				}
				const y = 64 + i * 59;
				const cy = y + 25;
				return (
					<g key={label}>
						<rect
							x={290}
							y={y}
							width={170}
							height={51}
							rx={10}
							fill={C.tileAlt}
						/>
						{shape === 'stop' ? (
							<rect
								x={321}
								y={cy - 6}
								width={12}
								height={12}
								fill={C.text}
							/>
						) : (
							<path
								d={
									shape === 'up'
										? `M319 ${cy + 4}L327 ${cy - 4}L335 ${cy + 4}`
										: `M319 ${cy - 4}L327 ${cy + 4}L335 ${cy - 4}`
								}
								fill="none"
								stroke={C.text}
								strokeWidth={2.4}
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
						)}
						<text
							x={344}
							y={cy + 6}
							fontSize={17}
							fontWeight={800}
							fill={C.text}
						>
							{label}
						</text>
					</g>
				);
			})}
			{page.scene && (
				<g>
					<rect
						x={20}
						y={241}
						width={440}
						height={63}
						rx={14}
						fill={C.accent}
					/>
					<circle
						cx={46}
						cy={272}
						r={13}
						fill="none"
						stroke={C.onAccent}
						strokeWidth={2}
					/>
					<path
						d="M42 265l10 7-10 7z"
						fill={C.onAccent}
					/>
					<text
						x={70}
						y={268}
						fontSize={19}
						fontWeight={800}
						fill={C.onAccent}
					>
						{page.scene.title}
					</text>
					<text
						x={70}
						y={288}
						fontSize={12}
						fontWeight={700}
						fill={C.onAccent}
					>
						{page.scene.text}
					</text>
				</g>
			)}
		</svg>
	);
}

/**
 * Settings of the screen page below its preview.
 *
 * @param props page and change handlers
 */
export default function ScreenEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onBack, onPick } = props;
	const config: ScreenConfig = page.screen ?? {};
	const scene = config.scene ?? [];
	const patch = (changes: Partial<ScreenConfig>): void => onPatch({ screen: { ...config, ...changes } });
	const setScene = (next: ScreenConfig['scene']): void => patch({ scene: next });
	const shown = buildScreenPage(page.name, config, () => false);
	const [confirm, confirmDialog] = useConfirm();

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
						<ScreenPreview page={shown} />
					</div>
					<p className="ns-hint">Vorschau in Originalgröße. Knöpfe ohne Datenpunkt fehlen auf dem Panel.</p>
				</div>
				<div className="ns-props">
					<h3>Leinwand</h3>
					<label className="ns-field">
						Raum (oben rechts)
						<input
							value={config.room ?? ''}
							placeholder="Wohnzimmer"
							onChange={e => patch({ room: e.target.value })}
						/>
					</label>
					{idField(
						'Status',
						config.stateId ?? '',
						id => patch({ stateId: id }),
						'true = unten, oder Position 0 bis 100 (100 = unten)',
					)}
					{idField(
						'Knopf HOCH (optional)',
						config.upId ?? '',
						id => patch({ upId: id }),
						'Wird auf true gesetzt, sonst schreibt der Knopf den Status',
					)}
					{idField(
						'Knopf RUNTER (optional)',
						config.downId ?? '',
						id => patch({ downId: id }),
						'Wird auf true gesetzt, sonst schreibt der Knopf den Status',
					)}
					{idField(
						'Knopf STOPP (optional)',
						config.stopId ?? '',
						id => patch({ stopId: id }),
						'Wird auf true gesetzt, ohne ihn gibt es keinen Stopp-Knopf',
					)}
					<div className="ns-switchrow">
						<span>
							Umgekehrt zählen
							<small>Der Status meldet true oder 100 = oben</small>
						</span>
						<button
							type="button"
							role="switch"
							aria-checked={!!config.invert}
							aria-label="Umgekehrt zählen"
							className={`ns-switch${config.invert ? ' on' : ''}`}
							onClick={() => patch({ invert: !config.invert })}
						>
							<span />
						</button>
					</div>
					<h3>Szene (großer Knopf unten)</h3>
					<label className="ns-field">
						Titel
						<input
							value={config.sceneTitle ?? ''}
							placeholder="KINOMODUS"
							onChange={e => patch({ sceneTitle: e.target.value })}
						/>
					</label>
					<label className="ns-field">
						Text darunter
						<input
							value={config.sceneText ?? ''}
							placeholder="Leinwand runter · Licht 10 % · Rollos zu"
							onChange={e => patch({ sceneText: e.target.value })}
						/>
					</label>
					<p className="ns-hint">
						Ein Tipp auf den Knopf setzt alle Datenpunkte unten. Werte wie true, false oder 10 werden als
						Schalter und Zahl geschrieben. Ohne Einträge fehlt der Knopf.
					</p>
					{scene.map((entry, i) => (
						<React.Fragment key={i}>
							{idField(`Datenpunkt ${i + 1}`, entry.id, id =>
								setScene(scene.map((old, j) => (j === i ? { ...old, id } : old))),
							)}
							<div className="ns-field">
								Wert
								<div className="ns-pick">
									<input
										value={String(entry.value ?? '')}
										onChange={e =>
											setScene(
												scene.map((old, j) =>
													j === i ? { ...old, value: sceneValue(e.target.value) } : old,
												),
											)
										}
									/>
									<button
										type="button"
										title="Eintrag entfernen"
										onClick={() => {
											const remove = (): void => setScene(scene.filter((_, j) => j !== i));
											if (entry.id) {
												confirm({
													title: 'Eintrag entfernen?',
													text: `Die Szene setzt ${entry.id} dann nicht mehr.`,
													ok: 'Entfernen',
													run: remove,
												});
											} else {
												remove();
											}
										}}
									>
										✕
									</button>
								</div>
							</div>
						</React.Fragment>
					))}
					<button
						type="button"
						className="ns-btn"
						onClick={() => setScene([...scene, { id: '', value: true }])}
					>
						＋ Datenpunkt
					</button>
				</div>
			</div>
			{confirmDialog}
		</div>
	);
}
