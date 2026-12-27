import { Fragment, useState } from 'react';
import {
	Dialog,
	DialogPanel,
	DialogTitle,
	Listbox,
	ListboxButton,
	ListboxOption,
	ListboxOptions,
	Transition,
} from '@headlessui/react';
import clsx from 'clsx';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../../constants/profileOptions';
import base from '../OrdersFilters/OrdersFilters.module.css';
import styles from './FreelancersFilters.module.css';

const RATING_THRESHOLD = 4.8;
const EMPTY_DRAFT = { experience: '', sphere: '', rating: false, search: '' };

// Заданные списки: пустое значение значит «не выбрано»
const EXPERIENCE_OPTIONS = [
	{ label: 'Любой', value: '' },
	...EXPERIENCE_LEVELS.map((value) => ({ label: value, value })),
];
const SPHERE_OPTIONS = [
	{ label: 'Не выбрано', value: '' },
	...FREELANCER_SPHERES.map((value) => ({ label: value, value })),
];

export function FilterSelect({ label, value, options, onChange, className }) {
	const selected = options.find((option) => option.value === value) ?? options[0];

	return (
		<div className={clsx(base.field, className)}>
			<label className={base.label}>{label}</label>

			<Listbox value={selected} onChange={(option) => onChange(option.value)}>
				{({ open }) => (
					<div className={base.dropdown}>
						<ListboxButton className={`${base.button} ${open ? base.buttonOpen : ''}`}>
							<span>{selected.label}</span>
							<span className={`${base.caret} ${open ? base.caretRotate : ''}`}>
								<svg
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="currentColor"
									aria-hidden="true"
								>
									<path
										d="M7 12.3846L12 17L17 12.3846M12 16.359L12 7"
										stroke="#1A1A1A"
										strokeWidth="3"
										strokeLinecap="round"
										strokeLinejoin="round"
									/>
								</svg>
							</span>
						</ListboxButton>

						<Transition
							show={open}
							as={Fragment}
							enter="transition ease-out duration-200"
							enterFrom="opacity-0 translate-y-1"
							enterTo="opacity-100 translate-y-0"
							leave="transition ease-in duration-150"
							leaveFrom="opacity-100 translate-y-0"
							leaveTo="opacity-0 translate-y-1"
						>
							<ListboxOptions className={base.list}>
								{options.map((option) => (
									<ListboxOption key={option.value || 'all'} value={option} className={base.item}>
										{option.label}
									</ListboxOption>
								))}
							</ListboxOptions>
						</Transition>
					</div>
				)}
			</Listbox>
		</div>
	);
}

export function RatingToggle({ checked, onToggle }) {
	return (
		<div className={base.toggleWrap}>
			<button
				type="button"
				className={clsx(base.toggle, styles.toggleBtn, checked ? base.toggleOn : styles.toggleOff)}
				onClick={onToggle}
				aria-pressed={checked}
			>
				<span className={base.toggleKnob} />
			</button>
			<span className={base.toggleLabel}>Рейтинг выше {RATING_THRESHOLD}</span>
		</div>
	);
}

export function SearchIcon() {
	return (
		<svg width="18" height="18" viewBox="0 0 12 13" fill="#7b7b7b" aria-hidden="true">
			<path d="M4.71486 0.363647C7.3188 0.363647 9.42971 2.52187 9.42971 5.18418C9.42971 6.27828 9.0732 7.28725 8.47248 8.09628L11.812 11.5145C12.0629 11.7714 12.0627 12.1876 11.8114 12.4441C11.5602 12.7007 11.1531 12.7004 10.9022 12.4436L7.56312 9.02601C6.77183 9.64021 5.78498 10.0047 4.71486 10.0047C2.11091 10.0047 0 7.84648 0 5.18418C0 2.52187 2.11091 0.363647 4.71486 0.363647ZM4.71486 1.67827C2.82108 1.67827 1.28586 3.2479 1.28586 5.18418C1.28586 7.12045 2.82108 8.69009 4.71486 8.69009C6.60863 8.69009 8.14386 7.12045 8.14386 5.18418C8.14386 3.2479 6.60863 1.67827 4.71486 1.67827Z" />
		</svg>
	);
}

