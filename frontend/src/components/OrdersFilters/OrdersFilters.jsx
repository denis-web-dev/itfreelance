import { useState } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import clsx from 'clsx';
import { FilterSelect, RatingToggle, SearchIcon } from '../FreelancersFilters/FreelancersFilters';
import styles from '../FreelancersFilters/FreelancersFilters.module.css';
import base from './OrdersFilters.module.css';

const RATING_THRESHOLD = 4.8;
const EMPTY_DRAFT = { budget: '', tool: '', rating: false, search: '' };

const BUDGET_OPTIONS = [
	{ label: 'Любой', value: '' },
	{ label: 'до 50 000', value: '0-50000' },
	{ label: '50 000 - 100 000', value: '50000-100000' },
	{ label: '100 000 - 300 000', value: '100000-300000' },
	{ label: 'от 300 000', value: '300000-' },
];

const TOOL_OPTIONS = [
	{ label: 'Не выбрано', value: '' },
	...['React', 'Vue.js', 'Node.js', 'TypeScript', 'PostgreSQL', 'JavaScript'].map((value) => ({
		label: value,
		value,
	})),
];

// '50000-100000' -> { budgetMin: '50000', budgetMax: '100000' }
const toBudgetFilter = (value) => {
	const [min, max] = value.split('-');
	return { budgetMin: min || undefined, budgetMax: max || undefined };
};

export default function OrdersFilters({ filters, onChange }) {
	const [search, setSearch] = useState(filters.search || '');
	const [sheetOpen, setSheetOpen] = useState(false);
	const [draft, setDraft] = useState(EMPTY_DRAFT);

	const budget =
		filters.budgetMin || filters.budgetMax
			? `${filters.budgetMin || ''}-${filters.budgetMax || ''}`
			: '';
	const tool = filters.tools?.[0] || '';
	const ratingOn = Boolean(filters.minRating);
	const hasFilters = Boolean(budget || tool || ratingOn || filters.search);

	const handleSearch = (e) => {
		e.preventDefault();
		onChange({ search: search.trim() || undefined });
	};

	const handleReset = () => {
		setSearch('');
		onChange({
			budgetMin: undefined,
			budgetMax: undefined,
			tools: undefined,
			minRating: undefined,
			search: undefined,
		});
	};

	// Шторка работает с черновиком: фильтры меняются только по «Показать»
	const openSheet = () => {
		setDraft({ budget, tool, rating: ratingOn, search: filters.search || '' });
		setSheetOpen(true);
	};

	const applySheet = () => {
		onChange({
			...toBudgetFilter(draft.budget),
			tools: draft.tool ? [draft.tool] : undefined,
			minRating: draft.rating ? RATING_THRESHOLD : undefined,
			search: draft.search.trim() || undefined,
		});
		setSearch(draft.search.trim());
		setSheetOpen(false);
	};

	const patchDraft = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

	return (
		<div className={styles.bar}>
			<div className={styles.inline}>
				<FilterSelect
					label="Бюджет проекта, ₽"
					value={budget}
					options={BUDGET_OPTIONS}
					onChange={(value) => onChange(toBudgetFilter(value))}
				/>
				<FilterSelect
					label="Инструменты"
					value={tool}
					options={TOOL_OPTIONS}
					onChange={(value) => onChange({ tools: value ? [value] : undefined })}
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
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					aria-label="Поиск заказов"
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
									aria-label="Поиск заказов"
								/>
							</div>
							<FilterSelect
								className={styles.fullWidth}
								label="Бюджет проекта, ₽"
								value={draft.budget}
								options={BUDGET_OPTIONS}
								onChange={(value) => patchDraft({ budget: value })}
							/>
							<FilterSelect
								className={styles.fullWidth}
								label="Инструменты"
								value={draft.tool}
								options={TOOL_OPTIONS}
								onChange={(value) => patchDraft({ tool: value })}
							/>
							<RatingToggle
								checked={draft.rating}
								onToggle={() => patchDraft({ rating: !draft.rating })}
							/>
						</div>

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
