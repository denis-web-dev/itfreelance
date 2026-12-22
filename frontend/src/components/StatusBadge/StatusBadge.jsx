import clsx from 'clsx';
import IconAtWork from '../../assets/icons/status/at-work.svg?react';
import IconClock from '../../assets/icons/status/clock.svg?react';
import IconCompleted from '../../assets/icons/status/completed.svg?react';
import IconDone from '../../assets/icons/status/done.svg?react';
import IconExecutor from '../../assets/icons/status/executor-avatar.svg?react';
import IconPayment from '../../assets/icons/status/payment.svg?react';
import IconRejected from '../../assets/icons/status/rejected.svg?react';
import IconRevision from '../../assets/icons/status/revision.svg?react';
import styles from './StatusBadge.module.css';

const ICONS = {
	'at-work': IconAtWork,
	waiting: IconClock,
	completed: IconCompleted,
	done: IconDone,
	executor: IconExecutor,
	payment: IconPayment,
	rejected: IconRejected,
	revision: IconRevision,
};

/** Значок и подпись статуса. badge берётся из utils/dealStatus.js */
export default function StatusBadge({ badge, className }) {
	const Icon = ICONS[badge.key] ?? IconClock;

	return (
		<span className={clsx(styles.badge, badge.muted && styles.muted, className)}>
			<Icon className={styles.icon} aria-hidden="true" />
			<span className={clsx(styles.label, badge.urgent && styles.urgent)}>{badge.label}</span>
			{badge.pos != null && (
				<>
					<span aria-hidden="true">•</span>
					<span className={styles.stage}>
						Этап {badge.pos}
						{badge.total != null && <span className={styles.total}>/{badge.total}</span>}
					</span>
				</>
			)}
		</span>
	);
}
