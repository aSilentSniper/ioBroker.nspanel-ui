import { t } from '../../../src/lib/i18n';
import React, { useState } from 'react';
import { symbolGlyph, SYMBOLS } from '../../../src/lib/symbols';

interface Props {
	label: string;
	value: string | undefined;
	/** text of the choice for no symbol */
	none: string;
	onChange: (name: string | undefined) => void;
	/** fixed pictures offered before the symbols; with them there is no choice for no symbol */
	pictures?: Picture[];
	/** with pictures: back to the picture the page has by default, without an own picture or symbol */
	reset?: Picture;
}

interface Picture {
	name: string;
	label: string;
	node: React.ReactNode;
	/** this picture is the current choice */
	on: boolean;
	choose: () => void;
}

/**
 * Chooses a symbol of the panel font by looking at it.
 *
 * @param props current symbol and change handler
 */
export default function SymbolPicker(props: Props): React.JSX.Element {
	const { label, value, none, onChange, pictures, reset } = props;
	const picture = value ? undefined : (pictures?.find(entry => entry.on) ?? (reset?.on ? reset : undefined));
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState('');
	const shown = SYMBOLS.filter(name => name.includes(search.trim().toLowerCase()));
	const choose = (name: string | undefined): void => {
		onChange(name);
		setOpen(false);
	};
	return (
		<div className="ns-field">
			{label}
			<button
				type="button"
				className="ns-symbol-current"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
			>
				{value && <span className="ns-mdi">{symbolGlyph(value)}</span>}
				{picture?.node}
				{value ?? picture?.label ?? none}
			</button>
			{open && (
				<div className="ns-symbols">
					<input
						value={search}
						placeholder={t('Suchen, z. B. lamp, fan, door')}
						aria-label={t('Symbol suchen')}
						onChange={e => setSearch(e.target.value)}
					/>
					{pictures && (
						<>
							<small>{t('Bilder des Panel-Menüs')}</small>
							<div className="ns-symbol-grid">
								{reset && (
									<button
										type="button"
										title={reset.label}
										aria-label={reset.label}
										className={`ns-symbol-reset${reset.on && !value ? ' on' : ''}`}
										onClick={() => {
											reset.choose();
											setOpen(false);
										}}
									>
										{reset.node} {reset.label}
									</button>
								)}
								{pictures.map(entry => (
									<button
										key={entry.name}
										type="button"
										title={entry.label}
										aria-label={entry.label}
										className={entry.on && !value ? 'on' : ''}
										onClick={() => {
											entry.choose();
											setOpen(false);
										}}
									>
										{entry.node}
									</button>
								))}
							</div>
							<small>{t('Symbole')}</small>
						</>
					)}
					<div className="ns-symbol-grid">
						{!pictures && (
							<button
								type="button"
								title={none}
								aria-label={none}
								className={value ? '' : 'on'}
								onClick={() => choose(undefined)}
							>
								✕
							</button>
						)}
						{shown.map(name => (
							<button
								key={name}
								type="button"
								title={name}
								aria-label={name}
								className={name === value ? 'on ns-mdi' : 'ns-mdi'}
								onClick={() => choose(name)}
							>
								{symbolGlyph(name)}
							</button>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
