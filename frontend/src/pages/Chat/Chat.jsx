import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import ProfileHeader from '../../components/Profile/ProfileHeader/ProfileHeader';
import ChatWindow from '../../components/ChatWindow/ChatWindow';
import StatusBadge from '../../components/StatusBadge/StatusBadge';
import IconClock from '../../assets/icons/status/clock.svg?react';
import { useAuth } from '../../contexts/AuthContext';
import { getConversation } from '../../services/conversationsApi';
import { acceptStage, cancelDeal, requestRevision, submitStage } from '../../services/ordersApi';
import { formatBudget } from '../../utils/format';
import { getStageBadge } from '../../utils/dealStatus';
import styles from './Chat.module.css';

const FINISHED_TITLES = { COMPLETED: 'Сделка завершена', CANCELLED: 'Сделка прервана' };
const COMMENT_MAX = 1000;

export default function Chat() {
	const { id } = useParams();
	const navigate = useNavigate();
	const location = useLocation();
	const { logout } = useAuth();

	const [conversation, setConversation] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [reloadKey, setReloadKey] = useState(0);

	// Действия по сделке
	const [comment, setComment] = useState('');
	const [revisionOpen, setRevisionOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [actionError, setActionError] = useState('');

	useEffect(() => {
		let ignore = false;

		async function load() {
			try {
				const res = await getConversation(id);
				if (ignore) return;
				setConversation(res.data.conversation);
				setError('');
			} catch (e) {
				if (ignore) return;
				if (e.status === 401) {
					logout();
					return;
				}
				setConversation(null);
				setError(e.message || 'Не удалось открыть чат');
			} finally {
				if (!ignore) setLoading(false);
			}
		}

		load();
		return () => {
			ignore = true;
		};
	}, [id, logout, reloadKey]);

	// «Назад»: на предыдущую страницу, а если страницу открыли напрямую, к списку чатов
	const handleBack = () => {
		if (location.key !== 'default') navigate(-1);
		else navigate('/messages');
	};

	const reload = () => setReloadKey((key) => key + 1);

	const isCustomer = conversation?.role === 'CUSTOMER';
	const orderId = conversation?.order.id;
	const deal = conversation?.deal ?? null;
	const dealStatus = deal?.status;
	const notStarted = !deal || dealStatus === 'FUNDED';
	const stages = deal?.stages ?? conversation?.order.stages ?? [];
	const currentStage = deal?.stages.find((stage) => stage.status !== 'ACCEPTED') ?? null;
	const stageStatus = currentStage?.status;
	const dealActive = dealStatus === 'ACTIVE';

	const canSubmit = !isCustomer && dealActive && ['IN_PROGRESS', 'REVISION'].includes(stageStatus);
	const waitingReview = !isCustomer && dealActive && stageStatus === 'IN_REVIEW';
	const canDecide = isCustomer && dealActive && stageStatus === 'IN_REVIEW';
	const canCancel =
		isCustomer && (dealStatus === 'FUNDED' || (dealActive && stageStatus !== 'IN_REVIEW'));

	const run = async (action) => {
		if (busy) return;
		setBusy(true);
		setActionError('');
		try {
			await action();
			setComment('');
			setRevisionOpen(false);
			reload();
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			setActionError(e.message || 'Не удалось выполнить действие');
		} finally {
			setBusy(false);
		}
	};

	const handleSubmitStage = () =>
		run(() => submitStage(orderId, currentStage.position, comment.trim() || undefined));

	const handleAccept = () => {
		if (
			!window.confirm(
				`Принять этап ${currentStage.position}? Деньги за этап будут переведены исполнителю.`,
			)
		) {
			return;
		}
		run(() => acceptStage(orderId, currentStage.position));
	};

	const handleRevision = () => {
		if (!comment.trim()) {
			setActionError('Опишите, что нужно доработать');
			return;
		}
		run(() => requestRevision(orderId, currentStage.position, comment.trim()));
	};

	const handleCancelDeal = () => {
		const text =
			dealStatus === 'FUNDED'
				? 'Прервать сделку? Зарезервированные средства вернутся на ваш баланс, заказ будет закрыт.'
				: 'Прервать сделку? Оставшиеся в резерве средства вернутся на ваш баланс, уже принятые этапы останутся оплаченными. Заказ будет закрыт.';
		if (!window.confirm(text)) return;
		run(() => cancelDeal(orderId));
	};

	let panelTitle = 'Безопасная сделка';
	if (notStarted) panelTitle = 'Сделка не запущена';
	else if (FINISHED_TITLES[dealStatus]) panelTitle = FINISHED_TITLES[dealStatus];

	return (
		<div className={styles.page}>
			<ProfileHeader />

			<main className={styles.shell}>
				<button type="button" className={styles.back} onClick={handleBack}>
					← Назад
				</button>

				{loading && <p className={styles.status}>Загрузка...</p>}
				{error && (
					<p className={styles.error} role="alert">
						{error}
					</p>
				)}

				{conversation && (
					<div className={styles.layout}>
						{/* key: при переходе в другой чат состояние окна сбрасывается */}
						<ChatWindow key={conversation.id} conversation={conversation} onChanged={reload} />

						<aside className={styles.panel} aria-label="Состояние сделки">
							<h2 className={styles.panelTitle}>
								{notStarted && <IconClock className={styles.panelIcon} aria-hidden="true" />}
								{panelTitle}
							</h2>

							{deal && (
								<p className={styles.dealSum}>
									Сумма сделки: {formatBudget(deal.amount)}. В резерве:{' '}
									{formatBudget(deal.frozenAmount)}
								</p>
							)}

							{stages.length > 0 && (
								<ol className={styles.stages}>
									{stages.map((stage) => (
										<li key={stage.position} className={styles.stage}>
											{notStarted ? (
												<span className={styles.stageNumber}>Этап {stage.position}</span>
											) : (
												<StatusBadge badge={getStageBadge(stage)} />
											)}
											<span className={styles.stageTitle}>{stage.title}</span>
											<span className={styles.stageBudget}>
												{formatBudget(stage.amount ?? stage.budget)}
											</span>
										</li>
									))}
								</ol>
							)}

							{notStarted && (
								<p className={styles.note}>
									Сдача этапов и оплата станут доступны после запуска безопасной сделки.
								</p>
							)}

							{waitingReview && (
								<p className={styles.note}>
									Этап {currentStage.position} сдан, ждём решения заказчика.
								</p>
							)}

							{canSubmit && (
								<div className={styles.actions}>
									{stageStatus === 'REVISION' && (
										<p className={styles.note}>
											Заказчик попросил доработку, комментарий в чате. Исправьте и сдайте этап
											заново.
										</p>
									)}
									<textarea
										className={styles.textarea}
										value={comment}
										onChange={(e) => setComment(e.target.value)}
										maxLength={COMMENT_MAX}
										rows={3}
										placeholder="Комментарий к сдаче (необязательно)"
										aria-label="Комментарий к сдаче этапа"
									/>
									<button
										type="button"
										className={styles.primaryBtn}
										onClick={handleSubmitStage}
										disabled={busy}
									>
										Сдать этап {currentStage.position}
									</button>
								</div>
							)}

							{canDecide && (
								<div className={styles.actions}>
									<p className={styles.note}>Исполнитель сдал этап {currentStage.position}.</p>
									{revisionOpen && (
										<textarea
											className={styles.textarea}
											value={comment}
											onChange={(e) => setComment(e.target.value)}
											maxLength={COMMENT_MAX}
											rows={3}
											placeholder="Что нужно доработать"
											aria-label="Комментарий к доработке"
										/>
									)}
									{revisionOpen ? (
										<div className={styles.row}>
											<button
												type="button"
												className={styles.primaryBtn}
												onClick={handleRevision}
												disabled={busy}
											>
												Отправить на доработку
											</button>
											<button
												type="button"
												className={styles.secondaryBtn}
												onClick={() => {
													setRevisionOpen(false);
													setActionError('');
												}}
											>
												Отмена
											</button>
										</div>
									) : (
										<div className={styles.row}>
											<button
												type="button"
												className={styles.primaryBtn}
												onClick={handleAccept}
												disabled={busy}
											>
												Принять этап {currentStage.position}
											</button>
											<button
												type="button"
												className={styles.secondaryBtn}
												onClick={() => setRevisionOpen(true)}
												disabled={busy}
											>
												Попросить доработку
											</button>
										</div>
									)}
								</div>
							)}

							{canCancel && (
								<button
									type="button"
									className={clsx(styles.dangerBtn)}
									onClick={handleCancelDeal}
									disabled={busy}
								>
									Прервать сделку
								</button>
							)}

							{isCustomer && dealActive && stageStatus === 'IN_REVIEW' && (
								<p className={styles.note}>
									Пока этап на проверке, сделку прервать нельзя: примите его или верните на
									доработку.
								</p>
							)}

							{actionError && (
								<p className={styles.actionError} role="alert">
									{actionError}
								</p>
							)}
						</aside>
					</div>
				)}
			</main>
		</div>
	);
}
