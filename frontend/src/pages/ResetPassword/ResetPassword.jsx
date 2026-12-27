import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Button from '../../components/Button/Button';
import InputForm from '../../components/InputForm/InputForm';
import CloseButton from '../../components/ui/CloseButton/CloseButton';
import { resetPassword } from '../../services/auth';
import { toFieldErrors } from '../../services/api';
import clsx from 'clsx';
import styles from './ResetPassword.module.css';

// Правила совпадают с сервером (auth.schema.js)
const schema = z
	.object({
		password: z
			.string()
			.min(8, 'Пароль должен содержать минимум 8 символов')
			.max(72, 'Пароль не должен быть длиннее 72 символов')
			.regex(/[A-Z]/, 'Пароль должен содержать хотя бы одну заглавную букву')
			.regex(/[0-9]/, 'Пароль должен содержать хотя бы одну цифру'),
		confirmPassword: z.string(),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: 'Пароли не совпадают',
		path: ['confirmPassword'],
	});

function ResetPassword() {
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	const token = searchParams.get('token');

	const [done, setDone] = useState(false);
	const [serverError, setServerError] = useState('');

	const {
		register,
		handleSubmit,
		setError,
		formState: { errors, isSubmitting },
	} = useForm({
		resolver: zodResolver(schema),
	});

	const onSubmit = async (data) => {
		setServerError('');
		try {
			await resetPassword({ token, password: data.password });
			setDone(true);
		} catch (error) {
			const fieldErrors = Object.entries(toFieldErrors(error));
			fieldErrors.forEach(([field, message]) => {
				if (field === 'password') setError('password', { message });
			});
			if (fieldErrors.length === 0) {
				setServerError(error.message || 'Не удалось изменить пароль. Попробуйте позже.');
			}
		}
	};

	let content;
	if (!token) {
		content = (
			<div className={styles['form__container-new-pass']}>
				<p className={styles.noticeError} role="alert">
					Ссылка недействительна. Запросите восстановление пароля ещё раз.
				</p>
				<Link to="/forgot-password" className={styles['account__link-enter']}>
					Запросить новую ссылку
				</Link>
			</div>
		);
	} else if (done) {
		content = (
			<div className={styles['form__container-new-pass']}>
				<p className={styles.notice} role="status">
					Пароль изменён. Теперь можно войти с новым паролем.
				</p>
				<Button type="button" variant="primary" onClick={() => navigate('/login')}>
					Войти
				</Button>
			</div>
		);
	} else {
		content = (
			<form onSubmit={handleSubmit(onSubmit)} className={styles['form__container-new-pass']}>
				<InputForm
					type="password"
					placeholder="Новый пароль"
					label="Новый пароль"
					name="password"
					error={errors.password?.message}
					showPasswordToggle={true}
					{...register('password')}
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

				{serverError && (
					<p className={styles.noticeError} role="alert">
						{serverError}{' '}
						<Link to="/forgot-password" className={styles['account__link-enter']}>
							Запросить новую ссылку
						</Link>
					</p>
				)}

				<Button
					className={styles['account__link-btn']}
					type="submit"
					variant="primary"
					disabled={isSubmitting}
				>
					{isSubmitting ? 'Сохраняем...' : 'Сохранить пароль'}
				</Button>
			</form>
		);
	}

	return (
		<div className={styles['wrapper-new-pass']}>
			<div className="container">
				<div className={styles['block-bg']}>
					<h1 className={clsx(styles['main-title-new-pass'], styles['main-title'])}>
						Новый пароль
					</h1>
					<CloseButton
						size="large"
						variant="dark"
						className={styles['block-bg-close-svg']}
						ariaLabel="Закрыть"
						onClick={() => navigate('/login')}
					/>

					{/* <svg
						className={styles['block-bg-svg']}
						width="1410"
						height="738"
						viewBox="0 0 1410 738"
						fill="none"
						xmlns="http://www.w3.org/2000/svg"
					>
						<path
							d="M1358.9 40.8078C1349.57 50.1431 1349.57 65.2787 1358.9 74.6141L1401.21 116.924C1406.84 122.55 1410 130.181 1410 138.137V708C1410 724.569 1396.57 738 1380 738H30C13.4315 738 0 724.569 0 708V30C0 13.4315 13.4315 0 30 0H1342C1363.3 0 1373.96 25.7487 1358.9 40.8078Z"
							fill="white"
						/>
					</svg> */}

					{content}

					<div className={styles['account__link-new-pass']}>
						<Link to="/login" className={styles['account__link-enter']}>
							← Вернуться ко входу
						</Link>
					</div>
				</div>
			</div>
		</div>
	);
}

export default ResetPassword;
