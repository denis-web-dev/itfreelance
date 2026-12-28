import { request, ApiError } from './api';
import { refreshTokens } from './auth';
import { clearTokens, getAccessToken, saveTokens } from './tokens';

// Общее обновление токенов для всех параллельных запросов
let refreshPromise = null;

const doRefresh = async (staleToken) => {
	// другая вкладка уже обновила токен, пока мы ждали
	if (getAccessToken() !== staleToken) return;
	const result = await refreshTokens();
	saveTokens(result.data);
};

// замок не даёт двум вкладкам обновлять сессию одновременно
const refreshSession = () => {
	const staleToken = getAccessToken();
	return navigator.locks
		? navigator.locks.request('refresh', () => doRefresh(staleToken))
		: doRefresh(staleToken);
};

export async function authRequest(path, options = {}) {
	const withToken = () => ({
		...options,
		headers: { ...options.headers, Authorization: `Bearer ${getAccessToken()}` },
	});

	try {
		return await request(path, withToken());
	} catch (error) {
		if (error.status !== 401) throw error;

		// Access-токен истёк: пробуем обновить сессию и повторяем запрос один раз
		try {
			refreshPromise ??= refreshSession().finally(() => {
				refreshPromise = null;
			});
			await refreshPromise;
		} catch (refreshError) {
			// при обрыве связи или ошибке сервера из аккаунта не выходим
			if (refreshError.status !== 401) throw refreshError;
			clearTokens();
			throw new ApiError('Сессия истекла. Войдите снова.', 401);
		}
		return request(path, withToken());
	}
}
