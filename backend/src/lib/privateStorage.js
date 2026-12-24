import { mkdir, rm, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';

// Закрытая папка: не раздаётся как статика. Вложения лежат в корне, аватарки в подпапке avatars
const root = () => path.resolve(process.env.ATTACHMENTS_DIR ?? 'storage/attachments');

const resolveKey = (key, namespace) => {
	if (!/^[a-f0-9]{32}$/.test(key)) throw new Error('Некорректный ключ файла');
	const base = namespace ? path.join(root(), namespace) : root();
	return path.join(base, key.slice(0, 2), key);
};

export const saveFile = async (key, buffer, namespace) => {
	const file = resolveKey(key, namespace);
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, buffer, { flag: 'wx' });
};

export const openFile = (key, namespace) => createReadStream(resolveKey(key, namespace));

export const removeFile = (key, namespace) => rm(resolveKey(key, namespace), { force: true });
