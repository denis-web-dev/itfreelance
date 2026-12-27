import { useState } from 'react';
import clsx from 'clsx';
import AttachButton from '../AttachButton/AttachButton';
import FileChips from '../FileChips/FileChips';
import StatusBadge from '../StatusBadge/StatusBadge';
import IconClock from '../../assets/icons/status/clock.svg?react';
import IconRejected from '../../assets/icons/status/rejected.svg?react';
import { useAuth } from '../../contexts/AuthContext';
import { acceptStage, cancelDeal, requestRevision, submitStage } from '../../services/ordersApi';
import { formatBudget } from '../../utils/format';
import { getStageBadge } from '../../utils/dealStatus';
import ReviewModal from '../ReviewModal/ReviewModal';
import styles from './StagePanel.module.css';

const COMMENT_MAX = 1000;
const URL_PATTERN = /(https?:\/\/[^\s]+)/g;

// Окно отзыва открывается само один раз на сделку: запоминаем в браузере, что оно уже показывалось
const promptKey = (orderId) => `review-prompted:${orderId}`;

const wasPrompted = (orderId) => {
	try {
		return localStorage.getItem(promptKey(orderId)) === '1';
	} catch {
		return false;
	}
};

const markPrompted = (orderId) => {
	try {
		localStorage.setItem(promptKey(orderId), '1');
	} catch {
		// хранилище недоступно: окно просто может показаться повторно
	}
};

// Ссылки http(s) в комментарии кликабельны, остальное выводится как обычный текст
function CommentText({ text }) {
	return (
		<p className={styles.commentText}>
			{text.split(URL_PATTERN).map((part, index) =>
				/^https?:\/\//.test(part) ? (
					<a key={index} href={part} target="_blank" rel="noopener noreferrer">
						{part}
					</a>
				) : (
					part
				),
			)}
		</p>
	);
}

// Сдача исполнителя: комментарий и файлы
function SubmissionCard({ submission }) {
	if (!submission) return null;
	const { comment, attachments } = submission;

	if (!comment && attachments.length === 0) {
		return <p className={styles.note}>Исполнитель сдал этап без комментария</p>;
	}
	return (
		<div className={styles.submission}>
			{comment && (
				<>
					<p className={styles.commentLabel}>Комментарий</p>
					<CommentText text={comment} />
				</>
			)}
			<FileChips items={attachments} />
		</div>
	);
}

const scrollToStage = (el) => {
	if (el) el.parentElement.scrollLeft = el.offsetLeft;
};

