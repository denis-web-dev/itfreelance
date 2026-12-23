import { authRequest } from './authRequest';

// Префикс пути должен быть таким же, как в profileApi.js:
// если там '/profile', оставь '/orders'; если '/api/v1/profile', поставь '/api/v1/orders'
const BASE = '/orders';

// Пустые значения не отправляем, массив (инструменты) склеиваем через запятую
const buildQuery = (params = {}) => {
	const query = new URLSearchParams();

	for (const [key, value] of Object.entries(params)) {
		if (value === undefined || value === null || value === '') continue;
		if (Array.isArray(value)) {
			if (value.length > 0) query.set(key, value.join(','));
			continue;
		}
		query.set(key, String(value));
	}

	const text = query.toString();
	return text ? `?${text}` : '';
};

/**
 * Список открытых заказов.
 * @param {Object} params budgetMin, budgetMax, tools (массив), search, page, limit
 * @param {Object} options { signal?: AbortSignal }
 * @returns {{ success: boolean, data: { items, total, page, limit, pages } }}
 */
export const getOrders = (params, { signal } = {}) =>
	authRequest(`${BASE}${buildQuery(params)}`, { signal });

export const getOrder = (id, { signal } = {}) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}`, { signal });

export const createOrder = (data) => authRequest(BASE, { method: 'POST', body: data });

export const updateOrder = (id, data) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}`, { method: 'PATCH', body: data });

export const cancelOrder = (id) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}/cancel`, { method: 'POST' });

export const deleteOrder = (id) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const respondToOrder = (id) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}/respond`, { method: 'POST' });

export const selectResponse = (orderId, responseId) =>
	authRequest(
		`${BASE}/${encodeURIComponent(orderId)}/responses/${encodeURIComponent(responseId)}/select`,
		{ method: 'POST' },
	);

export const rejectResponse = (orderId, responseId) =>
	authRequest(
		`${BASE}/${encodeURIComponent(orderId)}/responses/${encodeURIComponent(responseId)}/reject`,
		{ method: 'POST' },
	);

export const addFavorite = (id) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}/favorite`, { method: 'PUT' });

export const removeFavorite = (id) =>
	authRequest(`${BASE}/${encodeURIComponent(id)}/favorite`, { method: 'DELETE' });

// Вкладка «Избранное» исполнителя
export const getFavoriteOrders = ({ page = 1, limit = 10, signal } = {}) =>
	authRequest(`${BASE}/favorites?page=${page}&limit=${limit}`, { signal });

export const getDeal = (orderId, { signal } = {}) =>
	authRequest(`${BASE}/${encodeURIComponent(orderId)}/deal`, { signal });

export const freezeDeal = (orderId) =>
	authRequest(`${BASE}/${encodeURIComponent(orderId)}/deal/freeze`, { method: 'POST' });

export const startDeal = (orderId) =>
	authRequest(`${BASE}/${encodeURIComponent(orderId)}/deal/start`, { method: 'POST' });

/**
 * Список моих заказов (для вкладки «Сделки»).
 * @param {Object} params status (массив), page, limit
 * @param {Object} options { signal?: AbortSignal }
 * @returns {{ success: boolean, data: { items, total, page, limit, pages } }}
 */
export const getMyOrders = (params, { signal } = {}) =>
	authRequest(`${BASE}/mine${buildQuery(params)}`, { signal });

export const getAssignedOrders = (params, { signal } = {}) =>
	authRequest(`${BASE}/assigned${buildQuery(params)}`, { signal });

export const getRejectedOrders = (params, { signal } = {}) =>
	authRequest(`${BASE}/rejected${buildQuery(params)}`, { signal });

const stagePath = (orderId, position, action) =>
	`${BASE}/${encodeURIComponent(orderId)}/deal/stages/${position}/${action}`;

// Сдача этапа: комментарий и файлы уходят как multipart
export const submitStage = (orderId, position, { comment = '', files = [] } = {}) => {
	const form = new FormData();
	form.append('comment', comment);
	for (const file of files) form.append('files', file);
	return authRequest(stagePath(orderId, position, 'submit'), { method: 'POST', body: form });
};

export const acceptStage = (orderId, position) =>
	authRequest(stagePath(orderId, position, 'accept'), { method: 'POST' });

export const requestRevision = (orderId, position, comment) =>
	authRequest(stagePath(orderId, position, 'revision'), { method: 'POST', body: { comment } });

// «Прервать сделку» (без причины) и «Отклонить» (с причиной)
export const cancelDeal = (orderId, comment) =>
	authRequest(`${BASE}/${encodeURIComponent(orderId)}/deal/cancel`, {
		method: 'POST',
		body: { comment },
	});

export const unassignExecutor = (orderId) =>
	authRequest(`${BASE}/${encodeURIComponent(orderId)}/deal/unassign`, { method: 'POST' });
