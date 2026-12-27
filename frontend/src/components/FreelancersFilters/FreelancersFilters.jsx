import FiltersSheet from '../FiltersSheet/FiltersSheet';
import { FilterSelect, RatingToggle } from '../FiltersSheet/FilterFields';
import sheetStyles from '../FiltersSheet/FiltersSheet.module.css';
import { RATING_THRESHOLD } from '../../constants/filters';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../../constants/profileOptions';

const EMPTY_DRAFT = { experience: '', sphere: '', rating: false };

const toOptions = (emptyLabel, values) => [
	{ label: emptyLabel, value: '' },
	...values.map((value) => ({ label: value, value })),
];
const EXPERIENCE_OPTIONS = toOptions('Любой', EXPERIENCE_LEVELS);
const SPHERE_OPTIONS = toOptions('Не выбрано', FREELANCER_SPHERES);

export default function FreelancersFilters({ filters, onChange, onReset }) {
	const current = {
		experience: filters.experience || '',
		sphere: filters.sphere || '',
		rating: Boolean(filters.minRating),
	};

	const toFilters = (changes) => {
		const result = {};
		if ('experience' in changes) result.experience = changes.experience || undefined;
		if ('sphere' in changes) result.sphere = changes.sphere || undefined;
		if ('rating' in changes) result.minRating = changes.rating ? RATING_THRESHOLD : undefined;
		if ('search' in changes) result.search = changes.search;
		return result;
	};

	const renderFields = (values, patch, className) => (
		<>
			<FilterSelect
				className={className}
				label="Опыт работы"
				value={values.experience}
				options={EXPERIENCE_OPTIONS}
				onChange={(value) => patch({ experience: value })}
			/>
			<FilterSelect
				className={className}
				label="Сфера деятельности"
				value={values.sphere}
				options={SPHERE_OPTIONS}
				onChange={(value) => patch({ sphere: value })}
			/>
			<RatingToggle checked={values.rating} onToggle={() => patch({ rating: !values.rating })} />
		</>
	);

	return (
		<FiltersSheet
			appliedSearch={filters.search}
			hasFilters={Boolean(current.experience || current.sphere || current.rating || filters.search)}
			emptyDraft={EMPTY_DRAFT}
			getDraft={() => current}
			searchLabel="Поиск исполнителей"
			searchTitle="Имя, сфера деятельности, регион или опыт"
			onSearch={(search) => onChange({ search })}
			onApply={(draft) => onChange(toFilters(draft))}
			onReset={onReset}
			renderFields={(draft, patch) => renderFields(draft, patch, sheetStyles.fullWidth)}
		>
			{renderFields(current, (changes) => onChange(toFilters(changes)))}
		</FiltersSheet>
	);
}
