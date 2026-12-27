// Отправка писем. Пока почта не подключена: вне production ссылка печатается в консоль сервера,
// в тестах письма складываются в outbox. SMTP подключим отдельно
export const outbox = [];

export const sendPasswordResetEmail = async ({ to, link }) => {
	if (process.env.NODE_ENV === 'test') {
		outbox.push({ to, link });
		return;
	}
	if (process.env.NODE_ENV === 'production') {
		// SMTP ещё не подключён: не пишем в логи ни адрес, ни ссылку с токеном
		console.error('[mailer] Письмо не отправлено: SMTP не настроен');
	} else {
		console.log(`\n[Письмо] Сброс пароля для ${to}\n${link}\n`);
	}
};
