import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { getWallet, demoTopUp } from '../../services/walletApi';
import { formatBudget } from '../../utils/format';
import styles from './BalanceCard.module.css';

const MIN_TOPUP = 100;
const MAX_TOPUP = 100_000_000;

export default function BalanceCard({ role }) {
	const { logout } = useAuth();
	const isCustomer = role === 'CUSTOMER';

	const [wallet, setWallet] = useState(null);
	const [error, setError] = useState('');
	const [formOpen, setFormOpen] = useState(false);
	const [amount, setAmount] = useState('10000');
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

	const handleTopUp = async () => {
		if (busy) return;
		const value = Number(amount.replace(/\s/g, ''));
		if (!Number.isInteger(value) || value < MIN_TOPUP || value > MAX_TOPUP) {
			setError(`Введите сумму от ${formatBudget(MIN_TOPUP)}`);
			return;
		}

		setBusy(true);
		setError('');
		try {
			const res = await demoTopUp(value);
			setWallet((prev) => ({ ...prev, balance: res.data.balance }));
			setNotice(`Демо-счёт пополнен на ${formatBudget(value)}`);
			setFormOpen(false);
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			setError(e.message || 'Не удалось пополнить счёт');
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

			{isCustomer && wallet?.demo && (
				<>
					{formOpen && (
						<div className={styles.form}>
							<input
								className={styles.input}
								inputMode="numeric"
								value={amount}
								onChange={(e) => setAmount(e.target.value)}
								aria-label="Сумма пополнения"
							/>
							<button type="button" className={styles.apply} onClick={handleTopUp} disabled={busy}>
								{busy ? 'Подождите...' : 'Пополнить'}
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
						{formOpen ? 'Отмена' : 'Пополнить счёт'}
					</button>
				</>
			)}
		</aside>
	);
}
