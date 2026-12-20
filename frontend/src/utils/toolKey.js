// Те же правила, что на сервере: «Node.js», «NodeJS» и «node js» это один и тот же инструмент
export const toolKey = (name) => {
	const key = name.toLowerCase().replace(/[\s._/\\-]+/g, '');
	return key.length > 4 && key.endsWith('js') ? key.slice(0, -2) : key;
};
