import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import OrderCard from '../../../components/OrderCard/OrderCard';
import Pagination from '../../../components/Pagination/Pagination';
import { useAuth } from '../../../contexts/AuthContext';
import { getFavoriteOrders, removeFavorite } from '../../../services/ordersApi';
import ComingSoon from './ComingSoon.jsx';
import styles from './Tabs.module.css';

const PAGE_SIZE = 10;

function FavoriteOrders() {
	const navigate = useNavigate();
	const { logout } = useAuth();
	const [page, setPage] = useState(1);
	const [reloadKey, setReloadKey] = useState(0);
	const [list, setList] = useState({ items: [], pages: 0 });
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');

	useEffect(() => {
		const controller = new AbortController();

		async function load() {
			setLoading(true);
			setError('');
			try {
				const res = await getFavoriteOrders({ page, limit: PAGE_SIZE, signal: controller.signal });
				setList({ items: res.data.items, pages: res.data.pages });
				// Убрали последнюю карточку на странице: возвращаемся на предыдущую
				if (res.data.items.length === 0 && page > 1) setPage(page - 1);
			} catch (e) {
				if (e.name === 'AbortError') return;
				if (e.status === 401) {
					logout();
					return;
				}
				setError(e.message || 'Не удалось загрузить избранное');
			} finally {
				if (!controller.signal.aborted) setLoading(false);
			}
		}

		load();
		return () => controller.abort();
	}, [page, reloadKey, logout]);

	// Сердечко на этой вкладке только убирает заказ из избранного
	const handleRemove = async (orderId) => {
		setList((prev) => ({ ...prev, items: prev.items.filter((item) => item.id !== orderId) }));
		try {
			await removeFavorite(orderId);
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
		}
		// Перезагружаем: подтянется следующий заказ на страницу, а при ошибке вернётся удалённый
		setReloadKey((key) => key + 1);
	};

	const empty = !loading && !error && list.items.length === 0;

	return (
		<section className={styles.card}>
			<div className={styles.headingRow}>
				<h2 className={styles.heading}>Избранное</h2>
			</div>

			{loading && list.items.length === 0 && <p className={styles.empty}>Загрузка...</p>}
			{error && (
				<p className={styles.error} role="alert">
					{error}
				</p>
			)}
			{empty && <p className={styles.empty}>В избранном пока ничего нет</p>}

			{list.items.length > 0 && (
				<div className={styles.orders}>
					{list.items.map((order) => (
						<OrderCard
							key={order.id}
							order={order}
							onDetails={(id) => navigate(`/orders/${id}`)}
							onToggleFavorite={handleRemove}
						/>
					))}
				</div>
			)}

			{!error && list.pages > 1 && <Pagination page={page} pages={list.pages} onChange={setPage} />}
		</section>
	);
}

export default function FavoritesTab() {
	const { isFreelancer } = useOutletContext();

	// У заказчика в избранном исполнители: они появятся вместе с разделом «Исполнители»
	if (!isFreelancer) return <ComingSoon title="Избранное" />;
	return <FavoriteOrders />;
}
