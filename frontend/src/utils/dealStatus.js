// Статус заказа или сделки по макету Status.jpg.
// key: какая иконка, label: подпись, urgent: красный цвет (нужно действие), pos/total: «Этап 2/3»
export const getDealBadge = ({ order, role, rejected = false }) => {
	if (rejected) return { key: 'rejected', label: 'Отклонено' };
	if (order.deal?.status === 'CANCELLED') return { key: 'rejected', label: 'Сделка прервана' };
	const { status, deal } = order;
	if (status === 'CANCELLED') return { key: 'rejected', label: 'Снят с публикации' };
	if (status === 'COMPLETED' || deal?.status === 'COMPLETED') {
		return { key: 'completed', label: 'Завершено' };
	}
	if (status === 'OPEN') return { key: 'waiting', label: 'Ожидает исполнителя' };
	if (!deal) return { key: 'at-work', label: 'В работе' };

	switch (deal.status) {
		case 'AWAITING_FUNDS':
			return role === 'CUSTOMER'
				? { key: 'payment', label: 'Ожидает оплаты', urgent: true }
				: { key: 'executor', label: 'Выбран исполнитель' };
		case 'FUNDED':
			return role === 'CUSTOMER'
				? { key: 'waiting', label: 'Ожидает ответа', urgent: true }
				: { key: 'executor', label: 'Выбран исполнитель' };
		case 'CANCELLED':
			return { key: 'rejected', label: 'Отклонено' };
		default: {
			const stage = deal.currentStage;
			const pos = stage?.position;
			if (stage?.status === 'IN_REVIEW') {
				// Заказчику нужно решение (красный), исполнитель ждёт
				return role === 'CUSTOMER'
					? { key: 'done', label: 'Готово к сдаче', urgent: true, pos }
					: { key: 'waiting', label: 'На проверке', pos };
			}
			if (stage?.status === 'REVISION') {
				return { key: 'revision', label: 'На доработке', urgent: role === 'FREELANCER', pos };
			}
			return { key: 'at-work', label: 'В работе', pos, total: deal.stagesTotal };
		}
	}
};

// Статус одного этапа в панели сделки (в чате)
export const getStageBadge = (stage) => {
	switch (stage.status) {
		case 'ACCEPTED':
			return { key: 'completed', label: 'Завершено', pos: stage.position };
		case 'IN_PROGRESS':
			return { key: 'at-work', label: 'В работе', pos: stage.position };
		case 'IN_REVIEW':
			return { key: 'waiting', label: 'На проверке', urgent: true, pos: stage.position };
		case 'REVISION':
			return { key: 'revision', label: 'На доработке', pos: stage.position };
		default:
			return { key: 'waiting', label: 'Ожидает', muted: true, pos: stage.position };
	}
};
