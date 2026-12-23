import { authRequest } from './authRequest';

export const getWallet = ({ signal } = {}) => authRequest('/wallet', { signal });

export const demoTopUp = (amount) =>
	authRequest('/wallet/demo-topup', { method: 'POST', body: { amount } });

export const demoWithdraw = (amount) =>
	authRequest('/wallet/demo-withdraw', { method: 'POST', body: { amount } });
