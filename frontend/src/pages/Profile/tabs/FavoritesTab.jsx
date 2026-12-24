import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import Button from '../../../components/Button/Button';
import OrderCard from '../../../components/OrderCard/OrderCard';
import Pagination from '../../../components/Pagination/Pagination';
import PersonCard from '../../../components/PersonCard/PersonCard';
import { useAuth } from '../../../contexts/AuthContext';
import { getFavoriteFreelancers, removeFavoriteFreelancer } from '../../../services/freelancersApi';
import { getFavoriteOrders, removeFavorite } from '../../../services/ordersApi';
import styles from './Tabs.module.css';

const PAGE_SIZE = 10;

// Загрузка страницы избранного и удаление из него (общее для заказов и исполнителей)
function useFavoritesList(fetchPage, removeOne) {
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
				const res = await fetchPage({ page, limit: PAGE_SIZE, signal: controller.signal });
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
	}, [page, reloadKey, logout, fetchPage]);

	// Сердечко на этой вкладке только убирает из избранного
	const handleRemove = async (id) => {
		setList((prev) => ({ ...prev, items: prev.items.filter((item) => item.id !== id) }));
		try {
			await removeOne(id);
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
		}
		// Перезагружаем: подтянется следующая карточка, а при ошибке вернётся удалённая
		setReloadKey((key) => key + 1);
	};

	return { list, loading, error, page, setPage, handleRemove };
}

function FavoritesShell({ state, emptyText, children }) {
	const { list, loading, error, page, setPage } = state;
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
			{empty && <p className={styles.empty}>{emptyText}</p>}

			{list.items.length > 0 && children}

			{!error && list.pages > 1 && <Pagination page={page} pages={list.pages} onChange={setPage} />}
		</section>
	);
}

function FavoriteOrders() {
	const navigate = useNavigate();
	const state = useFavoritesList(getFavoriteOrders, removeFavorite);

	return (
		<FavoritesShell state={state} emptyText="В избранном пока нет заказов">
			<div className={styles.orders}>
				{state.list.items.map((order) => (
					<OrderCard
						key={order.id}
						order={order}
						onDetails={(id) => navigate(`/orders/${id}`)}
						onToggleFavorite={state.handleRemove}
					/>
				))}
			</div>
		</FavoritesShell>
	);
}

function FavoriteFreelancers() {
	const navigate = useNavigate();
	const state = useFavoritesList(getFavoriteFreelancers, removeFavoriteFreelancer);

	return (
		<FavoritesShell state={state} emptyText="В избранном пока нет исполнителей">
			<div className={styles.people}>
				{state.list.items.map((item) => (
					<PersonCard
						key={item.id}
						person={item}
						experience={item.experience}
						to={`/users/${item.id}`}
						isFavorite
						onToggleFavorite={() => state.handleRemove(item.id)}
					>
						<Button variant="primary" onClick={() => navigate(`/users/${item.id}`)}>
							Посмотреть профиль
						</Button>
					</PersonCard>
				))}
			</div>
		</FavoritesShell>
	);
}

export default function FavoritesTab() {
	const { isFreelancer } = useOutletContext();

	// У исполнителя в избранном заказы, у заказчика исполнители
	return isFreelancer ? <FavoriteOrders /> : <FavoriteFreelancers />;
}
