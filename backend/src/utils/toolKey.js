// «Node.js», «NodeJS» и «node js» дают один ключ: по нему ищем и фильтруем.
// Правила те же, что в миграции (UPDATE ... toolsKeys) и в frontend/src/utils/toolKey.js
export const toolKey = (name) => {
	const key = name.toLowerCase().replace(/[\s._/\\-]+/g, '');
	return key.length > 4 && key.endsWith('js') ? key.slice(0, -2) : key;
};

export const toolKeys = (tools = []) => [...new Set(tools.map(toolKey).filter(Boolean))];