export default function StagePanel({ conversation, onChanged }) {
	const { logout } = useAuth();
	const { role, order, deal } = conversation;
	const isCustomer = role === 'CUSTOMER';
	const orderId = order.id;

	const dealStatus = deal?.status;
	const notStarted = !deal || dealStatus === 'FUNDED';
	const dealActive = dealStatus === 'ACTIVE';
	const stages = deal?.stages ?? order.stages ?? [];
	// У прерванной сделки остаются только уже оплаченные этапы
	const visibleStages =
		dealStatus === 'CANCELLED' ? stages.filter((stage) => stage.status === 'ACCEPTED') : stages;
	const currentStage = deal?.stages.find((stage) => stage.status !== 'ACCEPTED') ?? null;
	const stageStatus = currentStage?.status;
	const reviewed = deal?.reviewed;
	const theirsDone = isCustomer ? reviewed?.byFreelancer : reviewed?.byCustomer;
	const mineDone = isCustomer ? reviewed?.byCustomer : reviewed?.byFreelancer;
	let reviewLabel = 'Оставить отзыв';
	if (theirsDone) reviewLabel = 'Прочитать отзыв';
	else if (mineDone) reviewLabel = 'Мой отзыв';

	const canSubmit = !isCustomer && dealActive && ['IN_PROGRESS', 'REVISION'].includes(stageStatus);
	const canDecide = isCustomer && dealActive && stageStatus === 'IN_REVIEW';
	const canCancel =
		isCustomer && (dealStatus === 'FUNDED' || (dealActive && stageStatus !== 'IN_REVIEW'));

	const [composerOpen, setComposerOpen] = useState(false);
	const [comment, setComment] = useState('');
	const [files, setFiles] = useState([]);
	const [mode, setMode] = useState(null); // 'revision' | 'reject': форма заказчика
	const [reason, setReason] = useState('');
	const [busy, setBusy] = useState(false);
	// Сделка завершена, а партнёра я ещё не оценил(а): окно отзыва открывается само
	const [reviewOpen, setReviewOpen] = useState(
		() => dealStatus === 'COMPLETED' && !mineDone && !wasPrompted(orderId),
	);
	// Статус сменился на «завершена», пока страница была открыта (приняли последний этап)
	const [seenStatus, setSeenStatus] = useState(dealStatus);
	if (seenStatus !== dealStatus) {
		setSeenStatus(dealStatus);
		if (dealStatus === 'COMPLETED' && !mineDone) setReviewOpen(true);
	}

	const closeReview = () => {
		markPrompted(orderId);
		setReviewOpen(false);
	};
	const [error, setError] = useState('');

	const resetForms = () => {
		setComposerOpen(false);
		setComment('');
		setFiles([]);
		setMode(null);
		setReason('');
		setError('');
	};

	const run = async (action) => {
		if (busy) return;
		setBusy(true);
		setError('');
		try {
			await action();
			resetForms();
			onChanged();
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			setError(e.message || 'Не удалось выполнить действие');
		} finally {
			setBusy(false);
		}
	};

	const removeFile = (index) => setFiles((prev) => prev.filter((_, i) => i !== index));

	const handleSubmitStage = () =>
		run(() => submitStage(orderId, currentStage.position, { comment: comment.trim(), files }));

	const handleAccept = () => {
		if (
			!window.confirm(
				`Принять этап ${currentStage.position}? Деньги за этап будут переведены исполнителю.`,
			)
		) {
			return;
		}
		run(() => acceptStage(orderId, currentStage.position));
	};

	const handleRevision = () => {
		if (!reason.trim()) {
			setError('Опишите, что нужно доработать');
			return;
		}
		run(() => requestRevision(orderId, currentStage.position, reason.trim()));
	};

	const handleReject = () => {
		if (!reason.trim()) {
			setError('Укажите причину отклонения');
			return;
		}
		if (
			!window.confirm(
				'Отклонить работу и прервать сделку? Оставшиеся в резерве деньги вернутся на ваш баланс.',
			)
		) {
			return;
		}
		run(() => cancelDeal(orderId, reason.trim()));
	};

	const handleCancelDeal = () => {
		const text =
			dealStatus === 'FUNDED'
				? 'Прервать сделку? Зарезервированные средства вернутся на ваш баланс, заказ будет закрыт.'
				: 'Прервать сделку? Оставшиеся в резерве средства вернутся на ваш баланс, принятые этапы останутся оплаченными. Заказ будет закрыт.';
		if (!window.confirm(text)) return;
		run(() => cancelDeal(orderId));
	};

	let heading = null;
	if (notStarted) {
		heading = (
			<h2 className={styles.heading}>
				<IconClock className={styles.headingIcon} aria-hidden="true" />
				Сделка не запущена
			</h2>
		);
	} else if (dealStatus === 'COMPLETED') {
		heading = <h2 className={styles.heading}>Сделка завершена</h2>;
	} else if (dealStatus === 'CANCELLED') {
		heading = (
			<h2 className={styles.heading}>
				<IconRejected className={styles.headingIcon} aria-hidden="true" />
				{isCustomer ? 'Вы прервали сделку' : 'Отклонён заказчиком'}
			</h2>
		);
	}

	return (
		<aside className={styles.panel} aria-label="Этапы сделки">
			{heading}

			{dealStatus === 'COMPLETED' && (
				<button type="button" className={styles.reviewLink} onClick={() => setReviewOpen(true)}>
					<span className={clsx(styles.mark, styles.markStar)}>★</span>
					{reviewLabel}
				</button>
			)}

			{visibleStages.length > 0 && (
				<ol className={styles.stages}>
					{visibleStages.map((stage) => {
						const isCurrent = dealActive && currentStage?.position === stage.position;

						return (
							<li
								key={stage.position}
								ref={isCurrent ? scrollToStage : undefined}
								className={styles.stage}
							>
								<StatusBadge badge={getStageBadge(stage)} className={styles.stageBadge} />
								<div className={styles.stageBody}>
									<span className={styles.stageTitle}>{stage.title}</span>
									<span className={styles.stageBudget}>
										{formatBudget(stage.amount ?? stage.budget)}
									</span>

									{/* Исполнитель: сдать этап (комментарий, файлы) */}
									{isCurrent && canSubmit && (
										<>
											{stageStatus === 'REVISION' && (
												<p className={styles.note}>
													Заказчик попросил доработку, комментарий в чате. Исправьте и сдайте этап
													заново.
												</p>
											)}
											{composerOpen ? (
												<div className={styles.composer}>
													<textarea
														className={styles.textarea}
														value={comment}
														onChange={(e) => setComment(e.target.value)}
														maxLength={COMMENT_MAX}
														rows={3}
														placeholder="Комментарий"
														aria-label="Комментарий к сдаче этапа"
													/>
													<div className={styles.composerBar}>
														<FileChips items={files} onRemove={removeFile} />
														<AttachButton
															files={files}
															onChange={setFiles}
															onError={setError}
															disabled={busy}
															className={styles.attach}
														/>
													</div>
												</div>
											) : null}
											<div className={styles.linkRow}>
												{composerOpen ? (
													<>
														<button
															type="button"
															className={styles.link}
															onClick={handleSubmitStage}
															disabled={busy}
														>
															<span className={clsx(styles.mark, styles.markArrow)}>→</span>
															Отправить на проверку
														</button>
														<button
															type="button"
															className={styles.linkMuted}
															onClick={resetForms}
															disabled={busy}
														>
															Отмена
														</button>
													</>
												) : (
													<button
														type="button"
														className={styles.link}
														onClick={() => setComposerOpen(true)}
													>
														<span className={clsx(styles.mark, styles.markOk)}>✓</span>
														Сдать этап
													</button>
												)}
											</div>
										</>
									)}

									{/* Сданный этап: карточка с комментарием и файлами видна обоим */}
									{isCurrent && stageStatus === 'IN_REVIEW' && (
										<>
											<SubmissionCard submission={stage.submission} />
											{!isCustomer && (
												<p className={styles.note}>Этап сдан, ждём решения заказчика.</p>
											)}
										</>
									)}

									{/* Заказчик: принять, запросить доработку, отклонить */}
									{isCurrent && canDecide && (
										<>
											{mode === null ? (
												<ul className={styles.decisions}>
													<li>
														<button
															type="button"
															className={styles.link}
															onClick={handleAccept}
															disabled={busy}
														>
															<span className={clsx(styles.mark, styles.markOk)}>✓</span>
															Принять этап
														</button>
													</li>
													<li>
														<button
															type="button"
															className={styles.link}
															onClick={() => {
																setMode('revision');
																setError('');
															}}
															disabled={busy}
														>
															<span className={clsx(styles.mark, styles.markArrow)}>→</span>
															Запросить доработку
														</button>
													</li>
													<li>
														<button
															type="button"
															className={styles.link}
															onClick={() => {
																setMode('reject');
																setError('');
															}}
															disabled={busy}
														>
															<span className={clsx(styles.mark, styles.markReject)}>×</span>
															Отклонить
														</button>
													</li>
												</ul>
											) : (
												<>
													<div className={styles.composer}>
														<textarea
															className={styles.textarea}
															value={reason}
															onChange={(e) => setReason(e.target.value)}
															maxLength={COMMENT_MAX}
															rows={3}
															placeholder={
																mode === 'revision' ? 'Что нужно доработать' : 'Причина отклонения'
															}
															aria-label={
																mode === 'revision'
																	? 'Комментарий к доработке'
																	: 'Причина отклонения'
															}
														/>
													</div>
													{mode === 'reject' && (
														<p className={styles.note}>
															Сделка будет прервана, оставшиеся в резерве деньги вернутся на ваш
															баланс.
														</p>
													)}
													<div className={styles.linkRow}>
														<button
															type="button"
															className={styles.link}
															onClick={mode === 'revision' ? handleRevision : handleReject}
															disabled={busy}
														>
															<span
																className={clsx(
																	styles.mark,
																	mode === 'revision' ? styles.markArrow : styles.markReject,
																)}
															>
																{mode === 'revision' ? '→' : '×'}
															</span>
															{mode === 'revision' ? 'Отправить на доработку' : 'Отклонить сделку'}
														</button>
														<button
															type="button"
															className={styles.linkMuted}
															onClick={() => {
																setMode(null);
																setReason('');
																setError('');
															}}
															disabled={busy}
														>
															Отмена
														</button>
													</div>
												</>
											)}
										</>
									)}
								</div>
							</li>
						);
					})}
				</ol>
			)}

			{notStarted && (
				<p className={styles.note}>
					Сдача этапов и оплата станут доступны после запуска безопасной сделки.
				</p>
			)}

			{canCancel && mode === null && (
				<button
					type="button"
					className={styles.dangerLink}
					onClick={handleCancelDeal}
					disabled={busy}
				>
					Прервать сделку
				</button>
			)}

			{error && (
				<p className={styles.error} role="alert">
					{error}
				</p>
			)}
			{reviewOpen && (
				<ReviewModal
					orderId={orderId}
					onClose={closeReview}
					onChanged={() => {
						markPrompted(orderId);
						onChanged();
					}}
				/>
			)}
		</aside>
	);
}
