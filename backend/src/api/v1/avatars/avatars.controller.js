import ApiError from '../../../utils/ApiError.js';
import { openFile } from '../../../lib/privateStorage.js';
import * as avatarsService from './avatars.service.js';

export const upload = async (req, res, next) => {
	try {
		const data = await avatarsService.setAvatar(req.user.id, req.file);
		res.status(200).json({ success: true, message: 'Фото обновлено', data });
	} catch (error) {
		next(error);
	}
};

export const remove = async (req, res, next) => {
	try {
		const data = await avatarsService.deleteAvatar(req.user.id);
		res.status(200).json({ success: true, message: 'Фото удалено', data });
	} catch (error) {
		next(error);
	}
};

// Картинка аватарки. Читает только папку аватарок, адрес меняется при каждой замене фото,
// поэтому браузеру можно кэшировать надолго
export const serve = (req, res, next) => {
	const { key } = req.params;
	if (!avatarsService.isAvatarKey(key)) return next(ApiError.notFound('Файл не найден'));

	const stream = openFile(key, avatarsService.NAMESPACE);
	stream.on('error', (error) => {
		if (res.headersSent) {
			res.destroy(error);
			return;
		}
		next(error.code === 'ENOENT' ? ApiError.notFound('Файл не найден') : error);
	});
	stream.once('open', () => {
		res.status(200).set({
			'Content-Type': 'image/webp',
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'; sandbox",
			'Cross-Origin-Resource-Policy': 'cross-origin',
			'Cache-Control': 'public, max-age=31536000, immutable',
		});
		stream.pipe(res);
	});
};
