// Приводит опыт и сферу деятельности исполнителей к заданным спискам.
// Проверка без изменений: node scripts/normalizeExperienceAndSphere.js
// Запись в базу:           node scripts/normalizeExperienceAndSphere.js --apply
import prisma from '../src/lib/prisma.js';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../src/constants/profileOptions.js';

const clean = (text) => text.toLowerCase().replace(/ё/g, 'е').trim();

// «3 года», «5», «полгода», «без опыта» -> одно из значений списка
const experienceFrom = (text) => {
	const value = clean(text);
	if (value.includes('нет') || value.includes('без опыт')) return 'Нет опыта';
	if (value.includes('мес') || value.includes('менее') || value.includes('полгода')) {
		return 'До 1 года';
	}
	const match = value.match(/\d+/);
	if (!match) return null;
	const years = Number(match[0]);
	if (years === 0) return 'Нет опыта';
	if (years < 3) return 'От 1 до 3 лет';
	if (years < 5) return 'От 3 до 5 лет';
	if (years < 10) return 'От 5 до 10 лет';
	return 'Более 10 лет';
};

// Слова-подсказки по порядку: более конкретное раньше общего (fullstack раньше frontend и backend)
const SPHERE_RULES = [
	[/full[\s-]?stack|фулстек|фуллстек/, 'Fullstack разработка'],
	[/front|фронт/, 'Frontend разработка'],
	[/back|бэк|бек/, 'Backend разработка'],
	[/мобил|android|андроид|ios|flutter|react native/, 'Мобильная разработка'],
	[/devops|девопс|администрир/, 'DevOps и инфраструктура'],
	[/\bui\b|\bux\b|дизайн|design/, 'UX/UI-дизайн'],
	[/\bqa\b|тестир|тестиров/, 'QA тестирование'],
	[/маркетинг|marketing|\bseo\b|\bsmm\b/, 'Digital-маркетинг'],
	[/копирайт|контент|редактор|текст/, 'Копирайтинг и контент'],
	[/аналит|data|дата/, 'Аналитика и Data Science'],
];

const sphereFrom = (text) => {
	const value = clean(text);
	return SPHERE_RULES.find(([pattern]) => pattern.test(value))?.[1] ?? null;
};

const apply = process.argv.includes('--apply');

const profiles = await prisma.profile.findMany({
	where: { user: { role: 'FREELANCER' } },
	select: { userId: true, experience: true, sphere: true },
});

let changed = 0;
const unknown = [];

for (const profile of profiles) {
	const data = {};

	for (const [field, list, convert] of [
		['experience', EXPERIENCE_LEVELS, experienceFrom],
		['sphere', FREELANCER_SPHERES, sphereFrom],
	]) {
		const value = profile[field];
		if (!value || list.includes(value)) continue;
		const target = convert(value);
		if (target) {
			console.log(`${field}: ${value}  →  ${target}`);
			data[field] = target;
		} else {
			unknown.push(`${field}: ${value}`);
		}
	}

	if (Object.keys(data).length > 0) {
		changed += 1;
		if (apply) await prisma.profile.update({ where: { userId: profile.userId }, data });
	}
}

console.log(
	`\nИсполнителей: ${profiles.length}, профилей к спискам приведено: ${changed}${apply ? '' : ' (пробный запуск, ничего не записано)'}`,
);
if (unknown.length > 0) {
	console.log('Не удалось определить (пусть выберут сами при редактировании профиля):');
	for (const value of [...new Set(unknown)]) console.log(`  ${value}`);
}

await prisma.$disconnect();
