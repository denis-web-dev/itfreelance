import { Link } from 'react-router-dom';
import clsx from 'clsx';
import logoFooter from '../../assets/img-home/logo-footer.png';
import styles from './Footer.module.css';

// Внешние отступы у каждой страницы свои, поэтому приходят через className
export default function Footer({ className }) {
	return (
		<footer className={clsx(styles.footer, className)}>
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
	);
}
