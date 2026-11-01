import React from 'react';
import { buildNetworkPage, MAX_QR_MODULES, type NetworkPage } from '../../../src/lib/networkpage';
import type { NetworkConfig, PageConfig } from '../../../src/lib/pages';
import { DEFAULT_THEME } from '../../../src/lib/protocol';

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
			<text
				x={74}
				y={42}
				fontSize={26}
				fontWeight={800}
				fill={C.text}
			>
				{page.title}
			</text>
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
				fill="#111111"
			>
				{page.online === undefined ? '' : page.online ? 'ONLINE' : 'OFFLINE'}
			</text>
			<text
				x={LEFT + width - 14}
				y={91}
				fontSize={13}
				fontWeight={700}
				fill="#111111"
				textAnchor="end"
			>
				{page.since}
			</text>
			{[
				{ label: '↓ Download', value: page.down, color: C.info },
				{ label: '↑ Upload', value: page.up, color: C.ok },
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
				Geräte online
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
						GAST-WLAN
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
						Tippen für QR-Code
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
	};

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
						<NetworkPreview page={shown} />
					</div>
					<p className="ns-hint">
						Vorschau in Originalgröße mit Beispielwerten. Ohne Datenpunkt bleibt der Platz leer, ohne
						Netzwerkname entfällt der QR-Code und die Werte nutzen die volle Breite.
					</p>
				</div>
				<div className="ns-props">
					<h3>Internet</h3>
					<div className="ns-fields">
						{idField('Online', 'onlineId', 'true = verbunden. Offline hebt das Panel die Seite hervor.')}
						{idField('Online seit', 'sinceId', 'Sekunden oder fertiger Text')}
						{idField('Geräte online', 'devicesId')}
						{idField('Download', 'downId')}
						{idField('Upload', 'upId')}
						<label className="ns-field">
							Einheit der Anzeige
							<input
								value={config.speedUnit ?? ''}
								placeholder="Mbit/s"
								onChange={e => patch({ speedUnit: e.target.value })}
							/>
						</label>
						<label className="ns-field">
							Teilen durch
							<input
								type="number"
								min={0}
								value={config.speedDivide ?? ''}
								placeholder="1"
								onChange={e => patch({ speedDivide: Number(e.target.value) || undefined })}
							/>
							<small>Liefert der Datenpunkt Bit/s, hier 1000000 für Mbit/s eintragen.</small>
						</label>
					</div>
					<h3>Gast-WLAN (QR-Code)</h3>
					<div className="ns-fields">
						<label className="ns-field">
							Netzwerkname (SSID)
							<input
								value={config.ssid ?? ''}
								onChange={e => patch({ ssid: e.target.value })}
							/>
							<small>Leer = kein QR-Code</small>
						</label>
						<label className="ns-field">
							Passwort
							<input
								type="password"
								value={props.password}
								onChange={e => props.onPassword(e.target.value)}
							/>
							<small>Leer = offenes Netz. Wird verschlüsselt gespeichert.</small>
							{tooLong && (
								<small className="ns-warn">
									⚠ Zu lang für einen sauber lesbaren Code auf dem Panel.
								</small>
							)}
						</label>
					</div>
				</div>
			</div>
		</div>
	);
}
