import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import profileRoutes from './api/v1/profile/profile.routes.js';
import portfolioRoutes from './api/v1/portfolio/portfolio.routes.js';
import notificationsRoutes from './api/v1/notifications/notifications.routes.js';
import conversationsRoutes from './api/v1/conversations/conversations.routes.js';
import { authRateLimiter } from './middleware/rateLimiter.js';
import ordersRoutes from './api/v1/orders/orders.routes.js';
import errorHandler from './middleware/errorHandler.js';
import authRoutes from './api/v1/auth/auth.routes.js';
import { swaggerUi, specs } from './config/swagger.js';
import { uploadsDir } from './lib/storage.js';
import prisma from './lib/prisma.js';
import walletRoutes from './api/v1/wallet/wallet.routes.js';
import filesRoutes from './api/v1/files/files.routes.js';
import reviewsRoutes from './api/v1/reviews/reviews.routes.js';
import avatarsRoutes from './api/v1/avatars/avatars.routes.js';
import settingsRoutes from './api/v1/settings/settings.routes.js';
import freelancersRoutes from './api/v1/freelancers/freelancers.routes.js';

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

// Перед приложением стоит один прокси (nginx): берём IP посетителя из X-Forwarded-For
if (isProduction) app.set('trust proxy', 1);

app.use(helmet());

// В production фронтенд и API на одном домене, CORS нужен только при разработке
app.use(
	cors({
		origin: isProduction ? false : ['http://localhost:5173', 'http://127.0.0.1:5173'],
		credentials: true,
	}),
);
app.use(express.json());
app.use(cookieParser());

// Загруженные файлы: имена случайные, список папок выключен, браузеру запрещено «угадывать» тип
app.use(
	'/uploads',
	express.static(uploadsDir(), {
		index: false,
		dotfiles: 'deny',
		maxAge: '1y',
		immutable: true, // имя файла уникальное, при замене картинки создаётся новый файл
		setHeaders: (res) => {
			res.setHeader('X-Content-Type-Options', 'nosniff');
			res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
		},
	}),
);

// Проверка, что сервер и база отвечают (для мониторинга)
app.get('/api/health', async (req, res) => {
	try {
		await prisma.$queryRaw`SELECT 1`;
		res.json({ success: true });
	} catch (error) {
		console.error('Проверка базы не прошла:', error.message);
		res.status(503).json({ success: false });
	}
});
app.use('/api/v1/auth', authRateLimiter);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/profile', profileRoutes);
app.use('/api/v1/portfolio', portfolioRoutes);
app.use('/api/v1/notifications', notificationsRoutes);
app.use('/api/v1/conversations', conversationsRoutes);
app.use('/api/v1/orders', ordersRoutes);
app.use('/api/v1/wallet', walletRoutes);
app.use('/api/v1/files', filesRoutes);
app.use('/api/v1/reviews', reviewsRoutes);
app.use('/api/v1/avatars', avatarsRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/freelancers', freelancersRoutes);

if (!isProduction) app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs));

app.use((req, res) => res.status(404).json({ success: false, message: 'Маршрут не найден' }));
app.use(errorHandler);

export default app;
