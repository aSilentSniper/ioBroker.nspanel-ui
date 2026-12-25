import { t } from '../../../src/lib/i18n';
import React from 'react';
import {
	buildNetworkPage,
	isComplete,
	isOnlyQr,
	MAX_QR_MODULES,
	networkMessages,
	valueMessages,
	type NetworkPage,
} from '../../../src/lib/networkpage';
import type { NetworkConfig, PageConfig } from '../../../src/lib/pages';
import { DEFAULT_THEME, INK_ON_COLOR } from '../../../src/lib/protocol';
import EditorHeader from './editor-header';
import IdField from './id-field';
import PreviewFrame from './preview-frame';
import NumberField from './number-field';
import PasswordField from './password-field';
import PanelHeader from './panel-header';
import PanelText from './panel-text';
import { useLive } from './live';
import { shape } from './drawn-preview';
import { ALIGN, FONT, themeOf } from '../../../src/lib/draw';

interface Props {
	page: PageConfig;
	accent: string;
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
 * The big code, from the same rows as the panel.
 *
 * @param props content
 * @param props.page the page
 */
function BigCode(props: { page: NetworkPage }): React.JSX.Element {
	const [texts, ...rows] = networkMessages(props.page, true).map(message => message.split('~').slice(2));
	const lines = [
		{ text: texts[0], y: 120, h: 32, font: FONT.num24, fill: C.text },
		{ text: texts[1], y: 156, h: 22, font: FONT.small, fill: C.muted },
		{ text: texts[2], y: 182, h: 22, font: FONT.small, fill: C.accent },
	];
	return (
		<g>
			<rect
				x={LEFT}
				y={64}
				width={240}
				height={240}
				rx={14}
				fill={C.text}
			/>
			<path
				shapeRendering="crispEdges"
				fill="#000"
				d={rows
					.map(([x, y, scale, , bits]) =>
						[...bits]
							.map((bit, i) =>
								bit === '1'
									? `M${Number(x) + i * Number(scale)} ${Number(y)}h${scale}v${scale}h-${scale}z`
									: '',
							)
							.join(''),
					)
					.join('')}
			/>
			{lines.map(line => (
				<PanelText
					key={line.y}
					x={276}
					y={line.y}
					w={184}
					h={line.h}
					font={line.font}
					fill={line.fill}
				>
					{line.text}
				</PanelText>
			))}
		</g>
	);
}

/**
 * The page in original size, drawn from the same data as the panel.
 *
 * @param props content of the page
 * @param props.page content
 * @param props.accent accent color
 */
export function NetworkPreview(props: { page: NetworkPage; accent: string }): React.JSX.Element {
	const { page } = props;
	const width = page.qr ? 264 : 440;
	const cardWidth = (width - 8) / 2;
	const bar = page.online ? C.ok : C.warn;
	return (
		<svg
			width={480}
			height={320}
			viewBox="0 0 480 320"
			style={{ background: C.bg, fontFamily: 'Manrope, sans-serif' }}
		>
			<PanelHeader title={page.title} />
			{isOnlyQr(page) ? (
				<BigCode page={page} />
			) : (
				!isComplete(page) && valueMessages(page, themeOf(props.accent)).map(shape)
			)}
			{isComplete(page) && (
				<>
					<rect
						x={LEFT}
						y={64}
						width={width}
						height={44}
						rx={14}
						fill={bar}
					/>
					<PanelText
						x={LEFT + 14}
						y={64}
						w={120}
						h={44}
						font={FONT.num24}
						fill={INK_ON_COLOR}
					>
						{page.online ? t('ONLINE') : t('OFFLINE')}
					</PanelText>
					<PanelText
						x={LEFT + width - 134}
						y={64}
						w={120}
						h={44}
						font={FONT.small}
						fill={INK_ON_COLOR}
						align={ALIGN.right}
					>
						{page.since}
					</PanelText>
					{[
						{ label: t('Download'), arrow: 'M5 0v10M1 6l4 4 4-4', value: page.down, color: C.info },
						{ label: t('Upload'), arrow: 'M5 10V0M1 4l4-4 4 4', value: page.up, color: C.ok },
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
								<path
									d={card.arrow}
									transform={`translate(${x + 12} 131)`}
									stroke={card.color}
									strokeWidth={2}
									fill="none"
								/>
								<PanelText
									x={x + 28}
									y={124}
									w={cardWidth - 40}
									h={22}
									font={FONT.small}
									fill={C.muted}
								>
									{card.label}
								</PanelText>
								<PanelText
									x={x + 12}
									y={148}
									w={cardWidth - 24}
									h={52}
									font={FONT.num48}
									fill={card.color}
								>
									{card.value}
								</PanelText>
								<PanelText
									x={x + 12}
									y={206}
									w={cardWidth - 24}
									h={22}
									font={FONT.small}
									fill={C.muted}
								>
									{page.unit}
								</PanelText>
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
					<PanelText
						x={LEFT + 14}
						y={252}
						w={150}
						h={52}
						font={FONT.small}
						fill={C.muted}
					>
						{t('Geräte online')}
					</PanelText>
					<PanelText
						x={LEFT + width - 124}
						y={252}
						w={110}
						h={52}
						font={FONT.num32}
						fill={C.accent}
						align={ALIGN.right}
					>
						{page.devices}
					</PanelText>
				</>
			)}
			{page.qr && !isOnlyQr(page) && (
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
					<PanelText
						x={292}
						y={150}
						w={168}
						h={28}
						font={FONT.num24}
						fill={C.text}
						align={ALIGN.center}
					>
						{t('GAST-WLAN')}
					</PanelText>
					<PanelText
						x={292}
						y={180}
						w={168}
						h={22}
						font={FONT.small}
						fill={C.muted}
						align={ALIGN.center}
					>
						{page.ssid}
					</PanelText>
					<PanelText
						x={292}
						y={252}
						w={168}
						h={22}
						font={FONT.small}
						fill={C.accent}
						align={ALIGN.center}
					>
						{t('Tippen für QR-Code')}
					</PanelText>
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
	const live = useLive();
	const shown = buildNetworkPage(page.name, { ...config, password: props.password }, id => live(id) ?? null);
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
						<NetworkPreview
							page={shown}
							accent={props.accent}
						/>
					</PreviewFrame>
					<p className="ns-hint">
						{t(
							'Vorschau des Panels, vergrößert, mit Live-Werten. Was keinen Datenpunkt hat, entfällt, der Rest nutzt den Platz. Ist nur das Gast-WLAN eingerichtet, steht der QR-Code gleich groß da.',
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
