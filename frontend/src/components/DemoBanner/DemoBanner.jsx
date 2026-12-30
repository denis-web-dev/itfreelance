import styles from './DemoBanner.module.css';

/** Предупреждение о демо-режиме внизу каждой страницы */
export default function DemoBanner() {
	return (
		<p className={styles.banner}>
			Это демо-версия проекта. Не вводите настоящие персональные данные, платежи условные.
		</p>
	);
}
