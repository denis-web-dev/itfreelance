import clsx from 'clsx';
import { formatFileSize } from '../../utils/files';
import styles from './FileChips.module.css';

function FileIcon() {
	return (
		<svg className={styles.icon} width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
			<path
				fill="currentColor"
				d="M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6H6zm7 1.5L18.5 9H13V3.5z"
			/>
		</svg>
	);
}

/**
 * items: [{ id?, name, size?, url?, isImage? }]
 * onRemove(index): если передан, у каждого файла есть крестик (файлы ещё не отправлены)
 */
export default function FileChips({ items, onRemove, className }) {
	if (items.length === 0) return null;

	return (
		<ul className={clsx(styles.list, className)}>
			{items.map((item, index) => (
				<li key={item.id ?? `${item.name}-${index}`} className={styles.item}>
					{item.url && item.isImage ? (
						<a
							className={styles.thumb}
							href={item.url}
							target="_blank"
							rel="noopener noreferrer"
							title={item.name}
						>
							<img src={item.url} alt={item.name} loading="lazy" />
						</a>
					) : (
						<span className={styles.chip}>
							<FileIcon />
							{item.url ? (
								<a className={styles.name} href={item.url} download={item.name}>
									{item.name}
								</a>
							) : (
								<span className={styles.name}>{item.name}</span>
							)}
							{item.size != null && (
								<span className={styles.size}>{formatFileSize(item.size)}</span>
							)}
							{onRemove && (
								<button
									type="button"
									className={styles.remove}
									onClick={() => onRemove(index)}
									aria-label={`Убрать файл ${item.name}`}
								>
									×
								</button>
							)}
						</span>
					)}
				</li>
			))}
		</ul>
	);
}
