import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';
import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';
import { removeFile, saveFile } from '../../../lib/privateStorage.js';

export const NAMESPACE = 'avatars';
const URL_PREFIX = '/api/v1/avatars/';
const KEY_PATTERN = /^[a-f0-9]{32}$/;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Ключ файла из адреса аватарки: только если это именно наш адрес
const keyFromUrl = (url) => {
	if (!url?.startsWith(URL_PREFIX)) return null;
	const key = url.slice(URL_PREFIX.length);
	return KEY_PATTERN.test(key) ? key : null;
};

const removeOld = async (url) => {
	const key = keyFromUrl(url);
	if (key) await removeFile(key, NAMESPACE).catch(() => {});
};

// Новая аватарка: проверка по содержимому, квадрат 512×512 по центру, метаданные
// (в том числе геопозиция съёмки) удаляются, старый файл заменяется
export const setAvatar = async (userId, file) => {
	if (!file?.buffer?.length) throw ApiError.badRequest('Выберите файл с фото');

	const detected = await fileTypeFromBuffer(file.buffer);
	if (!detected || !ALLOWED_TYPES.has(detected.mime)) {
		throw ApiError.badRequest('Фото должно быть в формате JPG, PNG или WebP');
	}

	let buffer;
	try {
		buffer = await sharp(file.buffer, { limitInputPixels: 50_000_000 })
			.rotate()
			.resize(512, 512, { fit: 'cover' })
			.webp({ quality: 85 })
			.toBuffer();
	} catch {
		throw ApiError.badRequest('Не удалось обработать изображение');
	}

	const key = randomBytes(16).toString('hex');
	await saveFile(key, buffer, NAMESPACE);

	const avatarUrl = `${URL_PREFIX}${key}`;
	let previous = null;
	try {
		const profile = await prisma.profile.findUnique({
			where: { userId },
			select: { avatarUrl: true },
		});
		previous = profile?.avatarUrl ?? null;
		await prisma.profile.update({ where: { userId }, data: { avatarUrl } });
	} catch (error) {
		await removeFile(key, NAMESPACE).catch(() => {});
		throw error;
	}

	await removeOld(previous);
	return { avatarUrl };
};

export const deleteAvatar = async (userId) => {
	const profile = await prisma.profile.findUnique({
		where: { userId },
		select: { avatarUrl: true },
	});
	await prisma.profile.update({ where: { userId }, data: { avatarUrl: null } });
	await removeOld(profile?.avatarUrl);
	return { avatarUrl: null };
};

export const isAvatarKey = (key) => KEY_PATTERN.test(key);
