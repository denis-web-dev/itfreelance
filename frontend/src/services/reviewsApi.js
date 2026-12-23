import { authRequest } from './authRequest';

const enc = encodeURIComponent;

// Мой отзыв и отзыв собеседника по сделке
export const getDealReviews = (orderId, { signal } = {}) =>
	authRequest(`/orders/${enc(orderId)}/deal/reviews`, { signal });

export const createReview = (orderId, { rating, text }) =>
	authRequest(`/orders/${enc(orderId)}/deal/review`, { method: 'POST', body: { rating, text } });

// Отзывы о пользователе (для блока в профиле)
export const getUserReviews = (userId, { page = 1, limit = 10, signal } = {}) =>
	authRequest(`/reviews/user/${enc(userId)}?page=${page}&limit=${limit}`, { signal });
