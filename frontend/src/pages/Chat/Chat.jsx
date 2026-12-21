import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ProfileHeader from '../../components/Profile/ProfileHeader/ProfileHeader';
import ChatWindow from '../../components/ChatWindow/ChatWindow';
import StatusBadge from '../../components/StatusBadge/StatusBadge';
import IconClock from '../../assets/icons/status/clock.svg?react';
import { useAuth } from '../../contexts/AuthContext';
import { getConversation } from '../../services/conversationsApi';
import { formatBudget } from '../../utils/format';
import { getStageBadge } from '../../utils/dealStatus';
import styles from './Chat.module.css';

export default function Chat() {
	const { id } = useParams();
	const navigate = useNavigate();
	const location = useLocation();
	const { logout } = useAuth();

	const [conversation, setConversation] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [reloadKey, setReloadKey] = useState(0);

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

	const deal = conversation?.deal ?? null;
	const notStarted = !deal || deal.status === 'FUNDED';
	const stages = deal?.stages ?? conversation?.order.stages ?? [];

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
						<ChatWindow
							key={conversation.id}
							conversation={conversation}
							onChanged={() => setReloadKey((key) => key + 1)}
						/>

						<aside className={styles.panel} aria-label="Состояние сделки">
							<h2 className={styles.panelTitle}>
								{notStarted ? (
									<>
										<IconClock className={styles.panelIcon} aria-hidden="true" />
										Сделка не запущена
									</>
								) : (
									'Безопасная сделка'
								)}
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
						</aside>
					</div>
				)}
			</main>
		</div>
	);
}
