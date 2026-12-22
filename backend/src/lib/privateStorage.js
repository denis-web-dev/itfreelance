import { mkdir, rm, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';

// Закрытая папка: не раздаётся как статика, скачать можно только через /api/v1/files
const root = () => path.resolve(process.env.ATTACHMENTS_DIR ?? 'storage/attachments');

const resolveKey = (key) => {
	if (!/^[a-f0-9]{32}$/.test(key)) throw new Error('Некорректный ключ файла');
	return path.join(root(), key.slice(0, 2), key);
};

export const saveFile = async (key, buffer) => {
	const file = resolveKey(key);
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, buffer, { flag: 'wx' });
};

export const openFile = (key) => createReadStream(resolveKey(key));

export const removeFile = (key) => rm(resolveKey(key), { force: true });
