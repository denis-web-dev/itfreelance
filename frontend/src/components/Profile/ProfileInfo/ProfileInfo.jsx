import InputForm from '../../../components/InputForm/InputForm';
import SelectField from '../../../components/SelectField/SelectField';
import styles from './ProfileInfo.module.css';
import { Controller } from 'react-hook-form';
import PhoneInput from '../../../components/PhoneInput/PhoneInput';
import { PLACES } from '../../../constants/places';
import { EXPERIENCE_LEVELS, FREELANCER_SPHERES } from '../../../constants/profileOptions';

export default function ProfileInfo({
	control,
	avatarPreview,
	handleAvatarChange,
	register,
	errors,
	isFreelancer,
	onSubmit,
	handleSubmit,
}) {
	return (
		<div className={styles.profileInfo}>
			<div className={styles.profileContent}>
				<div className={styles.avatarBlock}>
					<h1 className={styles.profileTitle}>Информация</h1>
					<div className={styles.avatarWrapper}>
						{avatarPreview ? (
							<img src={avatarPreview} alt="Аватар" className={styles.avatarImg} />
						) : (
							<div className={styles.avatarPlaceholder}>Фото профиля</div>
						)}
						<div className={styles.avatarOverlay}></div>
					</div>
					<label className={styles.uploadButton}>
						Загрузить
						<input type="file" accept="image/*" onChange={handleAvatarChange} hidden />
					</label>
				</div>

				<form onSubmit={handleSubmit(onSubmit)} className={styles.form}>
					<div className={styles.formColumns}>
						<div className={styles.formColumnLeft}>
							{isFreelancer ? (
								<InputForm
									label="Имя Фамилия *"
									placeholder="Имя Фамилия *"
									field={register('fullName')}
									error={errors.fullName}
									inputSize="profile"
								/>
							) : (
								<InputForm
									label="Название компании *"
									placeholder="Название компании *"
									field={register('companyName')}
									error={errors.companyName}
									inputSize="profile"
									placeholderShift="400px"
								/>
							)}

							<Controller
								name="region"
								control={control}
								render={({ field }) => (
									<SelectField
										label="Город *"
										placeholder="Начните вводить город"
										options={PLACES}
										value={field.value}
										onChange={field.onChange}
										onBlur={field.onBlur}
										error={errors.region}
									/>
								)}
							/>

							{isFreelancer ? (
								<>
									<Controller
										name="experience"
										control={control}
										render={({ field }) => (
											<SelectField
												label="Опыт работы *"
												placeholder="Выберите опыт"
												options={EXPERIENCE_LEVELS}
												value={field.value}
												onChange={field.onChange}
												onBlur={field.onBlur}
												error={errors.experience}
											/>
										)}
									/>
									<InputForm
										label="Ставка руб/час"
										placeholder="Ставка руб/час"
										field={register('rate')}
										error={errors.rate}
										inputSize="profile"
									/>
								</>
							) : (
								<InputForm
									label="Кол-во лет на рынке *"
									placeholder="Кол-во лет на рынке *"
									field={register('marketYears')}
									error={errors.marketYears}
									inputSize="profile"
								/>
							)}

							<div className={styles.fullWidth}>
								{isFreelancer ? (
									<Controller
										name="sphere"
										control={control}
										render={({ field }) => (
											<SelectField
												label="Сфера деятельности *"
												placeholder="Выберите сферу деятельности"
												options={FREELANCER_SPHERES}
												value={field.value}
												onChange={field.onChange}
												onBlur={field.onBlur}
												error={errors.sphere}
											/>
										)}
									/>
								) : (
									<InputForm
										label="Сфера деятельности *"
										placeholder="Сфера деятельности *"
										field={register('sphere')}
										error={errors.sphere}
										inputSize="profile"
									/>
								)}
							</div>
						</div>

						<div className={styles.formColumnRight}>
							<Controller
								name="phone"
								control={control}
								render={({ field }) => (
									<PhoneInput
										value={field.value}
										onChange={field.onChange}
										onBlur={field.onBlur}
										error={errors.phone}
									/>
								)}
							/>
							<InputForm
								className={styles.emailInput}
								label="E-mail *"
								placeholder="E-mail *"
								field={register('email')}
								error={errors.email}
								inputSize="profile"
								readOnly
							/>
							<InputForm
								label="Site"
								placeholder="Site"
								field={register('site')}
								error={errors.site}
								inputSize="profile"
							/>
							<InputForm
								label="Telegram"
								placeholder="Telegram"
								field={register('telegram')}
								error={errors.telegram}
								inputSize="profile"
							/>
							<InputForm
								label="Vk"
								placeholder="Vk"
								field={register('vk')}
								error={errors.vk}
								inputSize="profile"
							/>
						</div>
					</div>
				</form>
			</div>
		</div>
	);
}
