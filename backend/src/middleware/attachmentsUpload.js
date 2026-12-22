import multer from 'multer';
import ApiError from '../utils/ApiError.js';
import { MAX_FILE_SIZE, MAX_FILES } from '../lib/attachments.js';

const upload = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES, fields: 5, fieldSize: 20_000 },
}).array('files', MAX_FILES);

const MESSAGES = {
	LIMIT_FILE_SIZE: 'Файл слишком большой: максимум 10 МБ',
	LIMIT_FILE_COUNT: `Не больше ${MAX_FILES} файлов за раз`,
	LIMIT_UNEXPECTED_FILE: `Не больше ${MAX_FILES} файлов за раз`,
};

// Для обычных JSON-запросов multer ничего не делает и просто передаёт управление дальше
export const attachmentsUpload = (req, res, next) => {
	upload(req, res, (error) => {
		if (!error) return next();
		if (error instanceof multer.MulterError) {
			return next(ApiError.badRequest(MESSAGES[error.code] ?? 'Не удалось загрузить файлы'));
		}
		return next(error);
	});
};
