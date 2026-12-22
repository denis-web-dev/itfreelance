import { useRef } from 'react';
import clsx from 'clsx';
import { ACCEPT, mergeFiles } from '../../utils/files';
import styles from './AttachButton.module.css';

/**
 * Скрепка: выбор файлов.
 * files: уже выбранные, onChange(новый список), onError(текст или пустая строка)
 */
export default function AttachButton({ files, onChange, onError, disabled = false, className }) {
	const inputRef = useRef(null);

	const handleChange = (e) => {
		const selected = Array.from(e.target.files ?? []);
		e.target.value = ''; // чтобы тот же файл можно было выбрать ещё раз
		if (selected.length === 0) return;

		const result = mergeFiles(files, selected);
		onChange(result.files);
		onError?.(result.error);
	};

	return (
		<>
			<button
				type="button"
				className={clsx(styles.button, className)}
				onClick={() => inputRef.current?.click()}
				disabled={disabled}
				aria-label="Прикрепить файл"
				title="Прикрепить файл"
			>
				<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
					<path
						fill="currentColor"
						d="M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5a2.5 2.5 0 0 1 5 0v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5a2.5 2.5 0 0 0 5 0V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z"
					/>
				</svg>
			</button>
			<input
				ref={inputRef}
				type="file"
				multiple
				accept={ACCEPT}
				className={styles.input}
				onChange={handleChange}
				tabIndex={-1}
				aria-hidden="true"
			/>
		</>
	);
}
