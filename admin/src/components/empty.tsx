import React from 'react';

/**
 * Empty state: one sentence on what the place is for and one button to start.
 *
 * @param props settings of the element
 * @param props.text what can be done here
 * @param props.action label of the button
 * @param props.onAction handler of the button
 * @param props.disabled the button is disabled
 */
export default function Empty(props: {
	text: string;
	action: string;
	onAction: () => void;
	disabled?: boolean;
}): React.JSX.Element {
	return (
		<div className="ns-empty">
			<p>{props.text}</p>
			<button
				type="button"
				className="ns-btn primary"
				disabled={props.disabled}
				onClick={props.onAction}
			>
				{props.action}
			</button>
		</div>
	);
}
