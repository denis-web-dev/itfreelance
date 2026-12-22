// Правила совпадают с сервером (backend/src/lib/attachments.js)
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_FILES = 5;

export const ACCEPT = '.pdf,.docx,.xlsx,.pptx,.txt,.png,.jpg,.jpeg,.webp';
const ALLOWED_EXTENSIONS = new Set(ACCEPT.replace(/\./g, '').split(','));

const extensionOf = (name) => name.split('.').pop().toLowerCase();

export const formatFileSize = (bytes) => {
	if (bytes < 1024) return `${bytes} Б`;
	if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
};

// Добавляет выбранные файлы к уже выбранным. Возвращает новый список и сообщение об ошибке,
// если что-то не подошло (подошедшие файлы всё равно добавляются)
export const mergeFiles = (current, incoming) => {
	const files = [...current];
	let error = '';

	for (const file of incoming) {
		if (files.length >= MAX_FILES) {
			error = `Не больше ${MAX_FILES} файлов за раз`;
			break;
		}
		if (!ALLOWED_EXTENSIONS.has(extensionOf(file.name))) {
			error = `Файл «${file.name}» не подходит. Разрешены PDF, Word, Excel, PowerPoint, TXT и изображения`;
			continue;
		}
		if (file.size === 0) {
			error = `Файл «${file.name}» пустой`;
			continue;
		}
		if (file.size > MAX_FILE_SIZE) {
			error = `Файл «${file.name}» больше 10 МБ`;
			continue;
		}
		files.push(file);
	}

	return { files, error };
};
