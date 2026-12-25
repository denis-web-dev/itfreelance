import { useId } from 'react';
import clsx from 'clsx';
import styles from './SelectField.module.css';

/**
 * Выпадающий список для формы (системный: на телефоне открывается удобное окно выбора,
 * на компьютере работает ввод первых букв). options: массив строк.
 * Старое значение «от руки», которого нет в списке, показывается серым, и сохранить его нельзя:
 * человек выбирает новое из списка
 */
export default function SelectField({
	label,
	options,
	value,
	onChange,
	onBlur,
	error,
	placeholder = 'Выберите',
	className,
}) {
	const id = useId();
	const hasValue = Boolean(value);
	const isLegacy = hasValue && !options.includes(value);
	const message = typeof error === 'string' ? error : error?.message;

	return (
		<div className={clsx(styles.field, className)}>
			<label className={styles.label} htmlFor={id}>
				{label}
			</label>

			<div className={styles.control}>
				<select
					id={id}
					className={clsx(styles.select, !hasValue && styles.empty, message && styles.invalid)}
					value={value || ''}
					onChange={(e) => onChange(e.target.value)}
					onBlur={onBlur}
					aria-invalid={Boolean(message)}
				>
					<option value="">{placeholder}</option>
					{isLegacy && (
						<option value={value} disabled>
							{value} (выберите из списка)
						</option>
					)}
					{options.map((option) => (
						<option key={option} value={option}>
							{option}
						</option>
					))}
				</select>
				<svg className={styles.caret} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
					<path
						d="M7 10l5 5 5-5"
						fill="none"
						stroke="#1a1a1a"
						strokeWidth="2.5"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</svg>
			</div>

			{message && (
				<p className={styles.error} role="alert">
					{message}
				</p>
			)}
		</div>
	);
}
