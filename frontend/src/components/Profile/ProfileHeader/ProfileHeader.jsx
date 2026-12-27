import { Link } from 'react-router-dom';
import { useEffect, useState, useRef } from 'react';
import { getUnreadCount } from '../../../services/conversationsApi';
import { getWallet } from '../../../services/walletApi';
import { useAuth } from '../../../contexts/AuthContext';
import styles from './ProfileHeader.module.css';
import NotificationsMenu from '../../NotificationsMenu/NotificationsMenu';
import logoBlack from '../../../assets/img-header/Logo.png';
import logoWhite from '../../../assets/img-header/Logo-white.png';
import logoMobile from '../../../assets/img-header/logo-mobile.png';
import Avatar from '../../Avatar/Avatar';

export default function ProfileHeader({ className = '', theme = 'light' }) {
	const { user, logout } = useAuth();
	const logo = theme === 'dark' ? logoWhite : logoBlack;
	const logoMobileSrc = logoMobile;

	const [unread, setUnread] = useState(0);
	const [isMenuOpen, setIsMenuOpen] = useState(false);
	const [balance, setBalance] = useState(null);
	const menuRef = useRef(null);
	const burgerRef = useRef(null);

	useEffect(() => {
		if (!user) return;
		let ignore = false;

		async function loadUnread() {
			try {
				const res = await getUnreadCount();
				if (!ignore) setUnread(res.data.count);
			} catch {
				// Значок не должен ломать страницу, если сервер недоступен
			}
		}

		loadUnread();
		return () => {
			ignore = true;
		};
	}, [user]);

	// Закрытие меню по клику вне и по Escape
	useEffect(() => {
		if (!isMenuOpen) return;

		function handleClickOutside(e) {
			const inMenu = menuRef.current?.contains(e.target);
			const onBurger = burgerRef.current?.contains(e.target);
			if (!inMenu && !onBurger) setIsMenuOpen(false);
		}
		function handleEscape(e) {
			if (e.key === 'Escape') setIsMenuOpen(false);
		}

		document.addEventListener('mousedown', handleClickOutside);
		document.addEventListener('keydown', handleEscape);
		return () => {
			document.removeEventListener('mousedown', handleClickOutside);
			document.removeEventListener('keydown', handleEscape);
		};
	}, [isMenuOpen]);

	const closeMenu = () => setIsMenuOpen(false);
	// При открытии меню подгружаем реальный баланс
	const toggleMenu = async () => {
		const next = !isMenuOpen;
		setIsMenuOpen(next);
		if (!next || !user) return;
		try {
			const res = await getWallet();
			setBalance(res.data.balance);
		} catch {
			// Баланс в меню не критичен: покажем без него
		}
	};

	return (
		<header className={`${styles.headerProfile} ${styles[theme]} ${className}`}>
			<div className={styles.headerInner}>
				<Link to="/" className={styles.logo}>
					<img src={logo} alt="itfreelance" className={styles.logoDesktop} />
					<img src={logoMobileSrc} alt="itfreelance" className={styles.logoMobile} />
				</Link>
				<nav className={styles.nav}>
					<Link to="/orders" className={styles.navLink}>
						Заказы
					</Link>
					<Link to="/freelancers" className={styles.navLink}>
						Исполнители
					</Link>
				</nav>

				<div className={styles.actions}>
					<NotificationsMenu />
					<div className={styles.profileHeaderEmail}>
						<Link
							className={styles.profileHeaderEmailLink}
							to="/messages"
							aria-label={unread > 0 ? `Сообщения, непрочитанных: ${unread}` : 'Сообщения'}
						>
							{unread > 0 && <span className={styles.profileHeaderEmailDot} aria-hidden="true" />}
							<svg
								className={styles.profileHeaderEmailIcon}
								width="24"
								height="20"
								viewBox="0 0 24 20"
								fill="#1A1A1A"
								xmlns="http://www.w3.org/2000/svg"
								aria-label="Email"
							>
								<path
									fillRule="evenodd"
									clipRule="evenodd"
									d="M1.172 1.25571C-7.94729e-08 2.51 0 4.53143 0 8.57143V11.4286C0 15.4686 -7.94729e-08 17.49 1.172 18.7443C2.34267 20 4.22933 20 8 20H16C19.7707 20 21.6573 20 22.828 18.7443C24 17.49 24 15.4686 24 11.4286V8.57143C24 4.53143 24 2.51 22.828 1.25571C21.6573 2.55448e-07 19.7707 0 16 0H8C4.22933 0 2.34267 2.55448e-07 1.172 1.25571ZM4.74 4.52571C4.44579 4.31544 4.08566 4.23899 3.73884 4.3132C3.39202 4.38742 3.08693 4.6062 2.89067 4.92143C2.69441 5.23666 2.62306 5.62251 2.69232 5.9941C2.76159 6.36569 2.96579 6.69258 3.26 6.90286L10.5213 12.0886C10.9593 12.4012 11.4738 12.568 12 12.568C12.5262 12.568 13.0407 12.4012 13.4787 12.0886L20.74 6.90286C21.0342 6.69258 21.2384 6.36569 21.3077 5.9941C21.3769 5.62251 21.3056 5.23666 21.1093 4.92143C20.9131 4.6062 20.608 4.38742 20.2612 4.3132C19.9143 4.23899 19.5542 4.31544 19.26 4.52571L12 9.71143L4.74 4.52571Z"
									fill="#1A1A1A"
								/>
							</svg>
						</Link>
					</div>
					{user && (
						<Link to="/profile" className={styles.userInfo} aria-label="Личный кабинет">
							<Avatar
								className={styles.profileHeaderUser}
								src={user.avatarUrl}
								name={user.fullName || user.email}
							/>
						</Link>
					)}

					{/* Бургер — только на мобилке (видимость через CSS) */}
					<button
						type="button"
						className={styles.burger}
						aria-label={isMenuOpen ? 'Закрыть меню' : 'Открыть меню'}
						aria-expanded={isMenuOpen}
						aria-controls="mobile-menu"
						onClick={toggleMenu}
						ref={burgerRef}
					>
						<span className={styles.burgerLine} />
						<span className={styles.burgerLine} />
						<span className={styles.burgerLine} />
					</button>
				</div>
			</div>

			{/* Выпадающее мобильное меню */}
			{isMenuOpen && (
				<div
					id="mobile-menu"
					ref={menuRef}
					className={styles.mobileMenu}
					role="dialog"
					aria-label="Меню"
				>
					{/* Профиль */}
					{user && (
						<div className={styles.mobileProfile}>
							<div className={styles.mobileProfileAvatar}>
								<Avatar src={user.avatarUrl} name={user.fullName || user.email} size={44} />
							</div>
							<div className={styles.mobileProfileInfo}>
								<div className={styles.mobileProfileName}>
									{(user.role === 'CUSTOMER' && user.companyName) ||
										user.fullName ||
										'Пользователь'}
								</div>
								<div className={styles.mobileProfileRole}>
									{user.sphere || (user.role === 'FREELANCER' ? 'Исполнитель' : 'Заказчик')}
								</div>
							</div>
						</div>
					)}

					{/* Баланс */}
					<div className={styles.mobileBalance}>
						<span className={styles.mobileBalanceValue}>
							{balance != null ? `${balance.toLocaleString('ru-RU')} ₽` : '— ₽'}
						</span>
						<span className={styles.mobileBalanceLabel}>Баланс</span>
					</div>

					{/* Основные разделы сайта: в верхней строке на телефоне их нет */}
					<nav className={styles.mobileTopLinks} aria-label="Разделы сайта">
						<Link to="/orders" className={styles.mobileTopLink} onClick={closeMenu}>
							Заказы
						</Link>
						<Link to="/freelancers" className={styles.mobileTopLink} onClick={closeMenu}>
							Исполнители
						</Link>
					</nav>

					<div className={styles.mobileDivider} />

					{/* Основная навигация */}
					<nav className={styles.mobileNav}>
						{user?.role === 'CUSTOMER' && (
							<Link
								to="/profile/deals"
								state={{ createOrder: true }}
								className={styles.mobileItem}
								onClick={closeMenu}
							>
								<span className={styles.mobileIcon}>
									<svg
										width="16"
										height="16"
										viewBox="0 0 16 16"
										fill="none"
										xmlns="http://www.w3.org/2000/svg"
									>
										<path
											d="M8.3 2C8.45913 2 8.61174 2.06321 8.72426 2.17574C8.83679 2.28826 8.9 2.44087 8.9 2.6V7.1H13.4C13.5591 7.1 13.7117 7.16321 13.8243 7.27574C13.9368 7.38826 14 7.54087 14 7.7V8.3C14 8.45913 13.9368 8.61174 13.8243 8.72426C13.7117 8.83679 13.5591 8.9 13.4 8.9H8.9V13.4C8.9 13.5591 8.83679 13.7117 8.72426 13.8243C8.61174 13.9368 8.45913 14 8.3 14H7.7C7.54087 14 7.38826 13.9368 7.27574 13.8243C7.16321 13.7117 7.1 13.5591 7.1 13.4V8.9H2.6C2.44087 8.9 2.28826 8.83679 2.17574 8.72426C2.06321 8.61174 2 8.45913 2 8.3V7.7C2 7.54087 2.06321 7.38826 2.17574 7.27574C2.28826 7.16321 2.44087 7.1 2.6 7.1H7.1V2.6C7.1 2.44087 7.16321 2.28826 7.27574 2.17574C7.38826 2.06321 7.54087 2 7.7 2H8.3Z"
											fill="white"
										/>
									</svg>
								</span>
								Добавить заказ
							</Link>
						)}
						<Link to="/profile/deals" className={styles.mobileItem} onClick={closeMenu}>
							<span className={styles.mobileIcon}>
								<svg
									width="16"
									height="16"
									viewBox="0 0 16 16"
									fill="none"
									xmlns="http://www.w3.org/2000/svg"
								>
									<path
										d="M4.66602 7.33333C4.29783 6.96514 3.70087 6.96514 3.33268 7.33333C2.96449 7.70152 2.96449 8.29848 3.33268 8.66667L5.95891 11.2929C6.34943 11.6834 6.9826 11.6834 7.37312 11.2929L12.666 6C13.0342 5.63181 13.0342 5.03486 12.666 4.66667C12.2978 4.29848 11.7009 4.29848 11.3327 4.66667L7.37312 8.62623C6.9826 9.01675 6.34943 9.01675 5.95891 8.62623L4.66602 7.33333Z"
										fillRule="evenodd"
										clipRule="evenodd"
										fill="white"
									/>
								</svg>
							</span>
							Сделки
						</Link>
						<Link to="/profile/favorites" className={styles.mobileItem} onClick={closeMenu}>
							<span className={styles.mobileIcon}>
								<svg
									width="16"
									height="16"
									viewBox="0 0 16 16"
									fill="none"
									xmlns="http://www.w3.org/2000/svg"
								>
									<path
										d="M8 6.125C8 5.2962 7.68393 4.50134 7.12132 3.91529C6.55871 3.32924 5.79565 3 5 3C4.20435 3 3.44129 3.32924 2.87868 3.91529C2.31607 4.50134 2 5.2962 2 6.125C2 6.93 2.10903 8.11357 3.2 9.25L8 13C8 13 11.709 10.3864 12.8 9.25C13.891 8.11357 14 6.93 14 6.125C14 5.2962 13.6839 4.50134 13.1213 3.91529C12.5587 3.32924 11.7956 3 11 3C10.2044 3 9.44129 3.32924 8.87868 3.91529C8.31607 4.50134 8 5.2962 8 6.125Z"
										fill="white"
									/>
								</svg>
							</span>
							Избранное
						</Link>
						<Link to="/profile" className={styles.mobileItem} onClick={closeMenu}>
							<span className={styles.mobileIcon}>
								<svg
									width="16"
									height="16"
									viewBox="0 0 16 16"
									fill="none"
									xmlns="http://www.w3.org/2000/svg"
								>
									<path
										d="M12.1667 5.52941C12.1667 4.55459 11.7 3.67224 10.9467 3.03412C10.1925 2.39529 9.15083 2 8 2C6.84917 2 5.8075 2.39529 5.05333 3.03412C4.3 3.67224 3.83333 4.55459 3.83333 5.52941C3.83333 6.50424 4.3 7.38659 5.05333 8.02471C5.8075 8.66353 6.84917 9.05882 8 9.05882C9.15083 9.05882 10.1925 8.66353 10.9467 8.02471C11.334 7.69736 11.6412 7.3084 11.8506 6.88018C12.06 6.45195 12.1674 5.99291 12.1667 5.52941ZM3 12.5882C3 13.2941 4.875 14 8 14C10.9317 14 13 13.2941 13 12.5882C13 11.1765 11.0383 9.76471 8 9.76471C4.875 9.76471 3 11.1765 3 12.5882Z"
										fill="white"
									/>
								</svg>
							</span>
							Профиль
						</Link>
					</nav>

					<div className={styles.mobileDivider} />

					<Link to="/messages" className={styles.mobileItem} onClick={closeMenu}>
						<span className={styles.mobileIcon}>
							<svg
								width="16"
								height="16"
								viewBox="0 0 16 16"
								fill="none"
								xmlns="http://www.w3.org/2000/svg"
							>
								<path
									d="M2.586 3.62786C2 4.255 2 5.26571 2 7.28571V8.71429C2 10.7343 2 11.745 2.586 12.3721C3.17133 13 4.11467 13 6 13H10C11.8853 13 12.8287 13 13.414 12.3721C14 11.745 14 10.7343 14 8.71429V7.28571C14 5.26571 14 4.255 13.414 3.62786C12.8287 3 11.8853 3 10 3H6C4.11467 3 3.17133 3 2.586 3.62786ZM4.37 5.26286C4.22289 5.15772 4.04283 5.1195 3.86942 5.1566C3.69601 5.19371 3.54346 5.3031 3.44533 5.46071C3.3472 5.61833 3.31153 5.81125 3.34616 5.99705C3.38079 6.18284 3.48289 6.34629 3.63 6.45143L7.26067 9.04429C7.47963 9.20061 7.73688 9.28402 8 9.28402C8.26312 9.28402 8.52037 9.20061 8.73933 9.04429L12.37 6.45143C12.5171 6.34629 12.6192 6.18284 12.6538 5.99705C12.6885 5.81125 12.6528 5.61833 12.5547 5.46071C12.4565 5.3031 12.304 5.19371 12.1306 5.1566C11.9572 5.1195 11.7771 5.15772 11.63 5.26286L8 7.85571L4.37 5.26286Z"
									fillRule="evenodd"
									clipRule="evenodd"
									fill="white"
								/>
							</svg>
						</span>
						Сообщения
						{unread > 0 && <span className={styles.mobileBadge}>{unread}</span>}
					</Link>

					<div className={styles.mobileDivider} />

					{/* Действия */}
					<div className={styles.mobileActions}>
						<Link to="/profile/edit" className={styles.mobileAction} onClick={closeMenu}>
							Редактировать профиль
						</Link>
						{/* Баланс и операции с ним находятся во вкладке «Сделки» */}
						<Link to="/profile/deals" className={styles.mobileAction} onClick={closeMenu}>
							{user?.role === 'FREELANCER' ? 'Вывести деньги' : 'Пополнить баланс'}
						</Link>
						<Link to="/profile/settings" className={styles.mobileAction} onClick={closeMenu}>
							Настройки
						</Link>
						<button
							type="button"
							className={styles.mobileAction}
							onClick={() => {
								closeMenu();
								logout?.();
							}}
						>
							Выйти
						</button>
					</div>
				</div>
			)}
		</header>
	);
}
