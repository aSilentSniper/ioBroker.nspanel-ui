import { t } from '../../../src/lib/i18n';
import React, { useState } from 'react';
import { buildBackup, parseBackup } from '../../../src/lib/backup';
import { useConfirm } from './confirm';

interface Props {
	/** the adapter settings */
	native: Record<string, any>;
	/** why the stored floor plan cannot be read */
	roomsError?: string;
	onImport: (entries: [string, any][]) => void;
}

/**
 * Saves the settings as a file and brings them back. Nothing changes until the file is checked and confirmed.
 *
 * @param props settings and import handler
 */
export default function BackupEditor(props: Props): React.JSX.Element {
	const [text, setText] = useState('');
	const [done, setDone] = useState('');
	const [confirm, confirmDialog] = useConfirm();
	const parsed = parseBackup(text);

	const save = (): void => {
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([buildBackup(props.native)], { type: 'application/json' }));
		link.download = `nspanel-ui-${new Date().toISOString().slice(0, 10)}.json`;
		link.click();
		URL.revokeObjectURL(link.href);
	};

	const load = (file: File | undefined): void => {
		setDone('');
		void file?.text().then(setText);
	};

	const restore = (): void => {
		const { settings, summary } = parsed;
		if (settings) {
			confirm({
				title: t('Sicherung importieren?'),
				text: t(
					'%s. Das ersetzt die Bereiche, die in der Sicherung stehen. Verbindung, Passwörter und PIN bleiben.',
					summary,
				),
				ok: t('Importieren'),
				safe: true,
				run: () => {
					props.onImport(Object.entries(settings));
					setText('');
					setDone(t('Importiert: %s. Wirksam wird es erst mit Speichern.', summary));
				},
			});
		}
	};

	return (
		<>
			<div className="ns-card">
				<h2>{t('Sichern')}</h2>
				<p className="ns-hint">
					{t(
						'Speichert Panels, Grundriss, Seiten, Anzeige, Meldungen und Wetter als Datei. Verbindung, Passwörter und PIN sind nicht enthalten.',
					)}
				</p>
				{props.roomsError && (
					<div
						className="ns-error"
						role="alert"
					>
						{t('Der gespeicherte Grundriss ist ungültig (')}
						{props.roomsError}
						{t('). Er landet unverändert in der Sicherung und lässt sich so nicht wieder importieren.')}
					</div>
				)}
				<button
					type="button"
					className="ns-btn primary"
					onClick={save}
				>
					{t('Sicherung herunterladen')}
				</button>
			</div>
			<div className="ns-card">
				<h2>{t('Importieren')}</h2>
				<p className="ns-hint">
					{t(
						'Datei wählen oder Inhalt einfügen. Geändert wird erst nach der Prüfung und deiner Bestätigung. Auch die Grundriss-Liste älterer Versionen wird gelesen.',
					)}
				</p>
				<div className="ns-stack">
					<label className="ns-field">
						{t('Sicherungsdatei')}
						<input
							type="file"
							accept=".json,application/json"
							onChange={e => load(e.target.files?.[0])}
						/>
					</label>
					<label className="ns-field">
						{t('Oder Inhalt einfügen')}
						<textarea
							rows={10}
							value={text}
							onChange={e => {
								setDone('');
								setText(e.target.value);
							}}
						/>
					</label>
					{text.trim() !== '' && parsed.error && (
						<div
							className="ns-error"
							role="alert"
						>
							{parsed.error} {t('Es wurde nichts geändert.')}
						</div>
					)}
					{parsed.settings && (
						<p className="ns-hint">
							{t('Geprüft:')} {parsed.summary}.
						</p>
					)}
					{done && (
						<p
							className="ns-hint"
							role="status"
						>
							{done}
						</p>
					)}
					<button
						type="button"
						className="ns-btn primary"
						disabled={!parsed.settings}
						onClick={restore}
					>
						{t('Importieren')}
					</button>
				</div>
			</div>
			{confirmDialog}
		</>
	);
}
