import RatingStars from '../../RatingStars/RatingStars';
import Avatar from '../../Avatar/Avatar';
import { formatNumber, formatYears } from '../../../utils/format';
import { telegramUrl, toSafeUrl } from '../../../utils/links';
import IconTelegram from '../../../assets/icons/icon-tg.svg?react';
import IconVk from '../../../assets/icons/icon-vk.svg?react';
import { formatPhone } from '../../../utils/format';
import { formatPlace } from '../../../constants/places';
import styles from './ProfileSummary.module.css';

function Field({ label, children, divider = false }) {
	return (
		<div className={divider ? styles.withDivider : undefined}>
			<dt className={styles.label}>{label}</dt>
			<dd className={styles.value}>
				{children || <span className={styles.empty}>Не указано</span>}
			</dd>
		</div>
	);
}

function SocialLink({ href, label, children }) {
	if (!href) return null;
	return (
		<a
			className={styles.social}
			href={href}
			target="_blank"
			rel="noopener noreferrer nofollow"
			aria-label={label}
		>
			{children}
		</a>
	);
}

export default function ProfileSummary({
	user,
	profile,
	isFreelancer,
	contactsHidden = false,
	children,
}) {
	const title = (!isFreelancer && profile?.companyName) || profile?.fullName || 'Без имени';
	const rating = profile?.ratingAvg ?? null;

	let experience = '';
	if (isFreelancer) experience = profile?.experience ?? '';
	else if (profile?.marketYears != null) experience = formatYears(profile.marketYears);

	const siteHref = toSafeUrl(profile?.site);
	const telegram = telegramUrl(profile?.telegram);
	const vk = toSafeUrl(profile?.vk);
	// Контакты чужого профиля скрыты, пока заказчик не выбрал исполнителя
	const hiddenNote = <span className={styles.empty}>Откроется после выбора исполнителя</span>;

	return (
		<section className={styles.summary}>
			<div className={styles.head}>
				<h1 className={styles.title}>{title}</h1>
			</div>
			<div className={styles.rating}>
				{rating == null ? (
					<span className={styles.noRating}>Пока нет оценок</span>
				) : (
					<>
						<RatingStars value={rating} size={30} className={styles.stars} />
						<span className={styles.ratingValue}>
							{rating.toFixed(1)}
							<span className={styles.ratingMax}>/5</span>
						</span>
					</>
				)}
			</div>
			<div className={styles.body}>
				<Avatar className={styles.avatar} src={profile?.avatarUrl} name={title} />

				<dl className={styles.fields}>
					<Field label="Сфера деятельности" divider>
						{profile?.sphere}
					</Field>
					<Field label="Город">{formatPlace(profile?.region)}</Field>
					<Field label="Опыт работы" divider>
						{experience}
					</Field>
					{isFreelancer ? (
						<Field label="Ставка руб/час">
							{profile?.rate != null ? formatNumber(profile.rate) : ''}
						</Field>
					) : (
						<div />
					)}
					<Field label="Email">{contactsHidden ? hiddenNote : user.email}</Field>
					<Field label="Сайт">
						{siteHref ? (
							<a href={siteHref} target="_blank" rel="noopener noreferrer nofollow">
								{profile.site}
							</a>
						) : (
							profile?.site
						)}
					</Field>
					<Field label="Телефон" divider>
						{contactsHidden ? hiddenNote : profile?.phone ? formatPhone(profile.phone) : ''}
					</Field>
					<div>
						<dt className={styles.label}>Соц. сети</dt>
						<dd className={`${styles.value} ${styles.socials}`}>
							{contactsHidden ? (
								hiddenNote
							) : (
								<>
									<SocialLink href={telegram} label="Телеграм">
										<IconTelegram />
									</SocialLink>
									<SocialLink href={vk} label="Вконтакте">
										<IconVk />
									</SocialLink>
									{!telegram && !vk && <span className={styles.empty}>Не указано</span>}
								</>
							)}
						</dd>
					</div>
				</dl>
			</div>
			{children && <div className={styles.extra}>{children}</div>}
		</section>
	);
}
