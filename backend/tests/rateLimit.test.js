import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';

describe('Ограничение запросов', () => {
	// В тестах лимиты выключены, здесь включаем их обратно
	beforeAll(() => vi.stubEnv('NODE_ENV', 'development'));
	afterAll(() => vi.unstubAllEnvs());

	it('обновление токена не блокируется после 10 запросов', async () => {
		for (let i = 0; i < 15; i += 1) {
			const res = await request(app).post('/api/v1/auth/refresh');
			expect(res.status).not.toBe(429);
		}
	});

	it('блокирует вход после 10 неудачных попыток', async () => {
		for (let i = 0; i < 10; i += 1) {
			const res = await request(app).post('/api/v1/auth/login').send({});
			expect(res.status).not.toBe(429);
		}

		const blocked = await request(app).post('/api/v1/auth/login').send({});
		expect(blocked.status).toBe(429);
	});
});
