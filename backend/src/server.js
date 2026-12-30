import 'dotenv/config';
import app from './app.js';

const PORT = process.env.PORT || 5000;
const HOST = process.env.NODE_ENV === 'production' ? '127.0.0.1' : undefined;

app.listen(PORT, HOST, (error) => {
	if (error) throw error;

	console.log(`🚀 Сервер запущен на порту ${PORT}`);
});
