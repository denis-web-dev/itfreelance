import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import clsx from 'clsx';
import InputForm from '../../../components/InputForm/InputForm';
import { useAuth } from '../../../contexts/AuthContext';
import { toFieldErrors } from '../../../services/api';
import {
	changePassword,
	deleteAccount,
	getSettings,
	updateNotifications,
} from '../../../services/settingsApi';
import { saveTokens } from '../../../services/tokens';
import styles from './SettingsTab.module.css';

// Правила пароля совпадают с сервером
const passwordRule = z
	.string()
	.min(8, 'Пароль должен содержать минимум 8 символов')
	.max(72, 'Пароль не должен быть длиннее 72 символов')
	.regex(/[A-Z]/, 'Пароль должен содержать хотя бы одну заглавную букву')
	.regex(/[0-9]/, 'Пароль должен содержать хотя бы одну цифру');

const passwordSchema = z
	.object({
		currentPassword: z.string().min(1, 'Введите текущий пароль'),
		newPassword: passwordRule,
		confirmPassword: z.string(),
	})
	.refine((data) => data.newPassword === data.confirmPassword, {
		message: 'Пароли не совпадают',
		path: ['confirmPassword'],
	})
	.refine((data) => data.currentPassword !== data.newPassword, {
		message: 'Новый пароль должен отличаться от текущего',
		path: ['newPassword'],
	});

const plural = (n, [one, few, many]) => {
	const tail = n % 100;
	const last = n % 10;
	if (tail >= 11 && tail <= 14) return many;
	if (last === 1) return one;
	if (last >= 2 && last <= 4) return few;
	return many;
};

