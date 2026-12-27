import { Link } from 'react-router-dom';
import ProfileHeader from '../../components/Profile/ProfileHeader/ProfileHeader';
import OrdersFilters from '../../components/OrdersFilters/OrdersFilters';
import OrderCard from '../../components/OrderCard/OrderCard';
import Pagination from '../../components/Pagination/Pagination';
// import AiRecommendations from '../../components/AiRecommendations/AiRecommendations';
import { useOrders } from '../../hooks/useOrders';
import CardBg from '../../components/CardBg/CardBg';
import bgImage from '../../assets/img-header/bg.png';
import eyesOrder from '../../assets/img-orders/eyes-order.png';
import logoFooter from '../../assets/img-home/logo-footer.png';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import styles from './Orders.module.css';

export default function Orders() {
	const { user } = useAuth();
	const {
		orders,
		total,
		pages,
		page,
		loading,
		error,
		filters,
		updateFilters,
		setPage,
		toggleFavorite,
	} = useOrders();

	const navigate = useNavigate();

	const handleDetails = (id) => {
		navigate(`/orders/${id}`);
	};

	const handlePageChange = (nextPage) => {
		setPage(nextPage);
		window.scrollTo({ top: 0, behavior: 'smooth' });
	};

	return (
		<div className={styles.wrapper}>
			<div className="container">
				<CardBg imageSrc={bgImage} className="fullWidthBlock">
					<ProfileHeader theme="dark" />
					<div className={styles.bgContent}>
						<h1 className={styles.titleOrder}>Заказы</h1>
						<img className={styles.eyesOrder} src={eyesOrder} alt="Декорация глаз на фоне" />
					</div>
				</CardBg>

				<main className={styles.orderMain}>
					<div className={styles.containerMain}>
						<OrdersFilters filters={filters} onChange={updateFilters} />

						<p className={styles.count}>Найдено {total} проектов</p>

						<div className={styles.layout}>
							<div className={styles.list}>
								{loading && <p className={styles.status}>Загрузка...</p>}
								{error && <p className={styles.error}>{error}</p>}
								{!loading &&
									!error &&
									orders.map((order) => (
										<OrderCard
											key={order.id}
											order={order}
											onDetails={handleDetails}
											onToggleFavorite={user?.role === 'FREELANCER' ? toggleFavorite : undefined}
										/>
									))}
								{!loading && !error && orders.length === 0 && (
									<p className={styles.status}>Заказов не найдено</p>
								)}
								{!loading && !error && (
									<Pagination page={page} pages={pages} onChange={handlePageChange} />
								)}
							</div>

							{/* <div className={styles.sidebar}>
								<AiRecommendations onClick={() => console.log('AI подбор')} />
							</div> */}
						</div>
					</div>
				</main>
				<footer className={styles['footer']}>
					<div className={styles['footerBrand']}>
						<Link to="/contacts" className={styles['contactsPill']}>
							Контакты
						</Link>
						<img src={logoFooter} alt="itfreelance" className={styles.logoFooter} />
					</div>

					<div className={styles['footerBottom']}>
						<p className={styles['copy']}>© Itfreelance • Monochrome Studio • 2026</p>
						<Link to="/privacy" className={styles['privacy']}>
							Политика конфиденциальности
						</Link>
					</div>
				</footer>
			</div>
		</div>
	);
}
