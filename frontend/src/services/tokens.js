const ACCESS_KEY = 'accessToken';

export const saveTokens = ({ accessToken }) => {
	localStorage.setItem(ACCESS_KEY, accessToken);
	localStorage.removeItem('refreshToken'); // остаток от старой версии
};

export const getAccessToken = () => localStorage.getItem(ACCESS_KEY);

export const clearTokens = () => {
	localStorage.removeItem(ACCESS_KEY);
	localStorage.removeItem('refreshToken');
};
