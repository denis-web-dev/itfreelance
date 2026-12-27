import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useAuth } from '../../contexts/AuthContext';
import { getMyProfile, updateMyProfile } from '../../services/profileApi';
import { toFieldErrors } from '../../services/api';
import { uploadAvatar } from '../../services/avatarApi';
import { apiToForm, formToApi } from '../../utils/profileMapper';
import styles from './ProfileEdit.module.css';
import SaveButton from '../../components/ui/SaveButton/SaveButton';
import CardBg from '../../components/CardBg/CardBg';
import ProfileHeader from '../../components/Profile/ProfileHeader/ProfileHeader';
import ProfileInfo from '../../components/Profile/ProfileInfo/ProfileInfo';
import bgImage from '../../assets/img-header/bg.png';
import defaultAvatar from '../../assets/img-header/avatarBG.png';
import ProfileAbout from '../../components/Profile/ProfileAbout/ProfileAbout';
import ProfilePortfolio from '../../components/Profile/ProfilePortfolio/ProfilePortfolio';
import { REGIONS } from '../../constants/regions';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../../constants/profileOptions';

const tagList = z
	.array(z.string().trim().min(1).max(50, 'Не более 50 символов'))
	.max(20, 'Не более 20 пунктов');

const phoneRegex = /^\+\d \(\d{3}\) \d{3}-\d{2}-\d{2}$/;

const baseSchema = z.object({
	email: z.string(),
	region: z.enum(REGIONS, { error: 'Выберите регион из списка' }),
	phone: z
		.string()
		.trim()
		.refine((v) => v === '' || phoneRegex.test(v), 'Введите номер полностью'),
	about: z.string().max(500, 'Максимум 500 символов').optional(),
	site: z
		.string()
		.max(200)
		.refine(
			(value) => value === '' || /^https?:\/\/\S+$/i.test(value),
			'Введите ссылку, начиная с http:// или https://',
		)
		.optional(),
	telegram: z.string().max(64).optional(),
	vk: z.string().max(100).optional(),
});

const freelancerSchema = baseSchema.extend({
	fullName: z.string().trim().min(2, 'Введите имя и фамилию'),
	sphere: z.enum(FREELANCER_SPHERES, { error: 'Выберите сферу деятельности из списка' }),
	experience: z.enum(EXPERIENCE_LEVELS, { error: 'Выберите опыт работы из списка' }),
	rate: z.string().trim().regex(/^\d+$/, 'Укажите ставку числом (руб/час)'),
	skills: tagList.default([]),
	tools: tagList.default([]),
});

const customerSchema = baseSchema.extend({
	fullName: z.string().optional(),
	sphere: z.string().trim().min(1, 'Укажите сферу деятельности').max(100),
	companyName: z.string().min(2, 'Введите название компании'),
	marketYears: z.string().trim().regex(/^\d+$/, 'Укажите количество лет числом'),
});

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_SIZE = 5 * 1024 * 1024;

const getSchema = (isFreelancer) => (isFreelancer ? freelancerSchema : customerSchema);

