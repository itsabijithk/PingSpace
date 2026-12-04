import { Component, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import AuthPage from './pages/AuthPage.jsx';
import ChatPage from './pages/ChatPage.jsx';

const themes = new Set(['neon-dark', 'midnight-blue', 'minimal-light', 'glassmorphism']);
function AppBody() {
  const { user, loading } = useAuth();
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('theme');
    return themes.has(saved) ? saved : 'neon-dark';
  });
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('theme', theme); }, [theme]);
  if (loading) return <div className="loading-screen"><span className="brand-mark">p</span></div>;
  return user ? <ChatPage theme={theme} setTheme={setTheme}/> : <AuthPage/>;
}

class AppErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('PingSpace UI error:', error?.message || 'Unknown rendering error'); }
  render() {
    if (this.state.error) return <main className="fatal-error"><h1>PingSpace hit a problem</h1><p>The current view could not be displayed. Reload the view to continue.</p><button onClick={() => this.setState({ error: null })}>Try again</button></main>;
    return this.props.children;
  }
}

export default function App() { return <AuthProvider><AppErrorBoundary><AppBody/></AppErrorBoundary></AuthProvider>; }
