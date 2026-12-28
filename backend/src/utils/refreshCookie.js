const options = () => ({
	httpOnly: true,
	secure: process.env.NODE_ENV === 'production',
	sameSite: 'strict',
	path: '/api/v1/auth',
});

export const setRefreshCookie = (res, token) =>
	res.cookie('refreshToken', token, { ...options(), maxAge: 7 * 24 * 60 * 60 * 1000 });

export const clearRefreshCookie = (res) => res.clearCookie('refreshToken', options());
