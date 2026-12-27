import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import UserIcon from '../../components/Icons/UserIcon';
import logo from '../../assets/img-header/Logo.png';
import logoFooter from '../../assets/img-home/logo-footer.png';
import mascotSmall from '../../assets/img-contacts/freeksik375.svg';
import mascotMedium from '../../assets/img-contacts/freeksik1440.svg';
import mascotLarge from '../../assets/img-contacts/freeksik1920.svg';
import styles from './Contacts.module.css';

const SUPPORT_EMAIL = 'monochrome@yandex.ru';

export default function Contacts() {
	const { user } = useAuth();

	return (
		<div className={styles.page}>
			<header className={styles.header}>
				<div className={styles.headerInner}>
					<Link to="/">
						<img src={logo} alt="Itfreelance, на главную" />
					</Link>
					<nav className={styles.headerNav}>
						<Link to="/contacts" className={styles.supportLink}>
							Поддержка
						</Link>
						<Link to={user ? '/profile' : '/login'} className={styles.loginBtn}>
							<UserIcon />
							{user ? 'Кабинет' : 'Войти'}
						</Link>
					</nav>
				</div>
			</header>

			<main className={styles.main}>
				<h1 className={styles.title}>Контакты</h1>
				<p className={styles.hint}>По всем вопросам пишите на нашу почту</p>
				<a href={`mailto:${SUPPORT_EMAIL}`} className={styles.email}>
					{SUPPORT_EMAIL}
				</a>
				<picture className={styles.mascot}>
					<source media="(max-width: 600px)" srcSet={mascotSmall} />
					<source media="(max-width: 1600px)" srcSet={mascotMedium} />
					<img src={mascotLarge} alt="" />
				</picture>
			</main>

			<footer className={styles.footer}>
				<div className={styles.footerBrand}>
					<Link to="/contacts" className={styles.contactsPill}>
						Контакты
					</Link>
					<img src={logoFooter} alt="itfreelance" className={styles.logoFooter} />
				</div>
				<div className={styles.footerBottom}>
					<p className={styles.copy}>© Itfreelance • Monochrome Studio • 2026</p>
					<Link to="/privacy" className={styles.privacy}>
						Политика конфиденциальности
					</Link>
				</div>
			</footer>
		</div>
	);
}
