import { authRequest } from './authRequest';

export const getWallet = ({ signal } = {}) => authRequest('/wallet', { signal });

export const demoTopUp = (amount) =>
	authRequest('/wallet/demo-topup', { method: 'POST', body: { amount } });
