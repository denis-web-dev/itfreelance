import { REGIONS } from './regions.js';
import { CITIES } from './cities.js';

// Что можно выбрать в поле «Город»: города (в виде «Город, Регион») и сами регионы,
// для тех, кого нет в списке городов (например, жителей сёл). Москва, Санкт-Петербург
// и Севастополь есть и среди городов, и среди регионов, поэтому повтор убираем
export const PLACES = [...CITIES, ...REGIONS.filter((name) => !CITIES.includes(name))];
