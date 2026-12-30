import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles/global.css';
import { AuthProvider } from './contexts/AuthContext';
import DemoBanner from './components/DemoBanner/DemoBanner';
import CookieNotice from './components/CookieNotice/CookieNotice';

ReactDOM.createRoot(document.getElementById('root')).render(
	<React.StrictMode>
		<BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
			<AuthProvider>
				<App />
				<DemoBanner />
				<CookieNotice />
			</AuthProvider>
		</BrowserRouter>
	</React.StrictMode>,
);
