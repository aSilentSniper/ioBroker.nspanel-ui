import { t } from '../../../src/lib/i18n';
import React from 'react';
import { buildNetworkPage, MAX_QR_MODULES, type NetworkPage } from '../../../src/lib/networkpage';
import type { NetworkConfig, PageConfig } from '../../../src/lib/pages';
import { DEFAULT_THEME, INK_ON_COLOR } from '../../../src/lib/protocol';
import EditorHeader from './editor-header';
import IdField from './id-field';
import PreviewFrame from './preview-frame';
import NumberField from './number-field';
import PasswordField from './password-field';
import PanelHeader from './panel-header';

interface Props {
	page: PageConfig;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	/** password of the guest network, it is stored encrypted */
	password: string;
	onPassword: (password: string) => void;
}

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)' };
const LEFT = 20;
const QR_CARD = 168;

/**
 * The page in original size, drawn from the same data as the panel.
 *
 * @param props content of the page
 * @param props.page content
 */
export function NetworkPreview(props: { page: NetworkPage }): React.JSX.Element {
	const { page } = props;
	const width = page.qr ? 264 : 440;
	const cardWidth = (width - 8) / 2;
	const bar = page.online === undefined ? C.tile : page.online ? C.ok : C.warn;
	return (
		<svg
			width={480}
			height={320}
			viewBox="0 0 480 320"
			style={{ background: C.bg, fontFamily: 'Manrope, sans-serif' }}
		>
			<PanelHeader title={page.title} />
			<rect
				x={LEFT}
				y={64}
				width={width}
				height={44}
				rx={14}
				fill={bar}
			/>
			<text
				x={LEFT + 14}
				y={92}
				fontSize={17}
				fontWeight={800}
				fill={INK_ON_COLOR}
			>
				{page.online === undefined ? '' : page.online ? 'ONLINE' : 'OFFLINE'}
			</text>
			<text
				x={LEFT + width - 14}
				y={91}
				fontSize={13}
				fontWeight={700}
				fill={INK_ON_COLOR}
				textAnchor="end"
			>
				{page.since}
			</text>
			{[
				{ label: t('↓ Download'), value: page.down, color: C.info },
				{ label: t('↑ Upload'), value: page.up, color: C.ok },
			].map((card, i) => {
				const x = LEFT + i * (cardWidth + 8);
				return (
					<g key={card.label}>
						<rect
							x={x}
							y={116}
							width={cardWidth}
							height={128}
							rx={14}
							fill={C.tile}
						/>
						<text
							x={x + 12}
							y={146}
							fontSize={13}
							fontWeight={700}
							fill={C.muted}
						>
							{card.label}
						</text>
						<text
							x={x + 12}
							y={196}
							fontSize={36}
							fontWeight={800}
							fill={card.color}
						>
							{card.value}
						</text>
						<text
							x={x + 12}
							y={222}
							fontSize={12}
							fontWeight={700}
							fill={C.muted}
						>
							{page.unit}
						</text>
					</g>
				);
			})}
			<rect
				x={LEFT}
				y={252}
				width={width}
				height={52}
				rx={14}
				fill={C.tile}
			/>
			<text
				x={LEFT + 14}
				y={283}
				fontSize={14}
				fontWeight={700}
				fill={C.muted}
			>
				{t('Geräte online')}
			</text>
			<text
				x={LEFT + width - 14}
				y={288}
				fontSize={28}
				fontWeight={800}
				fill={C.accent}
				textAnchor="end"
			>
				{page.devices}
			</text>
			{page.qr && (
				<g>
					<rect
						x={292}
						y={64}
						width={QR_CARD}
						height={240}
						rx={14}
						fill={C.tile}
					/>
					<path
						d="M3 9a14 14 0 0118 0M6 12.5a9 9 0 0112 0M9 16a4.5 4.5 0 016 0M12 19.5h.01"
						transform="translate(360 104) scale(1.33)"
						fill="none"
						stroke={C.info}
						strokeWidth={2}
						strokeLinecap="round"
					/>
					<text
						x={376}
						y={170}
						fontSize={16}
						fontWeight={800}
						fill={C.text}
						textAnchor="middle"
					>
						{t('GAST-WLAN')}
					</text>
					<text
						x={376}
						y={196}
						fontSize={13}
						fontWeight={700}
						fill={C.muted}
						textAnchor="middle"
					>
						{page.ssid}
					</text>
					<text
						x={376}
						y={268}
						fontSize={12}
						fontWeight={700}
						fill={C.accent}
						textAnchor="middle"
					>
						{t('Tippen für QR-Code')}
					</text>
				</g>
			)}
		</svg>
	);
}

