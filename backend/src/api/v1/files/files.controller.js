import ApiError from '../../../utils/ApiError.js';
import { verifyFileLink } from '../../../lib/fileLinks.js';
import { openFile } from '../../../lib/privateStorage.js';
import { getFileForUser } from './files.service.js';

const asciiFallback = (name) => name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');

const disposition = (file) => {
	// Картинки показываем в странице, всё остальное скачивается
	const type = file.mimeType.startsWith('image/') ? 'inline' : 'attachment';
	const encoded = encodeURIComponent(file.originalName).replace(
		/['()*]/g,
		(char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
	);
	return `${type}; filename="${asciiFallback(file.originalName)}"; filename*=UTF-8''${encoded}`;
};

export const download = async (req, res, next) => {
	try {
		const { u, e, s } = req.query;
		const valid =
			typeof u === 'string' &&
			typeof e === 'string' &&
			typeof s === 'string' &&
			verifyFileLink({ attachmentId: req.params.id, userId: u, expires: e, signature: s });
		if (!valid) throw ApiError.forbidden('Ссылка недействительна или устарела');

		// Подпись подтверждает пользователя, а участие в чате проверяем ещё раз по базе
		const file = await getFileForUser(u, req.params.id);

		res.status(200).set({
			'Content-Type': file.mimeType,
			'Content-Length': String(file.size),
			'Content-Disposition': disposition(file),
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'; sandbox",
			'Cross-Origin-Resource-Policy': 'cross-origin',
			'Cache-Control': 'private, max-age=300',
		});

		const stream = openFile(file.storageKey);
		stream.on('error', next);
		stream.pipe(res);
	} catch (error) {
		next(error);
	}
};
