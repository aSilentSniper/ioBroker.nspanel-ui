import { t } from '../../../src/lib/i18n';
/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import React, { useEffect, useRef, useState } from 'react';

export interface Question {
	title: string;
	text: string;
	/** text of the button that does it, says what happens: "Löschen" */
	ok: string;
	/** nothing gets lost (update, import): the button in the accent color instead of red */
	safe?: boolean;
	run: () => void;
}

/**
 * The question in the look of the admin. Cancel has the focus, Escape and a click beside it cancel,
 * Tab stays inside.
 *
 * @param props question and answer
 * @param props.question what is asked
 * @param props.onClose true when it should be done
 */
function ConfirmDialog(props: { question: Question; onClose: (ok: boolean) => void }): React.JSX.Element {
	const { question, onClose } = props;
	const cancel = useRef<HTMLButtonElement>(null);
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const before = document.activeElement as HTMLElement | null;
		cancel.current?.focus();
		// back to where the user was, e.g. the delete button
		return () => before?.focus?.();
	}, []);
	const keys = (e: React.KeyboardEvent): void => {
		if (e.key === 'Escape') {
			e.stopPropagation();
			onClose(false);
		}
		if (e.key === 'Tab') {
			const buttons = Array.from(box.current?.querySelectorAll('button') ?? []);
			const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
			const next = (index + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
			e.preventDefault();
			buttons[next]?.focus();
		}
	};
	return (
		<div
			className="ns-modal-back"
			onMouseDown={e => e.target === e.currentTarget && onClose(false)}
		>
			<div
				ref={box}
				className="ns-modal"
				role="alertdialog"
				aria-modal="true"
				aria-labelledby="ns-confirm-title"
				aria-describedby="ns-confirm-text"
				onKeyDown={keys}
			>
				<h2 id="ns-confirm-title">{question.title}</h2>
				<p id="ns-confirm-text">{question.text}</p>
				<div className="ns-modal-actions">
					<button
						ref={cancel}
						type="button"
						className="ns-btn"
						onClick={() => onClose(false)}
					>
						{t('Abbrechen')}
					</button>
					<button
						type="button"
						className={`ns-btn ${question.safe ? 'primary' : 'danger-fill'}`}
						onClick={() => onClose(true)}
					>
						{question.ok}
					</button>
				</div>
			</div>
		</div>
	);
}

/**
 * The question before something that cannot be taken back.
 *
 * @returns function that asks, and the dialog to render
 */
export function useConfirm(): [(question: Question) => void, React.JSX.Element | null] {
	const [question, setQuestion] = useState<Question | null>(null);
	const dialog = question && (
		<ConfirmDialog
			question={question}
			onClose={ok => {
				setQuestion(null);
				if (ok) {
					question.run();
				}
			}}
		/>
	);
	return [setQuestion, dialog];
}
