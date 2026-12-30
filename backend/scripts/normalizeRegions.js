// Приводит значения поля «Город» в профилях к списку (города в виде «Город, Регион» и регионы).
// Проверка без изменений: node scripts/normalizeRegions.js
// Запись в базу:           node scripts/normalizeRegions.js --apply
import prisma from '../src/lib/prisma.js';
import { PLACES } from '../src/constants/places.js';

const normalize = (text) =>
	text
		.toLowerCase()
		.replace(/ё/g, 'е')
		.replace(/^(г\.?|город)\s+/, '')
		.replace(/\s+/g, ' ')
		.trim();

// Сокращения, которые люди пишут вместо названия
const ALIASES = {
	спб: 'Санкт-Петербург',
	питер: 'Санкт-Петербург',
	мск: 'Москва',
	екб: 'Екатеринбург, Свердловская область',
	ростов: 'Ростов-на-Дону, Ростовская область',
};

const entries = PLACES.map((place) => ({
	place,
	key: normalize(place),
	city: normalize(place.split(', ')[0]),
	isRegion: !place.includes(', '),
}));

// Возвращает { target } или { ambiguous: [...] }, либо null, если ничего не подошло
const findPlace = (value) => {
	const key = normalize(value);
	if (!key) return null;

	// 1. Точное совпадение с записью списка
	const exact = entries.find((entry) => entry.key === key);
	if (exact) return { target: exact.place };

	// 2. Сокращения
	if (ALIASES[key]) return { target: ALIASES[key] };

	// 3. Название города без региона: подходит, если такой город один
	const byCity = entries.filter((entry) => entry.city === key && !entry.isRegion);
	if (byCity.length === 1) return { target: byCity[0].place };
	if (byCity.length > 1) return { ambiguous: byCity.map((entry) => entry.place) };

	// 4. Часть названия региона («Татарстан», «Московская»): если регион один, берём его
	if (key.length >= 4) {
		const regions = entries.filter((entry) => entry.isRegion && entry.key.includes(key));
		if (regions.length === 1) return { target: regions[0].place };
	}
	return null;
};

const apply = process.argv.includes('--apply');
const known = new Set(PLACES);

const profiles = await prisma.profile.findMany({
	where: { region: { not: null } },
	select: { userId: true, region: true },
});

let changed = 0;
const ambiguous = [];
const unknown = [];

for (const profile of profiles) {
	if (known.has(profile.region)) continue;
	const found = findPlace(profile.region);

	if (found?.target) {
		console.log(`${profile.region}  →  ${found.target}`);
		changed += 1;
		if (apply) {
			await prisma.profile.update({
				where: { userId: profile.userId },
				data: { region: found.target },
			});
		}
	} else if (found?.ambiguous) {
		ambiguous.push(`${profile.region}: ${found.ambiguous.join(' | ')}`);
	} else {
		unknown.push(profile.region);
	}
}

console.log(
	`\nПрофилей: ${profiles.length}, к списку приведено: ${changed}${apply ? '' : ' (пробный запуск, ничего не записано)'}`,
);
if (ambiguous.length > 0) {
	console.log(
		'Таких городов несколько (пусть пользователи выберут свой при редактировании профиля):',
	);
	for (const line of ambiguous) console.log(`  ${line}`);
}
if (unknown.length > 0) {
	console.log('Не удалось определить (пусть выберут сами):');
	for (const value of [...new Set(unknown)]) console.log(`  ${value}`);
}

await prisma.$disconnect();
