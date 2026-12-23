import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import AuthModal from './components/AuthModal';
import DashboardView from './components/DashboardView';
import MatchmakerView from './components/MatchmakerView';
import ProjectsView from './components/ProjectsView';
import EndorsementsView from './components/EndorsementsView';
import RecruiterView from './components/RecruiterView';
import MessagingView from './components/MessagingView';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [user, setUser] = useState(null);

  useEffect(() => {
    const storedUser = localStorage.getItem('collab_user');
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('collab_token');
    localStorage.removeItem('collab_user');
    setUser(null);
    setActiveTab('auth');
  };

  return (
    <div className="min-h-screen bg-[#07070a] text-gray-100 flex flex-col font-sans">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {activeTab === 'auth' && (
          <AuthModal
            onLoginSuccess={(loggedUser) => {
              setUser(loggedUser);
              setActiveTab('dashboard');
            }}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardView user={user} onNavigate={setActiveTab} />
        )}

        {activeTab === 'matchmaker' && (
          <MatchmakerView />
        )}

        {activeTab === 'projects' && (
          <ProjectsView user={user} />
        )}

        {activeTab === 'endorsements' && (
          <EndorsementsView user={user} />
        )}

        {activeTab === 'recruiter' && (
          <RecruiterView />
        )}

        {activeTab === 'messaging' && (
          <MessagingView user={user} />
        )}
      </main>
    </div>
  );
}
