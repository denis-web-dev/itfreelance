import { useState } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import clsx from 'clsx';
import { SearchIcon } from './FilterFields';
import base from './FilterFields.module.css';
import styles from './FiltersSheet.module.css';

/**
 * Строка фильтров: на широком экране поля (children), на телефоне шторка.
 * renderFields(draft, patch): поля шторки; они меняют черновик, а не сами фильтры
 */
export default function FiltersSheet({
	appliedSearch = '',
	hasFilters,
	emptyDraft,
	getDraft,
	onSearch,
	onApply,
	onReset,
	searchLabel,
	renderFields,
	children,
	searchTitle,
}) {
	const [search, setSearch] = useState(appliedSearch);
	const [open, setOpen] = useState(false);
	const [draft, setDraft] = useState(emptyDraft);

	const patch = (changes) => setDraft((prev) => ({ ...prev, ...changes }));

	const handleSearch = (e) => {
		e.preventDefault();
		onSearch(search.trim() || undefined);
	};

	const handleReset = () => {
		setSearch('');
		onReset();
	};

	const openSheet = () => {
		setDraft({ ...getDraft(), search: appliedSearch });
		setOpen(true);
	};

	const apply = () => {
		const value = draft.search.trim();
		onApply({ ...draft, search: value || undefined });
		setSearch(value);
		setOpen(false);
	};

	return (
		<div className={styles.bar}>
			<div className={styles.inline}>
				{children}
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
					title={searchTitle}
					type="search"
					className={base.searchInput}
					placeholder="Ключевые слова"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					aria-label={searchLabel}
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

			<Dialog open={open} onClose={() => setOpen(false)} className={styles.sheetRoot}>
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
									value={draft.search ?? ''}
									onChange={(e) => patch({ search: e.target.value })}
									aria-label={searchLabel}
								/>
							</div>
							{renderFields(draft, patch)}
						</div>
						<div className={styles.sheetFooter}>
							<button type="button" className={styles.show} onClick={apply}>
								Показать
							</button>
							<button
								type="button"
								className={styles.clear}
								onClick={() => setDraft({ ...emptyDraft, search: '' })}
							>
								Сбросить
							</button>
						</div>
					</DialogPanel>
				</div>
			</Dialog>
		</div>
	);
}
