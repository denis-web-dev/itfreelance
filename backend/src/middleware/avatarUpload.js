import multer from 'multer';
import ApiError from '../utils/ApiError.js';

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

const upload = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: MAX_AVATAR_SIZE, files: 1, fields: 0 },
}).single('avatar');

const MESSAGES = {
	LIMIT_FILE_SIZE: 'Фото больше 5 МБ',
	LIMIT_UNEXPECTED_FILE: 'Передайте одно фото в поле avatar',
	LIMIT_FILE_COUNT: 'Передайте одно фото',
};

export const avatarUpload = (req, res, next) => {
	upload(req, res, (error) => {
		if (!error) return next();
		if (error instanceof multer.MulterError) {
			return next(ApiError.badRequest(MESSAGES[error.code] ?? 'Не удалось загрузить фото'));
		}
		return next(error);
	});
};
