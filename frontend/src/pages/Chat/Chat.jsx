import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ProfileHeader from '../../components/Profile/ProfileHeader/ProfileHeader';
import ChatWindow from '../../components/ChatWindow/ChatWindow';
import StagePanel from '../../components/StagePanel/StagePanel';
import CardBg from '../../components/CardBg/CardBg';
import bgImage from '../../assets/img-header/bg.png';
import { useAuth } from '../../contexts/AuthContext';
import { getConversation } from '../../services/conversationsApi';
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

	const reload = () => setReloadKey((key) => key + 1);

	return (
		<div className={styles.page}>
			<div className="container">
				<CardBg imageSrc={bgImage} className="fullWidthBlock">
					<ProfileHeader theme="dark" />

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
								<StagePanel conversation={conversation} onChanged={reload} />
							</div>
						)}
					</main>
				</CardBg>
			</div>
		</div>
	);
}
