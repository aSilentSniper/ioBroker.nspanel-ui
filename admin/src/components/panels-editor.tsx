import React, { useEffect, useState } from 'react';
import type Connection from '@iobroker/adapter-react/Connection';
import type { PageConfig } from '../../../src/lib/pages';
import {
	GROUP_NAMES,
	newPanel,
	PANEL_GROUPS,
	panelPath,
	panelProblems,
	type PanelEntry,
	type PanelGroup,
} from '../../../src/lib/panelconfig';
import { updateAction, updateProgress } from '../../../src/lib/device';
import { useConfirm } from './confirm';

interface PanelsEditorProps {
	panels: PanelEntry[];
	/** the panel shown in detail */
	selected: PanelEntry;
	onSelect: (id: string) => void;
	onChange: (panels: PanelEntry[]) => void;
	/** turns own settings of an area on or off */
	onOwn: (group: PanelGroup, on: boolean) => void;
	/** pages the selected panel can start on */
	pages: PageConfig[];
	onPick: (current: string, apply: (id: string) => void) => void;
	socket: Connection;
	adapterName: string;
	instance: number;
	/** the adapter does not run: what the panels reported may be old */
	stopped: boolean;
}

type Status = Partial<Record<'online' | 'ip' | 'driver' | 'tft' | 'model' | 'flash', string | number | boolean | null>>;
const STATUS_KEYS = ['online', 'ip', 'driver', 'tft', 'model', 'flash'] as const;

const NO_ANSWER_MS = 5000;

/**
 * List of the panels, and everything that belongs to one panel: topic, start page, buttons, status and updates.
 *
 * @param props panels and change handlers
 */
