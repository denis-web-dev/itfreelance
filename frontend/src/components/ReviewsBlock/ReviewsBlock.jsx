import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useAuth } from '../../contexts/AuthContext';
import { getUserReviews } from '../../services/reviewsApi';
import styles from './ReviewsBlock.module.css';

const PAGE_SIZE = 4;
const LONG_TEXT = 140; // длиннее этого показываем «Читать полностью»
const STAR_PATH =
	'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z';

// 4.9, 4.95, 5, 0.0: как на макете
const formatScore = (value) => (value == null ? '0.0' : String(Math.round(value * 100) / 100));

// «Ноябрь 2024»
const formatMonth = (iso) => {
	const date = new Date(iso);
	const month = date.toLocaleDateString('ru-RU', { month: 'long' });
	return `${month[0].toUpperCase()}${month.slice(1)} ${date.getFullYear()}`;
};

const pluralReviews = (count) => {
	const tail = count % 100;
	const last = count % 10;
	if (tail >= 11 && tail <= 14) return 'отзывов';
	if (last === 1) return 'отзыв';
	if (last >= 2 && last <= 4) return 'отзыва';
	return 'отзывов';
};

// Пять звёзд с частичной заливкой: 4.5 это четыре с половиной
function StarRow({ value, variant = 'green', small = false }) {
	const percent = Math.max(0, Math.min(5, value)) * 20;
	const stars = [0, 1, 2, 3, 4].map((index) => (
		<svg key={index} viewBox="0 0 24 24" aria-hidden="true">
			<path d={STAR_PATH} />
		</svg>
	));

	return (
		<span
			className={clsx(styles.stars, styles[variant], small && styles.small)}
			role="img"
			aria-label={`Рейтинг ${formatScore(value)} из 5`}
		>
			<span className={styles.starsEmpty}>{stars}</span>
			<span className={styles.starsFilled} style={{ width: `${percent}%` }}>
				{stars}
			</span>
		</span>
	);
}

function Score({ value, className }) {
	return (
		<span className={className}>
			{formatScore(value)}
			<span className={styles.max}>/5</span>
		</span>
	);
}

export default function ReviewsBlock({ userId, className }) {
	const { logout } = useAuth();
	const [data, setData] = useState({ average: null, items: [], total: 0, page: 0, pages: 0 });
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [error, setError] = useState('');
	const [opened, setOpened] = useState(() => new Set());

	useEffect(() => {
		let ignore = false;

		async function load() {
			try {
				const res = await getUserReviews(userId, { page: 1, limit: PAGE_SIZE });
				if (!ignore) setData(res.data);
			} catch (e) {
				if (ignore) return;
				if (e.status === 401) {
					logout();
					return;
				}
				setError(e.message || 'Не удалось загрузить отзывы');
			} finally {
				if (!ignore) setLoading(false);
			}
		}

		load();
		return () => {
			ignore = true;
		};
	}, [userId, logout]);

	const loadMore = async () => {
		if (loadingMore) return;
		setLoadingMore(true);
		try {
			const res = await getUserReviews(userId, { page: data.page + 1, limit: PAGE_SIZE });
			setData((prev) => {
				const known = new Set(prev.items.map((item) => item.id));
				const fresh = res.data.items.filter((item) => !known.has(item.id));
				return { ...res.data, items: [...prev.items, ...fresh] };
			});
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			setError(e.message || 'Не удалось загрузить отзывы');
		} finally {
			setLoadingMore(false);
		}
	};

	const toggle = (id) =>
		setOpened((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	const hasMore = data.page < data.pages;

	return (
		<section className={clsx(styles.block, className)} aria-label="Отзывы">
			<div className={styles.head}>
				<h2 className={styles.title}>Отзывы</h2>
				<div className={styles.summary}>
					<StarRow value={data.average ?? 0} />
					<Score value={data.average} className={styles.summaryScore} />
				</div>
			</div>

			{loading && <p className={styles.note}>Загрузка...</p>}
			{error && (
				<p className={styles.error} role="alert">
					{error}
				</p>
			)}
			{!loading && !error && data.total === 0 && (
				<p className={styles.note}>Здесь пока нет отзывов</p>
			)}

			{data.total > 0 && (
				<>
					<p className={styles.note}>
						Всего - {data.total} {pluralReviews(data.total)}
					</p>

					<ul className={styles.grid}>
						{data.items.map((review) => {
							const text = review.text || 'Без текста';
							const isLong = text.length > LONG_TEXT;
							const isOpen = opened.has(review.id);

							return (
								<li key={review.id} className={styles.card}>
									<div className={styles.cardHead}>
										<div className={styles.cardScore}>
											<StarRow value={review.rating} variant="white" small />
											<Score value={review.rating} className={styles.cardScoreValue} />
										</div>
										<h3 className={styles.author}>
											<Link to={`/users/${review.author.id}`}>{review.author.name}</Link>
										</h3>
									</div>

									<div className={styles.cardBody}>
										<p className={styles.date}>{formatMonth(review.createdAt)}</p>
										<p className={clsx(styles.text, isLong && !isOpen && styles.clamped)}>{text}</p>
										{isLong && (
											<button
												type="button"
												className={styles.more}
												onClick={() => toggle(review.id)}
											>
												{isOpen ? 'Свернуть' : 'Читать полностью'}
											</button>
										)}
									</div>
								</li>
							);
						})}
					</ul>

					{hasMore && (
						<button
							type="button"
							className={styles.showMore}
							onClick={loadMore}
							disabled={loadingMore}
						>
							{loadingMore ? 'Загрузка...' : '+ Показать еще'}
						</button>
					)}
				</>
			)}
		</section>
	);
}
