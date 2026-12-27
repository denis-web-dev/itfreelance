import FiltersSheet from '../FiltersSheet/FiltersSheet';
import { FilterSelect, RatingToggle } from '../FiltersSheet/FilterFields';
import sheetStyles from '../FiltersSheet/FiltersSheet.module.css';
import { RATING_THRESHOLD } from '../../constants/filters';

const EMPTY_DRAFT = { budget: '', tool: '', rating: false };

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
	const budget =
		filters.budgetMin || filters.budgetMax
			? `${filters.budgetMin || ''}-${filters.budgetMax || ''}`
			: '';
	const tool = filters.tools?.[0] || '';
	const ratingOn = Boolean(filters.minRating);

	// Поля одни и те же в строке и в шторке, различаются только значения и обработчик
	const renderFields = (values, patch, className) => (
		<>
			<FilterSelect
				className={className}
				label="Бюджет проекта, ₽"
				value={values.budget}
				options={BUDGET_OPTIONS}
				onChange={(value) => patch({ budget: value })}
			/>
			<FilterSelect
				className={className}
				label="Инструменты"
				value={values.tool}
				options={TOOL_OPTIONS}
				onChange={(value) => patch({ tool: value })}
			/>
			<RatingToggle checked={values.rating} onToggle={() => patch({ rating: !values.rating })} />
		</>
	);

	const applyInline = (changes) => {
		if ('budget' in changes) onChange(toBudgetFilter(changes.budget));
		if ('tool' in changes) onChange({ tools: changes.tool ? [changes.tool] : undefined });
		if ('rating' in changes) onChange({ minRating: changes.rating ? RATING_THRESHOLD : undefined });
	};

	return (
		<FiltersSheet
			appliedSearch={filters.search}
			hasFilters={Boolean(budget || tool || ratingOn || filters.search)}
			emptyDraft={EMPTY_DRAFT}
			getDraft={() => ({ budget, tool, rating: ratingOn })}
			searchLabel="Поиск заказов"
			onSearch={(search) => onChange({ search })}
			onApply={(draft) =>
				onChange({
					...toBudgetFilter(draft.budget),
					tools: draft.tool ? [draft.tool] : undefined,
					minRating: draft.rating ? RATING_THRESHOLD : undefined,
					search: draft.search,
				})
			}
			onReset={() =>
				onChange({
					budgetMin: undefined,
					budgetMax: undefined,
					tools: undefined,
					minRating: undefined,
					search: undefined,
				})
			}
			renderFields={(draft, patch) => renderFields(draft, patch, sheetStyles.fullWidth)}
		>
			{renderFields({ budget, tool, rating: ratingOn }, applyInline)}
		</FiltersSheet>
	);
}
