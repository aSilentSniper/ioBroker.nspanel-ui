import { t } from '../../../src/lib/i18n';
import React, { useState } from 'react';

/**
 * Password field the browser does not fill in by itself, with a button to show the input.
 *
 * @param props settings of the element
 * @param props.label text above the field
 * @param props.value current password
 * @param props.onChange handler
 * @param props.children help and warnings below the field
 */
export default function PasswordField(props: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	children?: React.ReactNode;
}): React.JSX.Element {
	const [shown, setShown] = useState(false);
	return (
		<label className="ns-field">
			{props.label}
			<span className="ns-pick">
				<input
					type={shown ? 'text' : 'password'}
					autoComplete="new-password"
					spellCheck={false}
					value={props.value}
					onChange={e => props.onChange(e.target.value)}
				/>
				<button
					type="button"
					className="ns-btn"
					aria-pressed={shown}
					onClick={() => setShown(!shown)}
				>
					{shown ? t('Verbergen') : t('Anzeigen')}
				</button>
			</span>
			{props.children}
		</label>
	);
}
