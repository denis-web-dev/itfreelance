import { useEffect, useState } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import clsx from 'clsx';
import RatingStars from '../RatingStars/RatingStars';
import { useAuth } from '../../contexts/AuthContext';
import { createReview, getDealReviews } from '../../services/reviewsApi';
import { formatDate } from '../../utils/format';
import styles from './ReviewModal.module.css';

const STAR_PATH =
	'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z';
const MAX_TEXT = 1000;

function ReviewCard({ title, review }) {
	return (
		<section className={styles.card}>
			<h3 className={styles.cardTitle}>{title}</h3>
			<div className={styles.cardStars}>
				<RatingStars value={review.rating} />
				<span className={styles.cardDate}>{formatDate(review.createdAt)}</span>
			</div>
			{review.text ? (
				<p className={styles.cardText}>{review.text}</p>
			) : (
				<p className={styles.cardEmpty}>Без текста</p>
			)}
		</section>
	);
}

/**
 * Отзывы по завершённой сделке: оставить свой («Спасибо, что работали вместе!»)
 * и прочитать отзыв о себе. Закрывается по Esc и по клику вне окна
 */
export default function ReviewModal({ orderId, onClose, onChanged }) {
	const { logout } = useAuth();
	const [data, setData] = useState(null);
	const [loading, setLoading] = useState(true);
	const [rating, setRating] = useState(0);
	const [hover, setHover] = useState(0);
	const [text, setText] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	useEffect(() => {
		let ignore = false;

		async function load() {
			try {
				const res = await getDealReviews(orderId);
				if (!ignore) setData(res.data.reviews);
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
	}, [orderId, logout]);

	const handleSubmit = async () => {
		if (busy) return;
		if (rating === 0) {
			setError('Поставьте оценку от 1 до 5');
			return;
		}

		setBusy(true);
		setError('');
		try {
			const res = await createReview(orderId, { rating, text: text.trim() || undefined });
			setData(res.data.reviews);
			onChanged?.();
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			setError(e.message || 'Не удалось отправить отзыв');
		} finally {
			setBusy(false);
		}
	};

	const canReview = Boolean(data?.canReview);
	const shown = hover || rating;

	return (
		<Dialog open onClose={busy ? () => {} : onClose} className={styles.root}>
			<div className={styles.backdrop} aria-hidden="true" />
			<div className={styles.container}>
				<DialogPanel className={styles.panel}>
					<DialogTitle className={styles.title}>
						{canReview ? 'Спасибо, что работали вместе!' : 'Отзывы'}
					</DialogTitle>

					{loading && <p className={styles.text}>Загрузка...</p>}

					{canReview && (
						<>
							<p className={styles.question}>Как оцениваете работу?</p>

							<div className={styles.rating}>
								<div
									className={styles.stars}
									role="group"
									aria-label="Оценка от 1 до 5"
									onMouseLeave={() => setHover(0)}
								>
									{[1, 2, 3, 4, 5].map((value) => (
										<button
											key={value}
											type="button"
											className={clsx(styles.star, value <= shown && styles.starActive)}
											onClick={() => setRating(value)}
											onMouseEnter={() => setHover(value)}
											aria-label={`${value} из 5`}
											aria-pressed={rating === value}
										>
											<svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true">
												<path d={STAR_PATH} />
											</svg>
										</button>
									))}
								</div>
								<p className={styles.counter} aria-live="polite">
									{rating}
									<span className={styles.counterMax}>/5</span>
								</p>
							</div>

							<div className={styles.field}>
								<textarea
									className={styles.textarea}
									value={text}
									onChange={(e) => setText(e.target.value)}
									maxLength={MAX_TEXT}
									placeholder="Напишите отзыв (не обязательно)"
									aria-label="Текст отзыва"
								/>
								<span className={styles.length}>
									{text.length}/{MAX_TEXT}
								</span>
							</div>
						</>
					)}

					{data?.theirs && <ReviewCard title="Отзыв о вас" review={data.theirs} />}
					{data?.mine && <ReviewCard title="Ваш отзыв" review={data.mine} />}

					{error && (
						<p className={styles.error} role="alert">
							{error}
						</p>
					)}

					{canReview ? (
						<button type="button" className={styles.primary} onClick={handleSubmit} disabled={busy}>
							{busy ? 'Отправляем...' : 'Оставить отзыв'}
						</button>
					) : (
						!loading && (
							<button type="button" className={styles.secondary} onClick={onClose}>
								Закрыть
							</button>
						)
					)}
				</DialogPanel>
			</div>
		</Dialog>
	);
}
