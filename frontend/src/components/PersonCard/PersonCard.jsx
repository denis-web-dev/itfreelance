import { Link } from 'react-router-dom';
import clsx from 'clsx';
import Avatar from '../Avatar/Avatar';
import RatingStars from '../RatingStars/RatingStars';
import styles from './PersonCard.module.css';

const HEART_PATH =
	'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';

/**
 * Карточка человека: имя, аватар, рейтинг, сфера, опыт и место для кнопок.
 * person: { name, avatarUrl, sphere, rating }; to: ссылка на его профиль.
 * onToggleFavorite: если передан, в вырезе карточки появляется сердечко (isFavorite: включено)
 */
export default function PersonCard({
	person,
	experience,
	to,
	isFavorite = false,
	onToggleFavorite,
	children,
}) {
	const { name, avatarUrl, sphere, rating } = person;
	const avatar = <Avatar className={styles.avatar} src={avatarUrl} name={name} />;

	return (
		<article className={styles.card}>
			{onToggleFavorite && (
				<button
					type="button"
					className={clsx(styles.favorite, isFavorite && styles.favoriteActive)}
					onClick={onToggleFavorite}
					aria-pressed={isFavorite}
					aria-label={isFavorite ? 'Убрать из избранного' : 'В избранное'}
				>
					<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
						<path d={HEART_PATH} />
					</svg>
				</button>
			)}

			<div className={styles.content}>
				<h3 className={styles.name}>
					{to ? (
						<Link to={to} className={styles.nameLink}>
							{name}
						</Link>
					) : (
						name
					)}
				</h3>

				{to ? (
					<Link to={to} tabIndex={-1} aria-hidden="true">
						{avatar}
					</Link>
				) : (
					avatar
				)}

				<div className={styles.field}>
					<span className={styles.label}>Рейтинг</span>
					{rating == null ? (
						<span className={styles.value}>Пока нет оценок</span>
					) : (
						<div className={styles.rating}>
							<RatingStars value={rating} />
							<span className={styles.value}>{rating.toFixed(1)}/5</span>
						</div>
					)}
				</div>

				<div className={styles.field}>
					<span className={styles.label}>Сфера деятельности</span>
					<span className={styles.value}>{sphere || 'Не указано'}</span>
				</div>

				<div className={styles.field}>
					<span className={styles.label}>Опыт работы</span>
					<span className={styles.value}>{experience || 'Не указано'}</span>
				</div>

				{children && <div className={styles.actions}>{children}</div>}
			</div>
		</article>
	);
}