// «1 месяц назад». Читает текущее время, поэтому вызывается только из обработчиков и async-функций
const formatAgo = (iso) => {
	const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
	if (minutes < 1) return 'только что';
	if (minutes < 60) return `${minutes} ${plural(minutes, ['минуту', 'минуты', 'минут'])} назад`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours} ${plural(hours, ['час', 'часа', 'часов'])} назад`;
	const days = Math.floor(hours / 24);
	if (days < 30) return `${days} ${plural(days, ['день', 'дня', 'дней'])} назад`;
	const months = Math.floor(days / 30);
	if (months < 12) return `${months} ${plural(months, ['месяц', 'месяца', 'месяцев'])} назад`;
	const years = Math.max(1, Math.floor(days / 365));
	return `${years} ${plural(years, ['год', 'года', 'лет'])} назад`;
};

function Switch({ checked, onChange, children, disabled }) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked}
			className={clsx(styles.switchRow, checked && styles.switchOn)}
			onClick={onChange}
			disabled={disabled}
		>
			<span className={styles.track}>
				<span className={styles.knob} aria-hidden="true">
					✱
				</span>
			</span>
			<span className={styles.switchLabel}>{children}</span>
		</button>
	);
}

function Section({ title, hint, children }) {
	return (
		<section className={styles.section}>
			<div className={styles.info}>
				<h2 className={styles.title}>{title}</h2>
				{hint && <p className={styles.hint}>{hint}</p>}
			</div>
			<div className={styles.controls}>{children}</div>
		</section>
	);
}

export default function SettingsTab() {
	const navigate = useNavigate();
	const { logout } = useAuth();
	const { isFreelancer, refreshHeader } = useOutletContext();

	const [notifications, setNotifications] = useState(null);
	const [passwordNote, setPasswordNote] = useState('');
	const [loadError, setLoadError] = useState('');
	const [notifyError, setNotifyError] = useState('');
	const [passwordStatus, setPasswordStatus] = useState(null);

	const [understood, setUnderstood] = useState(false);
	const [deletePassword, setDeletePassword] = useState('');
	const [deleting, setDeleting] = useState(false);
	const [deleteError, setDeleteError] = useState('');

	const {
		register,
		handleSubmit,
		setError,
		reset,
		formState: { errors, isSubmitting },
	} = useForm({ resolver: zodResolver(passwordSchema) });

	useEffect(() => {
		let ignore = false;

		async function load() {
			try {
				const res = await getSettings();
				if (ignore) return;
				setNotifications(res.data.notifications);
				setPasswordNote(
					res.data.passwordChangedAt
						? `Был обновлён ${formatAgo(res.data.passwordChangedAt)}`
						: 'Пароль ещё не менялся',
				);
			} catch (e) {
				if (ignore) return;
				if (e.status === 401) {
					logout();
					return;
				}
				setLoadError(e.message || 'Не удалось загрузить настройки');
			}
		}

		load();
		return () => {
			ignore = true;
		};
	}, [logout]);

	const toggleNotification = async (key) => {
		if (!notifications) return;
		const next = !notifications[key];
		setNotifications((prev) => ({ ...prev, [key]: next }));
		setNotifyError('');
		try {
			await updateNotifications({ [key]: next });
			refreshHeader?.(); // шапка заново подгружает колокольчик и значок сообщений
		} catch (e) {
			setNotifications((prev) => ({ ...prev, [key]: !next }));
			if (e.status === 401) {
				logout();
				return;
			}
			setNotifyError(e.message || 'Не удалось сохранить настройку');
		}
	};

	const onSubmitPassword = async (data) => {
		setPasswordStatus(null);
		try {
			const res = await changePassword({
				currentPassword: data.currentPassword,
				newPassword: data.newPassword,
			});
			saveTokens(res.data);
			reset();
			setPasswordNote('Был обновлён только что');
			setPasswordStatus({
				type: 'success',
				text: 'Пароль изменён. На других устройствах потребуется войти заново',
			});
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			const fieldErrors = Object.entries(toFieldErrors(e)).filter(([field]) =>
				['currentPassword', 'newPassword'].includes(field),
			);
			fieldErrors.forEach(([field, message]) => setError(field, { message }));
			if (fieldErrors.length === 0) {
				setPasswordStatus({ type: 'error', text: e.message || 'Не удалось изменить пароль' });
			}
		}
	};

	const handleDelete = async () => {
		if (deleting) return;
		if (!deletePassword) {
			setDeleteError('Введите пароль');
			return;
		}
		if (!window.confirm('Удалить аккаунт без возможности восстановления?')) return;

		setDeleting(true);
		setDeleteError('');
		try {
			await deleteAccount(deletePassword);
			logout();
			navigate('/', { replace: true });
		} catch (e) {
			if (e.status === 401) {
				logout();
				return;
			}
			setDeleteError(e.message || 'Не удалось удалить аккаунт');
			setDeleting(false);
		}
	};

	return (
		<div className={styles.page}>
			{loadError && (
				<p className={styles.error} role="alert">
					{loadError}
				</p>
			)}

			<Section title="Уведомления" hint="Получайте только важное">
				<Switch
					checked={Boolean(notifications?.messages)}
					onChange={() => toggleNotification('messages')}
					disabled={!notifications}
				>
					Новые сообщения
				</Switch>
				{isFreelancer && (
					<Switch
						checked={Boolean(notifications?.orders)}
						onChange={() => toggleNotification('orders')}
						disabled={!notifications}
					>
						Новые объявления на заказы
					</Switch>
				)}
				<Switch
					checked={Boolean(notifications?.deals)}
					onChange={() => toggleNotification('deals')}
					disabled={!notifications}
				>
					{isFreelancer ? 'Статус сделок' : 'Отклики и статус сделок'}
				</Switch>
				<p className={styles.warning}>
					Выключенные уведомления не показываются в колокольчике, но не пропадают: включите снова, и
					они вернутся.
				</p>
				{notifyError && (
					<p className={styles.error} role="alert">
						{notifyError}
					</p>
				)}
			</Section>

			<Section title="Смена пароля" hint={passwordNote}>
				<form className={styles.form} onSubmit={handleSubmit(onSubmitPassword)} noValidate>
					<InputForm
						type="password"
						placeholder="Текущий пароль"
						label="Текущий пароль"
						name="currentPassword"
						error={errors.currentPassword?.message}
						showPasswordToggle={true}
						{...register('currentPassword')}
					/>
					<InputForm
						type="password"
						placeholder="Введите новый пароль"
						label="Новый пароль"
						name="newPassword"
						error={errors.newPassword?.message}
						showPasswordToggle={true}
						{...register('newPassword')}
					/>
					<InputForm
						type="password"
						placeholder="Повторите новый пароль"
						label="Повторите новый пароль"
						name="confirmPassword"
						error={errors.confirmPassword?.message}
						showPasswordToggle={true}
						{...register('confirmPassword')}
					/>

					{passwordStatus && (
						<p
							className={passwordStatus.type === 'success' ? styles.success : styles.error}
							role={passwordStatus.type === 'success' ? 'status' : 'alert'}
						>
							{passwordStatus.text}
						</p>
					)}

					<button type="submit" className={styles.primary} disabled={isSubmitting}>
						{isSubmitting ? 'Сохраняем...' : 'Изменить'}
					</button>
				</form>
			</Section>

			<Section
				title="Удаление аккаунта"
				hint="Вы можете безвозвратно удалить аккаунт и всю информацию. Восстановление будет невозможно."
			>
				<Switch checked={understood} onChange={() => setUnderstood((value) => !value)}>
					Я понимаю и хочу продолжить
				</Switch>

				{understood && (
					<div className={styles.form}>
						<p className={styles.warning}>
							Контакты и профиль будут удалены, в завершённых сделках и отзывах вы станете
							«Удалённым пользователем». Аккаунт нельзя удалить, пока есть незавершённые сделки.
						</p>
						<input
							type="password"
							className={styles.input}
							value={deletePassword}
							onChange={(e) => setDeletePassword(e.target.value)}
							placeholder="Введите пароль для подтверждения"
							aria-label="Пароль для подтверждения удаления"
							autoComplete="current-password"
						/>
						{deleteError && (
							<p className={styles.error} role="alert">
								{deleteError}
							</p>
						)}
						<button
							type="button"
							className={styles.danger}
							onClick={handleDelete}
							disabled={deleting}
						>
							{deleting ? 'Удаляем...' : 'Удалить аккаунт'}
						</button>
					</div>
				)}
			</Section>
		</div>
	);
}
