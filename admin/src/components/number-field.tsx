import React, { useEffect, useState } from 'react';
import { parseNumber } from '../../../src/lib/input';
import { useFieldId } from './field-id';

/**
 * Number input that keeps what is being typed and only passes on allowed values.
 * An emptied field passes on undefined when it is optional, otherwise it goes back to the
 * last value. Not allowed input shows why, right at the field.
 *
 * @param props settings of the element
 * @param props.value current value, undefined when empty
 * @param props.min smallest allowed value
 * @param props.max largest allowed value
 * @param props.integer only whole numbers
 * @param props.optional empty is allowed
 * @param props.placeholder text when empty
 * @param props.onCommit called with the new value, undefined when emptied
 */
export default function NumberField(props: {
	value: number | undefined;
	min?: number;
	max?: number;
	integer?: boolean;
	optional?: boolean;
	placeholder?: string;
	onCommit: (value: number | undefined) => void;
}): React.JSX.Element {
	const { value, onCommit } = props;
	const rule = { min: props.min, max: props.max, integer: props.integer };
	const id = useFieldId();
	const [text, setText] = useState(value === undefined ? '' : String(value));
	const [editing, setEditing] = useState(false);
	// follow changes from outside (other element, undo) while not typing
	useEffect(() => {
		if (!editing) {
			setText(value === undefined ? '' : String(value));
		}
	}, [value, editing]);
	const error = parseNumber(text, rule).error;
	return (
		<>
			<input
				type="text"
				inputMode={props.integer && (props.min ?? -1) >= 0 ? 'numeric' : 'decimal'}
				value={text}
				placeholder={props.placeholder}
				aria-invalid={error ? true : undefined}
				aria-describedby={error ? `${id}-error` : undefined}
				onFocus={() => setEditing(true)}
				onChange={e => {
					setText(e.target.value);
					const number = parseNumber(e.target.value, rule).value;
					if (number !== undefined) {
						onCommit(number);
					}
				}}
				onBlur={() => {
					setEditing(false);
					if (text.trim() === '' && props.optional) {
						onCommit(undefined);
					} else if (parseNumber(text, rule).value === undefined) {
						setText(value === undefined ? '' : String(value));
					}
				}}
			/>
			{error && (
				<small
					id={`${id}-error`}
					className="ns-warn"
					role="alert"
				>
					⚠ {error}
				</small>
			)}
		</>
	);
}
