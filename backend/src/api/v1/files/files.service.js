import prisma from '../../../lib/prisma.js';
import ApiError from '../../../utils/ApiError.js';

// Файл отдаём только участнику чата, к которому он относится
export const getFileForUser = async (userId, attachmentId) => {
	const file = await prisma.attachment.findFirst({
		where: {
			id: attachmentId,
			conversation: { OR: [{ customerId: userId }, { freelancerId: userId }] },
		},
		select: { originalName: true, mimeType: true, size: true, storageKey: true },
	});
	if (!file) throw ApiError.notFound('Файл не найден');
	return file;
};