/**
 * Settings of the network page below its preview.
 *
 * @param props page and change handlers
 */
export default function NetworkEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onBack, onPick } = props;
	const config: NetworkConfig = page.network ?? {};
	const patch = (changes: Partial<NetworkConfig>): void => onPatch({ network: { ...config, ...changes } });
	const samples: Record<string, boolean | number> = {
		[config.onlineId ?? '']: true,
		[config.sinceId ?? '']: 12 * 86400,
		[config.downId ?? '']: 248 * (config.speedDivide || 1),
		[config.upId ?? '']: 47 * (config.speedDivide || 1),
		[config.devicesId ?? '']: 37,
	};
	const shown = buildNetworkPage(page.name, { ...config, password: props.password }, id => samples[id] ?? null);
	const tooLong = (shown.qr?.length ?? 0) > MAX_QR_MODULES;

	const idField = (label: string, key: keyof NetworkConfig, help?: string): React.JSX.Element => {
		const value = String(config[key] ?? '');
		const set = (id: string): void => patch({ [key]: id });
		return (
			<IdField
				label={label}
				value={value}
				onChange={set}
				onPick={onPick}
				help={help}
			/>
		);
	};

	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={onBack}
			/>
			<div className="ns-editor">
				<div>
					<PreviewFrame>
						<NetworkPreview page={shown} />
					</PreviewFrame>
					<p className="ns-hint">
						{t(
							'Vorschau des Panels, vergrößert, mit Beispielwerten. Ohne Datenpunkt bleibt der Platz leer, ohne Netzwerkname entfällt der QR-Code und die Werte nutzen die volle Breite.',
						)}
					</p>
				</div>
				<div className="ns-props">
					<h3>{t('Internet')}</h3>
					<div className="ns-fields">
						{idField(
							t('Online'),
							'onlineId',
							t('true = verbunden. Offline hebt das Panel die Seite hervor.'),
						)}
						{idField(t('Online seit'), 'sinceId', t('Sekunden oder fertiger Text'))}
						{idField(t('Geräte online'), 'devicesId')}
						{idField(t('Download'), 'downId')}
						{idField(t('Upload'), 'upId')}
						<label className="ns-field">
							{t('Einheit der Anzeige')}
							<input
								value={config.speedUnit ?? ''}
								placeholder="Mbit/s"
								onChange={e => patch({ speedUnit: e.target.value })}
							/>
						</label>
						<label className="ns-field">
							{t('Teilen durch')}
							<NumberField
								value={config.speedDivide}
								min={1}
								optional
								placeholder="1"
								onCommit={value => patch({ speedDivide: value })}
							/>
							<small>{t('Liefert der Datenpunkt Bit/s, hier 1000000 für Mbit/s eintragen.')}</small>
						</label>
					</div>
					<h3>{t('Gast-WLAN (QR-Code)')}</h3>
					<div className="ns-fields">
						<label className="ns-field">
							{t('Netzwerkname (SSID)')}
							<input
								value={config.ssid ?? ''}
								onChange={e => patch({ ssid: e.target.value })}
							/>
							<small>{t('Leer = kein QR-Code')}</small>
						</label>
						<PasswordField
							label={t('Passwort')}
							value={props.password}
							onChange={props.onPassword}
						>
							<small>{t('Leer = offenes Netz. Wird verschlüsselt gespeichert.')}</small>
							{tooLong && (
								<small className="ns-warn">
									{t('⚠ Zu lang für einen sauber lesbaren Code auf dem Panel.')}
								</small>
							)}
						</PasswordField>
					</div>
				</div>
			</div>
		</div>
	);
}