export default function PanelsEditor(props: PanelsEditorProps): React.JSX.Element {
	const { panels, selected, socket } = props;
	const adapter = `${props.adapterName}.${props.instance}`;
	const [status, setStatus] = useState<Record<string, Status>>({});
	const [shipped, setShipped] = useState<{ tft?: string; driver?: string }>({});
	const [message, setMessage] = useState('');
	const [confirm, confirmDialog] = useConfirm();
	const problems = panelProblems(panels);
	const ids = panels.map(panel => panel.id).join();

	// what the panels report, refreshed every few seconds
	useEffect(() => {
		let alive = true;
		const read = (): void => {
			for (const panel of panels) {
				for (const key of STATUS_KEYS) {
					socket
						.getState(`${adapter}.${panelPath(panel.id)}.info.${key}`)
						.then(state => {
							if (alive) {
								setStatus(old => ({
									...old,
									[panel.id]: { ...old[panel.id], [key]: state?.val ?? undefined },
								}));
							}
						})
						.catch(() => undefined);
				}
			}
		};
		read();
		const timer = setInterval(read, 3000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, [socket, adapter, ids]);

	useEffect(() => {
		ask('versions', {})
			.then(answer => answer && setShipped(answer))
			.catch(() => undefined);
	}, [socket, adapter]);

	/**
	 * Asks the running adapter; a stopped one never answers.
	 *
	 * @param command what to do
	 * @param data its details
	 */
	function ask(command: string, data: Record<string, string>): Promise<Record<string, any> | undefined> {
		return Promise.race([
			socket.sendTo(adapter, command, data) as Promise<Record<string, any> | undefined>,
			new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), NO_ANSWER_MS)),
		]);
	}

	const edit = (change: Partial<PanelEntry>): void =>
		props.onChange(panels.map(panel => (panel.id === selected.id ? { ...panel, ...change } : panel)));

	const add = (from?: PanelEntry): void => {
		const panel = newPanel(panels, from);
		props.onChange([...panels, panel]);
		props.onSelect(panel.id);
	};

	const remove = (): void =>
		confirm({
			title: `Panel „${selected.name}“ entfernen?`,
			text: 'Seine Datenpunkte werden gelöscht.',
			ok: 'Entfernen',
			run: () => {
				const rest = panels.filter(panel => panel.id !== selected.id);
				props.onChange(rest);
				props.onSelect(rest[0].id);
			},
		});

	const update = (what: 'tft' | 'driver'): void =>
		confirm({
			title: `${what === 'tft' ? 'Display-Software' : 'Treiber'} von „${selected.name}“ aktualisieren?`,
			text:
				what === 'tft'
					? 'Das Panel zeigt dabei nichts an und darf nicht vom Strom getrennt werden (ca. 5 Minuten).'
					: 'Tasmota startet dabei neu.',
			ok: 'Aktualisieren',
			run: () => {
				setMessage('');
				void ask('update', { panel: selected.id, what }).then(answer =>
					setMessage(
						!answer
							? 'Keine Antwort: Läuft der Adapter? Neue Panels vorher speichern.'
							: answer.error
								? `Fehler: ${answer.error}`
								: '',
					),
				);
			},
		});

	const shown = status[selected.id] ?? {};
	const progress = updateProgress(shown.flash);
	// the serial bridge: the simulator takes its HMI from the Nextion Editor
	const simulator = String(shown.driver ?? '').startsWith('bridge-');
	const version = (have: string | number | boolean | null | undefined): string =>
		have === undefined || have === '' ? 'unbekannt' : String(have);
	const online = (panel: Status | undefined): string =>
		props.stopped
			? 'unbekannt'
			: !panel || !('online' in panel)
				? 'wird gelesen …'
				: panel.online
					? 'online'
					: 'offline';
	const updateRow = (what: 'tft' | 'driver'): React.JSX.Element[] => {
		const action = updateAction({
			have: shown[what] as string | undefined,
			shipped: shipped[what],
			online: shown.online === true && !props.stopped,
			simulator,
		});
		return [
			<td key="version">
				{version(shown[what])}
				{action.shipped && <em> → {action.shipped} verfügbar</em>}
				{action.current && ' (aktuell)'}
			</td>,
			<td key="action">
				<button
					type="button"
					className={`ns-btn${action.shipped ? ' primary' : ''}`}
					disabled={!!action.reason}
					onClick={() => update(what)}
				>
					{action.label}
				</button>
				{action.reason && <small className="ns-reason">{action.reason}</small>}
			</td>,
		];
	};

	return (
		<>
			<div className="ns-card">
				<h2>Panels</h2>
				<p className="ns-hint">
					Alle Panels dieser Instanz teilen sich die MQTT-Verbindung. Änderungen hier gelten nach dem
					Speichern.
				</p>
				<div className="ns-panels">
					{panels.map(panel => (
						<button
							key={panel.id}
							type="button"
							className={`ns-panel-row${panel.id === selected.id ? ' on' : ''}`}
							onClick={() => props.onSelect(panel.id)}
						>
							<span className={`ns-dot${status[panel.id]?.online ? ' ok' : ''}`} />
							<b>{panel.name || panel.id}</b>
							<small>{panel.topic || 'kein Topic'}</small>
							{problems[panel.id] ? (
								<em>{problems[panel.id]}</em>
							) : (
								<small>
									{status[panel.id]?.online && !props.stopped
										? status[panel.id]?.ip || 'online'
										: online(status[panel.id])}
								</small>
							)}
						</button>
					))}
				</div>
				<div className="ns-actions">
					<button
						type="button"
						className="ns-btn"
						onClick={() => add()}
					>
						＋ Panel
					</button>
					<button
						type="button"
						className="ns-btn"
						onClick={() => add(selected)}
					>
						Kopie von „{selected.name}“
					</button>
					<button
						type="button"
						className="ns-btn danger"
						disabled={panels.length <= 1}
						onClick={remove}
					>
						Entfernen
					</button>
				</div>
				{panels.length <= 1 && (
					<small className="ns-reason">Das letzte Panel lässt sich nicht entfernen.</small>
				)}
			</div>

			<div className="ns-card">
				<h2>{selected.name || selected.id}</h2>
				<div className="ns-grid">
					<label className="ns-field">
						Name
						<input
							value={selected.name}
							onChange={e => edit({ name: e.target.value })}
						/>
					</label>
					<label className="ns-field">
						Panel-Topic
						<input
							value={selected.topic}
							onChange={e => edit({ topic: e.target.value.trim() })}
						/>
						<small>Tasmota-Topic des Panels</small>
					</label>
					<label className="ns-field">
						Startseite
						<select
							value={selected.startPage}
							onChange={e => edit({ startPage: e.target.value })}
						>
							<option value="plan">Grundriss</option>
							<option value="menu">Menü</option>
							{props.pages.map(page => (
								<option
									key={page.id}
									value={`page:${page.id}`}
								>
									{page.name}
								</option>
							))}
						</select>
						<small>Hier startet das Panel. Die Zeiten dazu stehen unter Anzeige.</small>
					</label>
					<label className="ns-field">
						Temperatur-Korrektur (°C)
						<input
							type="number"
							step="0.1"
							value={selected.tempOffset ?? 0}
							onChange={e => edit({ tempOffset: Number(e.target.value) })}
						/>
						<small>Der Fühler sitzt hinter dem Display und misst zu viel, z. B. -2.</small>
					</label>
				</div>
			</div>

			{panels.length > 1 && (
				<div className="ns-card">
					<h2>Eigen oder gemeinsam</h2>
					<p className="ns-hint">
						Standard ist „gemeinsam“: Das Panel nutzt die Einstellungen aller Panels. Eingeschaltet bekommt
						es eine eigene Kopie, die du getrennt ändern kannst. Ausschalten verwirft die Kopie.
					</p>
					{GROUP_NAMES.map(group => (
						<div
							key={group}
							className="ns-switchrow"
						>
							<span>{PANEL_GROUPS[group].label}: eigene Einstellungen</span>
							<button
								type="button"
								role="switch"
								aria-checked={!!selected.own[group]}
								aria-label={`${PANEL_GROUPS[group].label}: eigene Einstellungen`}
								className={`ns-switch${selected.own[group] ? ' on' : ''}`}
								onClick={() => props.onOwn(group, !selected.own[group])}
							>
								<span />
							</button>
						</div>
					))}
				</div>
			)}

			<div className="ns-card">
				<h2>Status und Update</h2>
				<table className="ns-status-table">
					<tbody>
						<tr>
							<th>Verbindung</th>
							<td>{props.stopped ? 'unbekannt, der Adapter läuft nicht' : online(shown)}</td>
							<td />
						</tr>
						<tr>
							<th>IP-Adresse</th>
							<td>{version(shown.ip)}</td>
							<td />
						</tr>
						<tr>
							<th>Display-Modell</th>
							<td>{version(shown.model)}</td>
							<td />
						</tr>
						<tr>
							<th>Display</th>
							{updateRow('tft')}
						</tr>
						<tr>
							<th>Treiber</th>
							{updateRow('driver')}
						</tr>
					</tbody>
				</table>
				{progress && (
					<div
						className={`ns-progress ${progress.state}`}
						role="progressbar"
						aria-label={progress.label}
						aria-valuenow={progress.percent}
					>
						<div>
							<span>{progress.label}</span>
							{progress.state === 'running' && progress.percent !== undefined && (
								<b>{progress.percent} %</b>
							)}
						</div>
						{progress.state !== 'error' && (
							<i>
								<u
									className={progress.percent === undefined ? 'waiting' : ''}
									style={{ width: `${progress.percent ?? 30}%` }}
								/>
							</i>
						)}
					</div>
				)}
				{message && (
					<div
						className="ns-error"
						role="alert"
					>
						{message}
					</div>
				)}
			</div>

			<div className="ns-card">
				<h2>Tasten und Relais</h2>
				<p className="ns-hint">
					Tasten und Relais laufen getrennt: Eine Taste schaltet kein Relais von allein. Unter{' '}
					<code>{panelPath(selected.id)}</code> liegen die Datenpunkte <code>button1</code>,{' '}
					<code>button2</code> (Wert single, double, triple oder long) und <code>relay1</code>,{' '}
					<code>relay2</code> (schaltbar). Wer will, koppelt hier eine Taste an ein Relais und/oder einen
					beliebigen Datenpunkt. Die Taste und die Geste (kurz, doppelt, lang) gelten für beides.
				</p>
				<div className="ns-grid">
					{([1, 2] as const).map(index => {
						const target = `button${index}Target` as const;
						const gesture = `button${index}Gesture` as const;
						const state = `button${index}State` as const;
						return (
							<React.Fragment key={index}>
								<label className="ns-field">
									{`Taste ${index} schaltet`}
									<select
										value={selected[target]}
										onChange={e => edit({ [target]: e.target.value })}
									>
										<option value="none">nichts (nur Datenpunkt)</option>
										<option value="1">Relais 1</option>
										<option value="2">Relais 2</option>
									</select>
								</label>
								<label className="ns-field">
									{`bei Taste ${index}`}
									<select
										value={selected[gesture]}
										onChange={e => edit({ [gesture]: e.target.value })}
									>
										<option value="single">kurz drücken</option>
										<option value="double">zweimal drücken</option>
										<option value="long">lang drücken</option>
									</select>
								</label>
								<div
									className="ns-field"
									style={{ gridColumn: '1 / -1' }}
								>
									{`Taste ${index} schaltet zusätzlich Datenpunkt (umschalten)`}
									<div className="ns-pick">
										<input
											value={selected[state]}
											placeholder="leer = keiner"
											onChange={e => edit({ [state]: e.target.value })}
										/>
										<button
											type="button"
											onClick={() => props.onPick(selected[state], id => edit({ [state]: id }))}
										>
											…
										</button>
									</div>
								</div>
							</React.Fragment>
						);
					})}
				</div>
			</div>
			{confirmDialog}
		</>
	);
}
