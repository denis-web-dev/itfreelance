import { createHmac, timingSafeEqual } from 'node:crypto';

const WINDOW_SECONDS = 600;

const secret = () => {
	const value =
		process.env.FILE_URL_SECRET ??
		(process.env.NODE_ENV === 'production' ? null : 'dev-only-file-secret');
	if (!value) throw new Error('Не задан FILE_URL_SECRET');
	return value;
};

const sign = (attachmentId, userId, expires) =>
	createHmac('sha256', secret()).update(`${attachmentId}.${userId}.${expires}`).digest('base64url');

// Ссылка действует от 10 до 20 минут: срок округляется до окна, подпись привязана к пользователю
export const buildFileUrl = (attachmentId, userId, now = Date.now()) => {
	const expires = (Math.floor(now / 1000 / WINDOW_SECONDS) + 2) * WINDOW_SECONDS;
	const signature = sign(attachmentId, userId, expires);
	return `/api/v1/files/${attachmentId}?u=${userId}&e=${expires}&s=${signature}`;
};

export const verifyFileLink = ({ attachmentId, userId, expires, signature, now = Date.now() }) => {
	const expiresAt = Number(expires);
	if (!Number.isInteger(expiresAt) || expiresAt * 1000 < now) return false;

	const expected = Buffer.from(sign(attachmentId, userId, expiresAt));
	const actual = Buffer.from(signature);
	return expected.length === actual.length && timingSafeEqual(expected, actual);
};