export default function FreelancersFilters({ filters, onChange, onReset }) {
	const [search, setSearch] = useState(filters.search || '');
	const [sheetOpen, setSheetOpen] = useState(false);
	const [draft, setDraft] = useState(EMPTY_DRAFT);

	const ratingOn = Boolean(filters.minRating);
	const hasFilters = Boolean(
		filters.experience || filters.sphere || filters.minRating || filters.search,
	);

	const handleSearch = (e) => {
		e.preventDefault();
		onChange({ search: search.trim() || undefined });
	};

	const handleReset = () => {
		setSearch('');
		onReset();
	};

	// Шторка работает с черновиком: фильтры меняются, только когда нажали «Показать»
	const openSheet = () => {
		setDraft({
			experience: filters.experience || '',
			sphere: filters.sphere || '',
			rating: Boolean(filters.minRating),
			search: filters.search || '',
		});
		setSheetOpen(true);
	};

	const applySheet = () => {
		onChange({
			experience: draft.experience || undefined,
			sphere: draft.sphere || undefined,
			minRating: draft.rating ? RATING_THRESHOLD : undefined,
			search: draft.search.trim() || undefined,
		});
		setSearch(draft.search.trim());
		setSheetOpen(false);
	};

	const patchDraft = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

	return (
		<div className={styles.bar}>
			{/* На широком экране поля стоят в одну строку; на телефоне их заменяет шторка */}
			<div className={styles.inline}>
				<FilterSelect
					label="Опыт работы"
					value={filters.experience || ''}
					options={EXPERIENCE_OPTIONS}
					onChange={(value) => onChange({ experience: value || undefined })}
				/>
				<FilterSelect
					label="Сфера деятельности"
					value={filters.sphere || ''}
					options={SPHERE_OPTIONS}
					onChange={(value) => onChange({ sphere: value || undefined })}
				/>
				<RatingToggle
					checked={ratingOn}
					onToggle={() => onChange({ minRating: ratingOn ? undefined : RATING_THRESHOLD })}
				/>
				{hasFilters && (
					<button type="button" className={styles.reset} onClick={handleReset}>
						Сбросить
					</button>
				)}
			</div>

			<form className={clsx(base.search, styles.search)} onSubmit={handleSearch}>
				<button type="submit" className={base.searchBtn} aria-label="Поиск">
					<SearchIcon />
				</button>
				<input
					type="search"
					className={base.searchInput}
					placeholder="Ключевые слова"
					title="Имя, сфера деятельности, регион или опыт"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					aria-label="Поиск исполнителей"
				/>
			</form>

			<button
				type="button"
				className={clsx(styles.mobileToggle, hasFilters && styles.mobileToggleActive)}
				onClick={openSheet}
				aria-haspopup="dialog"
				aria-label="Фильтры"
			>
				<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
					<path d="M3 7h9.17a3 3 0 0 1 5.66 0H21v2h-3.17a3 3 0 0 1-5.66 0H3V7zm3 8h3.17a3 3 0 0 1 5.66 0H21v2h-6.17a3 3 0 0 1-5.66 0H6v-2z" />
				</svg>
			</button>

			<Dialog open={sheetOpen} onClose={() => setSheetOpen(false)} className={styles.sheetRoot}>
				<div className={styles.backdrop} aria-hidden="true" />
				<div className={styles.sheetContainer}>
					<DialogPanel className={styles.sheet}>
						<div className={styles.handle} aria-hidden="true" />
						<DialogTitle className={styles.srOnly}>Фильтры</DialogTitle>

						<div className={styles.sheetBody}>
							<div className={clsx(base.search, styles.sheetSearch)}>
								<span className={styles.sheetSearchIcon}>
									<SearchIcon />
								</span>
								<input
									type="search"
									className={base.searchInput}
									placeholder="Ключевые слова"
									value={draft.search}
									onChange={(e) => patchDraft({ search: e.target.value })}
									aria-label="Поиск исполнителей"
								/>
							</div>

							<FilterSelect
								className={styles.fullWidth}
								label="Опыт работы"
								value={draft.experience}
								options={EXPERIENCE_OPTIONS}
								onChange={(value) => patchDraft({ experience: value })}
							/>
							<FilterSelect
								className={styles.fullWidth}
								label="Сфера деятельности"
								value={draft.sphere}
								options={SPHERE_OPTIONS}
								onChange={(value) => patchDraft({ sphere: value })}
							/>
							<RatingToggle
								checked={draft.rating}
								onToggle={() => patchDraft({ rating: !draft.rating })}
							/>
						</div>

						{/* Кнопки прижаты к низу шторки и не прокручиваются вместе с полями */}
						<div className={styles.sheetFooter}>
							<button type="button" className={styles.show} onClick={applySheet}>
								Показать
							</button>
							<button type="button" className={styles.clear} onClick={() => setDraft(EMPTY_DRAFT)}>
								Сбросить
							</button>
						</div>
					</DialogPanel>
				</div>
			</Dialog>
		</div>
	);
}
