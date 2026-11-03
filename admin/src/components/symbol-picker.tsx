import React, { useState } from 'react';
import { symbolGlyph, SYMBOLS } from '../../../src/lib/symbols';

interface Props {
	label: string;
	value: string | undefined;
	/** text of the choice for no symbol */
	none: string;
	onChange: (name: string | undefined) => void;
}

/**
 * Chooses a symbol of the panel font by looking at it.
 *
 * @param props current symbol and change handler
 */
export default function SymbolPicker(props: Props): React.JSX.Element {
	const { label, value, none, onChange } = props;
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
				{value ?? none}
			</button>
			{open && (
				<div className="ns-symbols">
					<input
						value={search}
						placeholder="Suchen, z. B. lamp, fan, door"
						aria-label="Symbol suchen"
						onChange={e => setSearch(e.target.value)}
					/>
					<div className="ns-symbol-grid">
						<button
							type="button"
							title={none}
							aria-label={none}
							className={value ? '' : 'on'}
							onClick={() => choose(undefined)}
						>
							✕
						</button>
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
