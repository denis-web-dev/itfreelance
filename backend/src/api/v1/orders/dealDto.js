import { toAttachmentDto } from '../../../lib/attachments.js';

export const attachmentSelect = { id: true, originalName: true, mimeType: true, size: true };

// Этапы сделки с последней сдачей исполнителя
export const dealStagesSelect = {
	select: {
		position: true,
		title: true,
		amount: true,
		status: true,
		submissions: {
			orderBy: { createdAt: 'desc' },
			take: 1,
			select: {
				comment: true,
				createdAt: true,
				attachments: { select: attachmentSelect, orderBy: { createdAt: 'asc' } },
			},
		},
	},
	orderBy: { position: 'asc' },
};

export const toStageDto = ({ submissions, ...stage }, userId) => {
	const last = submissions[0];
	return {
		...stage,
		submission: last
			? {
					comment: last.comment,
					createdAt: last.createdAt,
					attachments: last.attachments.map((file) => toAttachmentDto(file, userId)),
				}
			: null,
	};
};
