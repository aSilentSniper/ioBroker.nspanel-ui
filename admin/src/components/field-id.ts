import { useState } from 'react';

let counter = 0;

/**
 * A unique id for label and help text of a field (React 17 has no useId).
 *
 * @returns id that stays the same for the life of the component
 */
export function useFieldId(): string {
	const [id] = useState(() => `ns-f${++counter}`);
	return id;
}
