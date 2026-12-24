import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
	addFavoriteFreelancer,
	getFreelancerFilters,
	getFreelancers,
	removeFavoriteFreelancer,
} from '../services/freelancersApi';

const PAGE_SIZE = 12;
const FIRST_PAGE = { page: 1, limit: PAGE_SIZE };

/** Список исполнителей: фильтры, постраничный вывод, значения для фильтров, избранное */
export function useFreelancers() {
	const { logout } = useAuth();

	const [items, setItems] = useState([]);
	const [meta, setMeta] = useState({ total: 0, pages: 0 });
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const [filters, setFilters] = useState(FIRST_PAGE);
	const [options, setOptions] = useState({ experience: [], region: [] });

	useEffect(() => {
		const controller = new AbortController();

		async function load() {
			setLoading(true);
			setError(null);

			try {
				const res = await getFreelancers(filters, { signal: controller.signal });
				if (controller.signal.aborted) return;

				setItems(res.data.items);
				setMeta({ total: res.data.total, pages: res.data.pages });
			} catch (e) {
				if (e.name === 'AbortError') return;
				if (e.status === 401) {
					logout();
					return;
				}
				setError(e.message || 'Ошибка сети');
			} finally {
				if (!controller.signal.aborted) setLoading(false);
			}
		}

		load();

		return () => controller.abort();
	}, [filters, logout]);

	// Значения для выпадающих списков загружаем один раз; без них страница всё равно работает
	useEffect(() => {
		let ignore = false;

		async function loadOptions() {
			try {
				const res = await getFreelancerFilters();
				if (!ignore) setOptions(res.data);
			} catch (e) {
				if (e.status === 401 && !ignore) logout();
			}
		}

		loadOptions();
		return () => {
			ignore = true;
		};
	}, [logout]);

	// При смене фильтров возвращаемся на первую страницу
	const updateFilters = useCallback((next) => {
		setFilters((prev) => ({ ...prev, page: 1, ...next }));
	}, []);

	const resetFilters = useCallback(() => setFilters(FIRST_PAGE), []);

	const setPage = useCallback((page) => {
		setFilters((prev) => ({ ...prev, page }));
	}, []);

	// Сердечко: меняем сразу, при ошибке возвращаем как было
	const toggleFavorite = useCallback(
		async (freelancerId, makeFavorite) => {
			const apply = (value) =>
				setItems((prev) =>
					prev.map((item) => (item.id === freelancerId ? { ...item, isFavorite: value } : item)),
				);

			apply(makeFavorite);
			try {
				await (makeFavorite
					? addFavoriteFreelancer(freelancerId)
					: removeFavoriteFreelancer(freelancerId));
			} catch (e) {
				apply(!makeFavorite);
				if (e.status === 401) logout();
			}
		},
		[logout],
	);

	return {
		items,
		total: meta.total,
		pages: meta.pages,
		page: filters.page,
		loading,
		error,
		filters,
		options,
		updateFilters,
		resetFilters,
		setPage,
		toggleFavorite,
	};
}
