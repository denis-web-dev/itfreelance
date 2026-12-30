import { useId, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import styles from './SelectField.module.css';

const normalize = (text) => text.toLowerCase().replace(/ё/g, 'е');

// Показываем не больше стольких вариантов: в списке городов их около тысячи двухсот
const MAX_VISIBLE = 100;

/**
 * Поле с вводом и подсказками: можно печатать, а список показывает подходящие варианты.
 * Значением становится только пункт из списка (свой текст сохранить нельзя).
 * options: массив строк; value: выбранная строка; onChange(строка)
 */
export default function SelectField({
	label,
	options,
	value,
	onChange,
	onBlur,
	error,
	placeholder = 'Начните вводить',
	className,
}) {
	const id = useId();
	const listId = `${id}-list`;
	const wrapperRef = useRef(null);
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState(null); // null: в поле выбранное значение, а не набранный текст
	const [active, setActive] = useState(0);

	const message = typeof error === 'string' ? error : error?.message;
	const current = value ?? '';
	const text = query ?? current;

	// Названия готовим один раз, а не при каждом нажатии клавиши
	const normalizedOptions = useMemo(() => options.map(normalize), [options]);

	// Подходит вариант, в котором есть все набранные слова (регистр и «ё» не важны)
	const filtered = useMemo(() => {
		const words = normalize(query ?? '')
			.split(/\s+/)
			.filter(Boolean);
		if (words.length === 0) return options;
		return options.filter((_, index) =>
			words.every((word) => normalizedOptions[index].includes(word)),
		);
	}, [options, normalizedOptions, query]);

	const visible = filtered.slice(0, MAX_VISIBLE);

	const choose = (option) => {
		onChange(option);
		setQuery(null);
		setOpen(false);
	};

	const openList = () => {
		if (open) return;
		const selected = options.indexOf(current);
		setActive(selected >= 0 && selected < MAX_VISIBLE ? selected : 0);
		setOpen(true);
	};

	const handleChange = (e) => {
		setQuery(e.target.value);
		setActive(0);
		setOpen(true);
	};

	const handleKeyDown = (e) => {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (!open) openList();
			else setActive((index) => Math.min(index + 1, visible.length - 1));
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			setActive((index) => Math.max(index - 1, 0));
		} else if (e.key === 'Enter' && open) {
			// Enter выбирает подсвеченный вариант и не отправляет форму
			e.preventDefault();
			if (visible[active]) choose(visible[active]);
		} else if (e.key === 'Escape' && open) {
			e.preventDefault();
			setOpen(false);
			setQuery(null);
		}
	};

	// Фокус ушёл из поля: набранный текст превращается в выбор или отбрасывается
	const handleBlur = (e) => {
		if (wrapperRef.current?.contains(e.relatedTarget)) return;
		setOpen(false);

		if (query !== null) {
			const typed = normalize(query.trim());
			const exact = options[normalizedOptions.indexOf(typed)];
			if (exact) onChange(exact);
			else if (typed === '') onChange('');
			else if (filtered.length === 1) onChange(filtered[0]);
			setQuery(null);
		}
		onBlur?.();
	};

	return (
		<div className={clsx(styles.field, className)} ref={wrapperRef} onBlur={handleBlur}>
			<label className={styles.label} htmlFor={id}>
				{label}
			</label>

			<div className={styles.control}>
				<input
					id={id}
					type="text"
					role="combobox"
					className={clsx(styles.input, message && styles.invalid)}
					value={text}
					placeholder={placeholder}
					autoComplete="off"
					aria-expanded={open}
					aria-controls={listId}
					aria-autocomplete="list"
					aria-activedescendant={open && visible[active] ? `${id}-option-${active}` : undefined}
					aria-invalid={Boolean(message)}
					onChange={handleChange}
					onFocus={openList}
					onClick={openList}
					onKeyDown={handleKeyDown}
				/>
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

				{open && (
					// onMouseDown: клик по варианту не должен снимать фокус с поля
					<ul
						id={listId}
						role="listbox"
						className={styles.list}
						onMouseDown={(e) => e.preventDefault()}
					>
						{filtered.length === 0 && <li className={styles.empty}>Ничего не найдено</li>}
						{visible.map((option, index) => (
							<li
								key={option}
								id={`${id}-option-${index}`}
								role="option"
								aria-selected={option === current}
								className={clsx(
									styles.option,
									index === active && styles.optionActive,
									option === current && styles.optionSelected,
								)}
								ref={
									index === active ? (el) => el?.scrollIntoView?.({ block: 'nearest' }) : undefined
								}
								onMouseEnter={() => setActive(index)}
								onClick={() => choose(option)}
							>
								{option}
							</li>
						))}
						{filtered.length > visible.length && (
							<li className={styles.more} role="presentation">
								Показаны первые {MAX_VISIBLE} из {filtered.length}. Продолжайте вводить
							</li>
						)}
					</ul>
				)}
			</div>

			{message && (
				<p className={styles.error} role="alert">
					{message}
				</p>
			)}
		</div>
	);
}
