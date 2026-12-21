import { useEffect, useState } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { useAuth } from '../../contexts/AuthContext';
import { getDeal, freezeDeal } from '../../services/ordersApi';
import { getWallet, demoTopUp } from '../../services/walletApi';
import { formatBudget } from '../../utils/format';
import styles from './FreezeFundsModal.module.css';

const MIN_TOPUP = 100;
const MAX_TOPUP = 100_000_000;

/**
 * Резерв средств под сделку (демо).
 * startAt: 'intro' (сразу после выбора исполнителя) или 'pay' (из карточки заказа)
 */
export default function FreezeFundsModal({ orderId, startAt = 'intro', onClose, onFrozen }) {
	const { logout } = useAuth();
	const [step, setStep] = useState(startAt);
	const [deal, setDeal] = useState(null);
	const [balance, setBalance] = useState(0);
	const [loading, setLoading] = useState(true);
	const [topUpAmount, setTopUpAmount] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	useEffect(() => {
		let ignore = false;

		async function load() {
			try {
				const [dealRes, walletRes] = await Promise.all([getDeal(orderId), getWallet()]);
				if (ignore) return;
				const amount = dealRes.data.deal.amount;
				const shortfall = Math.max(0, amount - walletRes.data.balance);
				setDeal(dealRes.data.deal);
				setBalance(walletRes.data.balance);
				setTopUpAmount(String(Math.max(shortfall, MIN_TOPUP)));
			} catch (e) {
				if (ignore) return;
				if (e.status === 401) {
					logout();
					return;
				}
				setError(e.message || 'Не удалось загрузить данные сделки');
			} finally {
				if (!ignore) setLoading(false);
			}
		}

		load();
		return () => {
			ignore = true;
		};
	}, [orderId, logout]);

	const amount = deal?.amount ?? 0;
	const shortfall = Math.max(0, amount - balance);
	const minTopUp = Math.max(shortfall, MIN_TOPUP);

	const handleClose = () => {
		if (!busy) onClose();
	};

	const handleConfirm = async () => {
		if (busy) return;
		setBusy(true);
		setError('');

		try {
			if (shortfall > 0) {
				const value = Number(topUpAmount.replace(/\s/g, ''));
				if (!Number.isInteger(value) || value < minTopUp || value > MAX_TOPUP) {
					setError(`Введите сумму пополнения от ${formatBudget(minTopUp)}`);
					return;
				}
				const topped = await demoTopUp(value);
				setBalance(topped.data.balance);
			}
			await freezeDeal(orderId);
			onFrozen();
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			setError(e.message || 'Не удалось зарезервировать средства');
		} finally {
			setBusy(false);
		}
	};

	return (
		<Dialog open onClose={handleClose} className={styles.root}>
			<div className={styles.backdrop} aria-hidden="true" />
			<div className={styles.container}>
				<DialogPanel className={styles.panel}>
					{step === 'intro' ? (
						<>
							<DialogTitle className={styles.title}>Исполнитель назначен</DialogTitle>
							<p className={styles.text}>
								Вы назначили исполнителя. Для того чтобы начать безопасную сделку пополните баланс и
								зарезервируйте средства.
							</p>
							<div className={styles.actions}>
								<button type="button" className={styles.primary} onClick={() => setStep('pay')}>
									Заморозить средства
								</button>
								<button type="button" className={styles.secondary} onClick={handleClose}>
									Позже
								</button>
							</div>
						</>
					) : (
						<>
							<div className={styles.head}>
								<DialogTitle className={styles.title}>Безопасная сделка</DialogTitle>
								<span className={styles.demo}>ДЕМО</span>
							</div>
							<p className={styles.note}>
								Демо-режим: деньги условные, настоящие платежи не проводятся.
							</p>

							{loading && <p className={styles.text}>Загрузка...</p>}

							{deal && (
								<>
									<dl className={styles.rows}>
										<div className={styles.row}>
											<dt>Сумма к резервированию</dt>
											<dd>{formatBudget(amount)}</dd>
										</div>
										<div className={styles.row}>
											<dt>Ваш баланс</dt>
											<dd>{formatBudget(balance)}</dd>
										</div>
									</dl>

									{shortfall > 0 ? (
										<div className={styles.topUp}>
											<p className={styles.text}>
												Не хватает {formatBudget(shortfall)}. Пополните счёт, и сразу после этого
												средства будут зарезервированы.
											</p>
											<label className={styles.field}>
												Сумма пополнения, ₽
												<input
													className={styles.input}
													inputMode="numeric"
													value={topUpAmount}
													onChange={(e) => setTopUpAmount(e.target.value)}
												/>
											</label>
										</div>
									) : (
										<p className={styles.text}>
											Средств достаточно: сумма будет заморожена до завершения проекта.
										</p>
									)}
								</>
							)}

							{error && (
								<p className={styles.error} role="alert">
									{error}
								</p>
							)}

							<div className={styles.actions}>
								<button
									type="button"
									className={styles.primary}
									onClick={handleConfirm}
									disabled={busy || loading || !deal}
								>
									{busy
										? 'Подождите...'
										: shortfall > 0
											? 'Пополнить и заморозить'
											: `Заморозить ${formatBudget(amount)}`}
								</button>
								<button type="button" className={styles.secondary} onClick={handleClose}>
									Отмена
								</button>
							</div>
						</>
					)}
				</DialogPanel>
			</div>
		</Dialog>
	);
}
