import { useState } from 'react';
import styles from './CookieNotice.module.css';

const STORAGE_KEY = 'cookieNoticeAccepted';

// localStorage может быть недоступен (приватный режим, запрет в настройках)
function wasAccepted() {
	try {
		return localStorage.getItem(STORAGE_KEY) === '1';
	} catch {
		return false;
	}
}

export default function CookieNotice() {
	// Функция в useState читает хранилище один раз, без эффекта и лишней перерисовки
	const [visible, setVisible] = useState(() => !wasAccepted());

	if (!visible) return null;

	const accept = () => {
		try {
			localStorage.setItem(STORAGE_KEY, '1');
		} catch {
			// Не сохранилось: уведомление появится снова после перезагрузки
		}
		setVisible(false);
	};

	return (
		<section className={styles.notice} aria-label="Уведомление о cookie">
			<p className={styles.text}>Этот сайт использует cookie.</p>
			<button type="button" className={styles.button} onClick={accept}>
				Хорошо
			</button>
		</section>
	);
}