export default function ProfileEdit() {
	const navigate = useNavigate();
	const { user, updateUser, logout } = useAuth();
	const isFreelancer = user?.role === 'FREELANCER';

	const [avatarPreview, setAvatarPreview] = useState(user?.avatarUrl || defaultAvatar);
	const [avatarFile, setAvatarFile] = useState(null);
	const [avatarError, setAvatarError] = useState('');
	const [isLoading, setIsLoading] = useState(true);
	const [isSaving, setIsSaving] = useState(false);
	const [status, setStatus] = useState(null);

	// Ошибка загрузки фото сама исчезает через 5 секунд
	useEffect(() => {
		if (!avatarError) return;
		const timer = setTimeout(() => setAvatarError(''), 5000);
		return () => clearTimeout(timer);
	}, [avatarError]);

	const {
		register,
		handleSubmit,
		setError,
		reset,
		formState: { errors },
		watch,
		control,
	} = useForm({
		resolver: zodResolver(getSchema(isFreelancer)),
		defaultValues: apiToForm({
			...user,
			rate: user?.rate != null ? String(user.rate) : '',
			marketYears: user?.marketYears != null ? String(user.marketYears) : '',
			skills: Array.isArray(user?.skills) ? user.skills : [],
			tools: Array.isArray(user?.tools) ? user.tools : [],
		}),
	});

	useEffect(() => {
		let ignore = false;

		const load = async () => {
			try {
				const result = await getMyProfile();
				if (!ignore) reset(apiToForm(result.data));
				if (!ignore) setAvatarPreview(result.data.profile?.avatarUrl || defaultAvatar);
			} catch (error) {
				if (error.status === 401) {
					logout();
					return;
				}
				if (!ignore) setStatus({ type: 'error', text: error.message });
			} finally {
				if (!ignore) setIsLoading(false);
			}
		};

		load();
		return () => {
			ignore = true;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const onSubmit = async (data) => {
		setIsSaving(true);
		setStatus(null);

		try {
			const result = await updateMyProfile(formToApi(data, isFreelancer));
			reset(apiToForm(result.data));
			let avatarUrl = result.data.profile?.avatarUrl ?? null;

			// Новое фото уходит вместе с сохранением профиля
			if (avatarFile) {
				try {
					const uploaded = await uploadAvatar(avatarFile);
					avatarUrl = uploaded.data.avatarUrl;
					setAvatarFile(null);
				} catch (uploadError) {
					if (uploadError.status === 401) {
						logout();
						return;
					}
					setAvatarError(uploadError.message || 'Профиль сохранён, но фото загрузить не удалось');
					updateUser({
						fullName: result.data.profile.fullName,
						avatarUrl,
						sphere: result.data.profile.sphere ?? null,
						companyName: result.data.profile.companyName ?? null,
					});
					return;
				}
			}

			// Имя и аватарка обновляются и в шапке сайта
			updateUser({
				fullName: result.data.profile.fullName,
				avatarUrl,
				sphere: result.data.profile.sphere ?? null,
			});
			// После сохранения — в кабинет
			navigate('/profile/about');
		} catch (error) {
			if (error.status === 401) {
				logout();
				return;
			}
			const fieldErrors = Object.entries(toFieldErrors(error));
			fieldErrors.forEach(([field, message]) => {
				setError(field.split('.')[0], { message });
			});
			setStatus({
				type: 'error',
				text: fieldErrors.length ? 'Проверьте выделенные поля' : error.message,
			});
		} finally {
			setIsSaving(false);
		}
	};

	const handleAvatarChange = (e) => {
		const file = e.target.files?.[0];
		e.target.value = ''; // чтобы тот же файл можно было выбрать ещё раз
		if (!file) return;

		if (!AVATAR_TYPES.includes(file.type)) {
			setAvatarError('Фото должно быть в формате JPG, PNG или WebP');
			return;
		}
		if (file.size > AVATAR_MAX_SIZE) {
			setAvatarError('Фото больше 5 МБ');
			return;
		}

		setAvatarError('');
		setAvatarFile(file);
		const reader = new FileReader();
		reader.onloadend = () => setAvatarPreview(reader.result);
		reader.readAsDataURL(file);
	};

	if (isLoading) return <p className="container">Загрузка...</p>;

	return (
		<div className={styles.wrapper}>
			{avatarError && (
				<div className={styles.toast} role="alert">
					<span>{avatarError}</span>
					<button
						type="button"
						className={styles.toastClose}
						onClick={() => setAvatarError('')}
						aria-label="Закрыть"
					>
						×
					</button>
				</div>
			)}
			<div className="container">
				<CardBg imageSrc={bgImage} className="fullWidthBlock">
					<ProfileHeader />
					<ProfileInfo
						control={control}
						avatarPreview={avatarPreview}
						handleAvatarChange={handleAvatarChange}
						register={register}
						errors={errors}
						isFreelancer={isFreelancer}
						onSubmit={onSubmit}
						handleSubmit={handleSubmit}
					/>
				</CardBg>
				<main className={styles.profileMain}>
					<ProfileAbout
						register={register}
						watch={watch}
						errors={errors}
						control={control}
						isFreelancer={isFreelancer}
					/>

					{isFreelancer && <ProfilePortfolio />}
					{status && (
						<p
							className={status.type === 'error' ? styles.noticeError : styles.noticeSuccess}
							role={status.type === 'error' ? 'alert' : 'status'}
						>
							{status.text}
						</p>
					)}
					<div className={styles.saveWrapper}>
						<SaveButton type="submit" onClick={handleSubmit(onSubmit)} isLoading={isSaving}>
							Сохранить
						</SaveButton>
					</div>
				</main>
			</div>
		</div>
	);
}
