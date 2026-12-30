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
			<svg
				className={styles.cardSvg}
				viewBox="0 0 446 483"
				preserveAspectRatio="none"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<path
					d="M394.616 42.2046C384.988 50.2018 384.988 64.9778 394.616 72.975L438.779 109.655C443.353 113.455 446 119.094 446 125.041V463C446 474.046 437.046 483 426 483H20C8.95432 483 0 474.046 0 463V20C0 8.95431 8.9543 0 20 0H390.048C408.77 0 417.228 23.4229 402.826 35.3852L394.616 42.2046Z"
					fill="#EBEBEB"
				/>
			</svg>

			{onToggleFavorite && (
				<button
					type="button"
					className={clsx(styles.favorite, isFavorite && styles.favoriteActive)}
					onClick={onToggleFavorite}
					aria-pressed={isFavorite}
					aria-label={isFavorite ? 'Убрать из избранного' : 'В избранное'}
				>
					<svg
						width="16"
						height="12"
						viewBox="0 0 16 12"
						fill="none"
						xmlns="http://www.w3.org/2000/svg"
					>
						<path
							d="M8 3.75C8 2.75544 7.57857 1.80161 6.82843 1.09835C6.07828 0.395088 5.06087 0 4 0C2.93913 0 1.92172 0.395088 1.17157 1.09835C0.421427 1.80161 0 2.75544 0 3.75C0 4.716 0.145371 6.13629 1.6 7.5L8 12C8 12 12.9454 8.86371 14.4 7.5C15.8546 6.13629 16 4.716 16 3.75C16 2.75544 15.5786 1.80161 14.8284 1.09835C14.0783 0.395088 13.0609 0 12 0C10.9391 0 9.92172 0.395088 9.17157 1.09835C8.42143 1.80161 8 2.75544 8 3.75Z"
							fill="currentColor"
						/>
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
