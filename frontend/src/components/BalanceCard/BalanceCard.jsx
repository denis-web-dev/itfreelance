import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { demoTopUp, demoWithdraw, getWallet } from '../../services/walletApi';
import { formatBudget } from '../../utils/format';
import styles from './BalanceCard.module.css';

const MIN_AMOUNT = 100;
const MAX_AMOUNT = 100_000_000;

export default function BalanceCard({ role }) {
	const { logout } = useAuth();
	const isCustomer = role === 'CUSTOMER';

	const [wallet, setWallet] = useState(null);
	const [error, setError] = useState('');
	const [formOpen, setFormOpen] = useState(false);
	const [amount, setAmount] = useState(isCustomer ? '10000' : '');
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState('');

	useEffect(() => {
		let ignore = false;

		async function load() {
			try {
				const res = await getWallet();
				if (ignore) return;
				setWallet(res.data);
				setError('');
			} catch (e) {
				if (ignore) return;
				if (e.status === 401) {
					logout();
					return;
				}
				setError(e.message || 'Не удалось загрузить баланс');
			}
		}

		load();
		return () => {
			ignore = true;
		};
	}, [logout]);

	// Заказчик пополняет счёт, исполнитель выводит деньги (в демо-режиме условные)
	const handleSubmit = async () => {
		if (busy) return;
		const value = Number(amount.replace(/\s/g, ''));
		if (!Number.isInteger(value) || value < MIN_AMOUNT || value > MAX_AMOUNT) {
			setError(`Введите сумму от ${formatBudget(MIN_AMOUNT)}`);
			return;
		}
		if (!isCustomer && wallet && value > wallet.balance) {
			setError('На балансе нет такой суммы');
			return;
		}

		setBusy(true);
		setError('');
		try {
			const res = isCustomer ? await demoTopUp(value) : await demoWithdraw(value);
			setWallet((prev) => ({ ...prev, balance: res.data.balance }));
			setNotice(
				isCustomer
					? `Демо-счёт пополнен на ${formatBudget(value)}`
					: `Выведено ${formatBudget(value)} (демо: деньги условные)`,
			);
			setFormOpen(false);
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			setError(e.message || 'Не удалось выполнить операцию');
		} finally {
			setBusy(false);
		}
	};

	return (
		<aside className={styles.card} aria-label="Баланс">
			<div className={styles.head}>
				<h3 className={styles.title}>Баланс</h3>
				{wallet?.demo && <span className={styles.demo}>ДЕМО</span>}
			</div>

			<p className={styles.amount}>{wallet ? formatBudget(wallet.balance) : '...'}</p>
			<p className={styles.hint}>{isCustomer ? 'доступно для резерва' : 'доступно к выводу'}</p>

			{isCustomer && wallet && (
				<p className={styles.frozen}>В резерве по сделкам: {formatBudget(wallet.frozen)}</p>
			)}

			{notice && (
				<p className={styles.notice} role="status">
					{notice}
				</p>
			)}
			{error && (
				<p className={styles.error} role="alert">
					{error}
				</p>
			)}

			{wallet?.demo && (
				<>
					{formOpen && (
						<div className={styles.form}>
							<input
								className={styles.input}
								inputMode="numeric"
								value={amount}
								onChange={(e) => setAmount(e.target.value)}
								placeholder="Сумма, ₽"
								aria-label={isCustomer ? 'Сумма пополнения' : 'Сумма вывода'}
							/>
							<button type="button" className={styles.apply} onClick={handleSubmit} disabled={busy}>
								{busy ? 'Подождите...' : isCustomer ? 'Пополнить' : 'Вывести'}
							</button>
						</div>
					)}
					<button
						type="button"
						className={styles.button}
						onClick={() => {
							setFormOpen((open) => !open);
							setNotice('');
							setError('');
						}}
					>
						{formOpen ? 'Отмена' : isCustomer ? 'Пополнить счёт' : 'Вывести деньги'}
					</button>
				</>
			)}
		</aside>
	);
}
