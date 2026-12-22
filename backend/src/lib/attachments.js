import { randomBytes } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';
import ApiError from '../utils/ApiError.js';
import { buildFileUrl } from './fileLinks.js';
import { removeFile, saveFile } from './privateStorage.js';

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_FILES = 5;

// Разрешено то, что определилось по содержимому файла
const ALLOWED_TYPES = new Set([
	'application/pdf',
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	'application/vnd.openxmlformats-officedocument.presentationml.presentation',
	'image/png',
	'image/jpeg',
	'image/webp',
]);

const REJECT_MESSAGE =
	'Недопустимый тип файла. Разрешены PDF, Word, Excel, PowerPoint, TXT и изображения PNG, JPG, WebP';

// multer отдаёт имя в latin1: возвращаем нормальный UTF-8 (кириллица в именах)
const fixEncoding = (name) => {
	if ([...name].some((char) => char.codePointAt(0) > 255)) return name;
	const decoded = Buffer.from(name, 'latin1').toString('utf8');
	return decoded.includes('\uFFFD') ? name : decoded;
};

// Имя для показа: без путей и служебных символов, расширение берём то, что определили сами
export const sanitizeName = (rawName, extension) => {
	const name = fixEncoding(rawName ?? '').replace(/\\/g, '/');
	const base = path
		.basename(name, path.extname(name))
		.replace(/[\p{Cc}<>:"/\\|?*]+/gu, '')
		.trim()
		.slice(0, 100);
	return `${base || 'file'}.${extension}`;
};

// У текста нет сигнатуры: принимаем только настоящий UTF-8 без нулевых байтов
const looksLikeText = (buffer) => {
	if (buffer.includes(0)) return false;
	try {
		new TextDecoder('utf-8', { fatal: true }).decode(buffer);
		return true;
	} catch {
		return false;
	}
};

const inspectFile = async (file) => {
	if (!file.buffer?.length) throw ApiError.badRequest('Файл пустой');
	const detected = await fileTypeFromBuffer(file.buffer);

	if (detected && ALLOWED_TYPES.has(detected.mime)) {
		if (detected.mime.startsWith('image/')) {
			// Картинку пересобираем: пропадают метаданные и всё лишнее внутри файла
			try {
				const buffer = await sharp(file.buffer)
					.rotate()
					.resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
					.webp({ quality: 85 })
					.toBuffer();
				return { buffer, mimeType: 'image/webp', name: sanitizeName(file.originalname, 'webp') };
			} catch {
				throw ApiError.badRequest('Не удалось обработать изображение');
			}
		}
		return {
			buffer: file.buffer,
			mimeType: detected.mime,
			name: sanitizeName(file.originalname, detected.ext),
		};
	}

	const isTxt = path.extname(fixEncoding(file.originalname ?? '')).toLowerCase() === '.txt';
	if (!detected && isTxt && looksLikeText(file.buffer)) {
		return {
			buffer: file.buffer,
			mimeType: 'text/plain',
			name: sanitizeName(file.originalname, 'txt'),
		};
	}

	throw ApiError.badRequest(REJECT_MESSAGE);
};

export const discardFiles = async (stored) => {
	await Promise.all(stored.map((file) => removeFile(file.storageKey).catch(() => {})));
};

// Проверяет все файлы и записывает на диск. Если хоть один не подошёл, уже записанные удаляются
export const storeFiles = async (files = []) => {
	const stored = [];
	try {
		for (const file of files) {
			const checked = await inspectFile(file);
			const storageKey = randomBytes(16).toString('hex');
			await saveFile(storageKey, checked.buffer);
			stored.push({
				originalName: checked.name,
				mimeType: checked.mimeType,
				size: checked.buffer.length,
				storageKey,
			});
		}
		return stored;
	} catch (error) {
		await discardFiles(stored);
		throw error;
	}
};

// Что отдаём клиенту: без ключа на диске, зато с подписанной ссылкой для этого пользователя
export const toAttachmentDto = (file, userId) => ({
	id: file.id,
	name: file.originalName,
	mimeType: file.mimeType,
	size: file.size,
	isImage: file.mimeType.startsWith('image/'),
	url: buildFileUrl(file.id, userId),
});
