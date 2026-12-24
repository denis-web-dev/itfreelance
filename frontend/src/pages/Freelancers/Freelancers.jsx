import { Link, useNavigate } from 'react-router-dom';
import ProfileHeader from '../../components/Profile/ProfileHeader/ProfileHeader';
import CardBg from '../../components/CardBg/CardBg';
import Avatar from '../../components/Avatar/Avatar';
import Button from '../../components/Button/Button';
import FreelancersFilters from '../../components/FreelancersFilters/FreelancersFilters';
import PersonCard from '../../components/PersonCard/PersonCard';
import Pagination from '../../components/Pagination/Pagination';
import { useAuth } from '../../contexts/AuthContext';
import { useFreelancers } from '../../hooks/useFreelancers';
import bgImage from '../../assets/img-header/bg.png';
import logoFooter from '../../assets/img-home/logo-footer.png';
import styles from './Freelancers.module.css';

export default function Freelancers() {
	const navigate = useNavigate();
	const { user } = useAuth();
	const {
		items,
		total,
		pages,
		page,
		loading,
		error,
		filters,
		options,
		updateFilters,
		resetFilters,
		setPage,
		toggleFavorite,
	} = useFreelancers();

	// Сердечко только у заказчика: избранные исполнители это его вкладка в кабинете
	const isCustomer = user?.role === 'CUSTOMER';

	const handlePageChange = (nextPage) => {
		setPage(nextPage);
		window.scrollTo({ top: 0, behavior: 'smooth' });
	};

	return (
		<div className={styles.wrapper}>
			<div className="container">
				<CardBg imageSrc={bgImage} className="fullWidthBlock">
					<ProfileHeader />
					<div className={styles.hero}>
						<h1 className={styles.title}>Исполнители</h1>
						{items.length > 0 && (
							<div className={styles.strip} aria-hidden="true">
								{items.slice(0, 6).map((item) => (
									<Avatar
										key={item.id}
										className={styles.stripAvatar}
										src={item.avatarUrl}
										name={item.name}
									/>
								))}
							</div>
						)}
					</div>
				</CardBg>

				<main className={styles.main}>
					<div className={styles.container}>
						<FreelancersFilters
							filters={filters}
							options={options}
							onChange={updateFilters}
							onReset={resetFilters}
						/>

						<p className={styles.count}>Найдено: {total}</p>

						{loading && <p className={styles.status}>Загрузка...</p>}
						{error && <p className={styles.error}>{error}</p>}
						{!loading && !error && items.length === 0 && (
							<p className={styles.status}>Исполнителей не найдено</p>
						)}

						{!error && items.length > 0 && (
							<div className={styles.grid}>
								{items.map((item) => (
									<PersonCard
										key={item.id}
										person={item}
										experience={item.experience}
										to={`/users/${item.id}`}
										isFavorite={item.isFavorite}
										onToggleFavorite={
											isCustomer ? () => toggleFavorite(item.id, !item.isFavorite) : undefined
										}
									>
										<Button variant="primary" onClick={() => navigate(`/users/${item.id}`)}>
											Посмотреть профиль
										</Button>
									</PersonCard>
								))}
							</div>
						)}

						{!loading && !error && (
							<Pagination page={page} pages={pages} onChange={handlePageChange} />
						)}
					</div>
				</main>

				<footer className={styles.footer}>
					<div className={styles.footerBrand}>
						<Link to="/privacy" className={styles.contactsPill}>
							Контакты
						</Link>
						<img src={logoFooter} alt="itfreelance" />
					</div>

					<div className={styles.footerBottom}>
						<p className={styles.copy}>© Itfreelance • Monochrome Studio • 2026</p>
						<Link to="/privacy" className={styles.privacy}>
							Политика конфиденциальности
						</Link>
					</div>
				</footer>
			</div>
		</div>
	);
}
