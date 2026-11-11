import { t } from '../../../src/lib/i18n';
import React from 'react';

/**
 * Toolbar of a page editor: back button and title, more buttons as children.
 *
 * @param props settings of the element
 * @param props.title heading
 * @param props.onBack back to the list
 * @param props.backLabel text of the back button
 * @param props.children more buttons on the right
 */
export default function EditorHeader(props: {
	title: string;
	onBack: () => void;
	backLabel?: string;
	children?: React.ReactNode;
}): React.JSX.Element {
	return (
		<div className="ns-toolbar">
			<button
				type="button"
				className="ns-btn"
				onClick={props.onBack}
			>
				{props.backLabel ?? t('← Seiten')}
			</button>
			<span className="ns-sep" />
			<h2 className="ns-title">{props.title}</h2>
			{props.children}
		</div>
	);
}
