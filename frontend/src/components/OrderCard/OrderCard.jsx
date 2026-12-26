import clsx from 'clsx';
import styles from './OrderCard.module.css';
import Button from '../Button/Button';
import RatingStars from '../RatingStars/RatingStars';
import StatusBadge from '../StatusBadge/StatusBadge';
import IconLike from '../../assets/icons/icon-like.svg?react';
import { formatBudget, formatDate } from '../../utils/format';
import { getDealBadge } from '../../utils/dealStatus';

// "2026-10-15" -> "15.10.2026" (без часовых поясов)
const formatDeadline = (iso) => iso.split('-').reverse().join('.');

/**
 * Карточка заказа.
 * isOwn: мой заказ в кабинете заказчика; isAssigned: заказ в кабинете исполнителя;
 * rejected: карточка во вкладке «Отклонённые»
 */
export default function OrderCard({
	order,
	isOwn = false,
	isAssigned = false,
	rejected = false,
	onDetails,
	onOpenChat,
	onFreeze,
	onReview,
	onToggleFavorite,
}) {
	const { rating } = order.customer;
	const isMine = isOwn || isAssigned; // карточка внутри личного кабинета
	const dealStatus = order.deal?.status;
	const hasResponses = (order.responsesCount ?? 0) > 0;

	const canChooseExecutor = isOwn && order.status === 'OPEN' && hasResponses;
	const canFreeze = isOwn && dealStatus === 'AWAITING_FUNDS';
	const canOpenChat = isMine && !rejected && (dealStatus === 'FUNDED' || dealStatus === 'ACTIVE');
	// Завершённая сделка: «Прочитать отзыв» (если оставили мне), иначе «Оставить отзыв» или «Мой отзыв»
	const reviewed = order.deal?.reviewed;
	const theirsDone = isOwn ? reviewed?.byFreelancer : reviewed?.byCustomer;
	const mineDone = isOwn ? reviewed?.byCustomer : reviewed?.byFreelancer;
	const canReview = isMine && !rejected && order.deal?.status === 'COMPLETED';
	let reviewLabel = 'Оставить отзыв';
	if (theirsDone) reviewLabel = 'Прочитать отзыв';
	else if (mineDone) reviewLabel = 'Мой отзыв';
	const hasPrimary = canChooseExecutor || canFreeze || canOpenChat || canReview;

	return (
		<article className={styles.card}>
			<span className={styles.date}>{formatDate(order.createdAt)}</span>
			{!isMine && onToggleFavorite && (
				<button
					type="button"
					className={clsx(styles.favorite, order.isFavorite && styles.favoriteActive)}
					onClick={() => onToggleFavorite(order.id, !order.isFavorite)}
					aria-pressed={Boolean(order.isFavorite)}
					aria-label={order.isFavorite ? 'Убрать из избранного' : 'В избранное'}
				>
					<IconLike className={styles.favoriteIcon} />
				</button>
			)}

			{isMine && (
				<div className={styles.status}>
					<StatusBadge
						badge={getDealBadge({ order, role: isOwn ? 'CUSTOMER' : 'FREELANCER', rejected })}
					/>
				</div>
			)}

			<h3 className={styles.title}>{order.title}</h3>

			{!isMine && (
				<div className={styles.rating}>
					<span className={styles.ratingLabel}>
						Рейтинг<span className={styles.labelExtra}> заказчика</span>
					</span>
					{rating == null ? (
						<span className={styles.ratingValue}>Пока нет оценок</span>
					) : (
						<div className={styles.stars}>
							<RatingStars value={rating} />
							<span className={styles.ratingValue}>{rating.toFixed(1)}/5</span>
						</div>
					)}
				</div>
			)}

			{isAssigned && (
				<div className={styles.budget}>
					<span className={styles.budgetLabel}>Заказчик</span>
					<span className={styles.budgetValue}>{order.customer.name}</span>
				</div>
			)}

			{isOwn && order.executor && (
				<div className={styles.budget}>
					<span className={styles.budgetLabel}>Исполнитель</span>
					<span className={styles.budgetValue}>{order.executor.name}</span>
				</div>
			)}

			<div className={styles.budget}>
				<span className={styles.budgetLabel}>Бюджет проекта</span>
				<span className={styles.budgetLabel}>
					Бюджет<span className={styles.labelExtra}> проекта</span>
				</span>
				{order.budget == null ? 'Не указан' : formatBudget(order.budget)}
			</div>

			{/* Дедлайн показываем только у заказа в работе (в «Сделки → Активные») */}
			{isMine && order.status === 'IN_PROGRESS' && order.deadline && !rejected && (
				<div className={styles.budget}>
					<span className={styles.budgetLabel}>Дедлайн</span>
					<span className={styles.budgetValue}>{formatDeadline(order.deadline)}</span>
				</div>
			)}

			{order.tools.length > 0 && (
				<div className={styles.tools}>
					<span className={styles.toolsLabel}>Инструменты</span>
					<div className={styles.toolsList}>
						{order.tools.map((tool) => (
							<span key={tool} className={styles.tool}>
								{tool}
							</span>
						))}
					</div>
				</div>
			)}

			<div className={styles.actions}>
				{canChooseExecutor && (
					<Button variant="primary" onClick={() => onDetails?.(order.id)}>
						Выбрать исполнителя
					</Button>
				)}
				{canFreeze && (
					<Button variant="primary" onClick={() => onFreeze?.(order.id)}>
						Заморозить средства
					</Button>
				)}
				{canOpenChat && (
					<Button variant="primary" onClick={() => onOpenChat?.(order.id)}>
						Перейти в сообщения
					</Button>
				)}
				{canReview && (
					<Button variant="primary" onClick={() => onReview?.(order)}>
						{reviewLabel}
					</Button>
				)}
				<Button
					variant={hasPrimary ? 'secondary' : 'primary'}
					onClick={() => onDetails?.(order.id)}
				>
					Подробнее
				</Button>
			</div>
		</article>
	);
}
