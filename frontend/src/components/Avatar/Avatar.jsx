import { useState } from 'react';
import clsx from 'clsx';
import styles from './Avatar.module.css';

// Цвета кругов с инициалами: у одного человека цвет всегда один и тот же
const COLORS = ['#ffcb30', '#eba2d8', '#37f737', '#9ad0ff', '#ffa77a', '#c5b3ff'];

const hashOf = (text) => {
	let hash = 0;
	for (const char of text) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
	return hash;
};

// Первая буква или цифра имени: «Денис Котельников» это «Д», «Bean & Bun» это «B»
const initialOf = (name) => {
	const match = (name ?? '').trim().match(/[\p{L}\p{N}]/u);
	return match ? match[0].toUpperCase() : '';
};

/**
 * Аватарка. src: адрес картинки (если нет или не загрузилась, показываем инициал по name).
 * Размер: CSS-классом снаружи (width/height) или пропсом size в пикселях
 */
export default function Avatar({ src, name, size, className }) {
	const [failedSrc, setFailedSrc] = useState(null);
	const style = size ? { '--avatar-size': `${size}px` } : undefined;

	if (src && failedSrc !== src) {
		return (
			<img
				className={clsx(styles.avatar, styles.image, className)}
				style={style}
				src={src}
				alt=""
				onError={() => setFailedSrc(src)}
			/>
		);
	}

	const initial = initialOf(name);
	const background = initial ? COLORS[hashOf(name.trim()) % COLORS.length] : '#dedede';

	return (
		<span
			className={clsx(styles.avatar, styles.initials, className)}
			style={{ ...style, background }}
			role="img"
			aria-label={name || 'Аватар'}
		>
			<span className={styles.letter} aria-hidden="true">
				{initial}
			</span>
		</span>
	);
}
