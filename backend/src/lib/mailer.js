// Отправка писем. Пока почта не подключена: вне production ссылка печатается в консоль сервера,
// в тестах письма складываются в outbox. SMTP подключим отдельно
export const outbox = [];

export const sendPasswordResetEmail = async ({ to, link }) => {
	if (process.env.NODE_ENV === 'test') {
		outbox.push({ to, link });
		return;
	}
	if (process.env.NODE_ENV === 'production') {
		// Сюда позже подключим SMTP; ссылку в журнал не печатаем: это секрет
		throw new Error('Отправка писем не настроена');
	}
	console.log(`\n[Письмо] Сброс пароля для ${to}\n${link}\n`);
};
