import React from 'react';
import type { PageConfig, ScreenConfig } from '../../../src/lib/pages';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import {
	buildScreenPage,
	SCENE_TEXT_LETTERS,
	SCENE_TITLE_LETTERS,
	sceneValue,
	type ScreenPage,
} from '../../../src/lib/screenpage';
import { useConfirm } from './confirm';
import EditorHeader from './editor-header';
import IdField from './id-field';
import PreviewFrame from './preview-frame';
import Switch from './switch';
import TextField from './text-field';
import PanelHeader from './panel-header';
import PanelText from './panel-text';
import { useLive } from './live';
import { FONT } from '../../../src/lib/draw';
import { t } from '../../../src/lib/i18n';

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
			<PanelHeader
				title={page.title}
				chip={page.chip}
			/>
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
			<PanelText
				x={34}
				y={116}
				w={234}
				h={20}
				font={FONT.small}
				fill={C.muted}
			>
				{t('Status')}
			</PanelText>
			<PanelText
				x={34}
				y={134}
				w={240}
				h={96}
				font={FONT.num96}
				fill={C.text}
			>
				{page.status}
			</PanelText>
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
						<PanelText
							x={344}
							y={y}
							w={110}
							h={51}
							font={FONT.num24}
							fill={C.text}
						>
							{t(label)}
						</PanelText>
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
					<PanelText
						x={70}
						y={244}
						w={380}
						h={32}
						font={FONT.num24}
						fill={C.onAccent}
					>
						{page.scene.title}
					</PanelText>
					<PanelText
						x={70}
						y={276}
						w={380}
						h={22}
						font={FONT.small}
						fill={C.onAccent}
					>
						{page.scene.text}
					</PanelText>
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
	const live = useLive();
	const shown = buildScreenPage(page.name, config, id => live(id) ?? null);
	const [confirm, confirmDialog] = useConfirm();

	const idField = (label: string, value: string, set: (id: string) => void, help?: string): React.JSX.Element => (
		<IdField
			label={label}
			value={value}
			onChange={set}
			onPick={onPick}
			help={help}
		/>
	);

	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={onBack}
			/>
			<div className="ns-editor">
				<div>
					<PreviewFrame>
						<ScreenPreview page={shown} />
					</PreviewFrame>
					<p className="ns-hint">
						{t(
							'Vorschau des Panels, vergrößert, mit Live-Werten. Knöpfe ohne Datenpunkt fehlen auf dem Panel.',
						)}
					</p>
				</div>
				<div className="ns-props">
					<h3>{t('Leinwand')}</h3>
					<label className="ns-field">
						{t('Raum (oben rechts)')}
						<input
							value={config.room ?? ''}
							placeholder={t('Wohnzimmer')}
							onChange={e => patch({ room: e.target.value })}
						/>
					</label>
					{idField(
						t('Status'),
						config.stateId ?? '',
						id => patch({ stateId: id }),
						t('true = unten, oder Position 0 bis 100 (100 = unten)'),
					)}
					{idField(
						t('Knopf HOCH (optional)'),
						config.upId ?? '',
						id => patch({ upId: id }),
						t('Wird auf true gesetzt, sonst schreibt der Knopf den Status'),
					)}
					{idField(
						t('Knopf RUNTER (optional)'),
						config.downId ?? '',
						id => patch({ downId: id }),
						t('Wird auf true gesetzt, sonst schreibt der Knopf den Status'),
					)}
					{idField(
						t('Knopf STOPP (optional)'),
						config.stopId ?? '',
						id => patch({ stopId: id }),
						t('Wird auf true gesetzt, ohne ihn gibt es keinen Stopp-Knopf'),
					)}
					<Switch
						label={t('Umgekehrt zählen')}
						help={t('Der Status meldet true oder 100 = oben')}
						on={!!config.invert}
						onChange={on => patch({ invert: on })}
					/>
					<h3>{t('Szene (großer Knopf unten)')}</h3>
					<TextField
						label={t('Titel')}
						value={config.sceneTitle}
						limit={SCENE_TITLE_LETTERS}
						placeholder={t('KINOMODUS')}
						onChange={sceneTitle => patch({ sceneTitle })}
					/>
					<TextField
						label={t('Text darunter')}
						value={config.sceneText}
						limit={SCENE_TEXT_LETTERS}
						placeholder={t('Leinwand runter · Licht 10 % · Rollos zu')}
						onChange={sceneText => patch({ sceneText })}
					/>
					<p className="ns-hint">
						{t(
							'Ein Tipp auf den Knopf setzt alle Datenpunkte unten. Werte wie true, false oder 10 werden als Schalter und Zahl geschrieben. Ohne Einträge fehlt der Knopf.',
						)}
					</p>
					{scene.map((entry, i) => (
						<React.Fragment key={i}>
							{idField(t('Datenpunkt %s', i + 1), entry.id, id =>
								setScene(scene.map((old, j) => (j === i ? { ...old, id } : old))),
							)}
							<div className="ns-field">
								{t('Wert')}
								<div className="ns-pick">
									<input
										aria-label={t('Wert für Datenpunkt %s', i + 1)}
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
										className="ns-btn"
										title={t('Eintrag löschen')}
										aria-label={t('Eintrag %s löschen', entry.id || i + 1)}
										onClick={() => {
											const remove = (): void => setScene(scene.filter((_, j) => j !== i));
											if (entry.id) {
												confirm({
													title: t('Eintrag löschen?'),
													text: t('Die Szene setzt %s dann nicht mehr.', entry.id),
													ok: t('Löschen'),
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
						{t('＋ Datenpunkt')}
					</button>
				</div>
			</div>
			{confirmDialog}
		</div>
	);
}
