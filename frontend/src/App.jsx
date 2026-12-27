import { Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home/Home.jsx';
import CreateAccount from './pages/CreateAccount/CreateAccount.jsx';
import Login from './pages/Login/Login.jsx';
import Register from './pages/Register/Register.jsx';
import ForgotPassword from './pages/ForgotPassword/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword/ResetPassword.jsx';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute';
import ProfileEdit from './pages/Profile/ProfileEdit.jsx';
import Privacy from './pages/Privacy/Privacy.jsx';
import Orders from './pages/Orders/Orders.jsx';
import Messages from './pages/Messages/Messages.jsx';
import Chat from './pages/Chat/Chat.jsx';
import ProfileCabinet from './pages/Profile/ProfileCabinet.jsx';
import DealsTab from './pages/Profile/tabs/DealsTab.jsx';
import AboutTab from './pages/Profile/tabs/AboutTab.jsx';
import OrderDetails from './pages/OrderDetails/OrderDetails.jsx';
import FavoritesTab from './pages/Profile/tabs/FavoritesTab.jsx';
import SettingsTab from './pages/Profile/tabs/SettingsTab.jsx';
import Freelancers from './pages/Freelancers/Freelancers.jsx';
import Contacts from './pages/Contacts/Contacts';

function App() {
	return (
		<div className="app-container">
			<Routes>
				{/* публичные */}
				<Route path="/" element={<Home />} />
				{/* <Route path="/" element={<Navigate to="/create-account" replace />} /> */}
				<Route path="/create-account" element={<CreateAccount />} />
				<Route path="/login" element={<Login />} />
				<Route path="/register" element={<Register />} />
				<Route path="/forgot-password" element={<ForgotPassword />} />
				<Route path="/reset-password" element={<ResetPassword />} />
				<Route path="/contacts" element={<Contacts />} />
				<Route path="/privacy" element={<Privacy />} />

				{/* защищённые */}
				<Route element={<ProtectedRoute />}>
					<Route path="/users/:id" element={<ProfileCabinet />}>
						<Route index element={<AboutTab />} />
					</Route>
					<Route path="/profile" element={<ProfileCabinet />}>
						<Route index element={<Navigate to="deals" replace />} />
						<Route path="deals" element={<DealsTab />} />
						<Route path="favorites" element={<FavoritesTab />} />
						<Route path="about" element={<AboutTab />} />
						<Route path="settings" element={<SettingsTab />} />
					</Route>
					<Route path="/profile/edit" element={<ProfileEdit />} />
					<Route path="/profile-edit" element={<Navigate to="/profile/edit" replace />} />
					<Route path="/orders" element={<Orders />} />
					<Route path="/orders/:id" element={<OrderDetails />} />
					<Route path="/freelancers" element={<Freelancers />} />
					<Route path="/messages" element={<Messages />} />
					<Route path="/messages/:id" element={<Chat />} />
				</Route>
			</Routes>
		</div>
	);
}

export default App;
