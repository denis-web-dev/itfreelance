import { authRequest } from './authRequest';

const BASE = '/freelancers';

// Пустые значения в адрес не попадают
const toQuery = (params) => {
	const query = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
	}
	const text = query.toString();
	return text ? `?${text}` : '';
};

export const getFreelancers = (params = {}, { signal } = {}) =>
	authRequest(`${BASE}${toQuery(params)}`, { signal });

// Какие значения опыта и региона есть у исполнителей (для выпадающих списков)
export const getFreelancerFilters = ({ signal } = {}) => authRequest(`${BASE}/filters`, { signal });

export const getFavoriteFreelancers = ({ page = 1, limit = 10, signal } = {}) =>
	authRequest(`${BASE}/favorites${toQuery({ page, limit })}`, { signal });

export const addFavoriteFreelancer = (id) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}/favorite`, { method: 'PUT' });

export const removeFavoriteFreelancer = (id) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}/favorite`, { method: 'DELETE' });
