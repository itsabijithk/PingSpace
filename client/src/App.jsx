import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import AuthPage from './pages/AuthPage.jsx';
import ChatPage from './pages/ChatPage.jsx';
function AppBody() { const { user, loading } = useAuth(); const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark'); document.documentElement.classList.toggle('light', theme === 'light'); if (loading) return <div className="loading-screen"><span className="brand-mark">p</span></div>; return user ? <ChatPage theme={theme} setTheme={setTheme}/> : <AuthPage/>; }
export default function App() { return <AuthProvider><AppBody/></AuthProvider>; }
