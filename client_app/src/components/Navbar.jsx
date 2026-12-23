import React from 'react';
import { 
  Zap, 
  Sparkles, 
  Briefcase, 
  FolderKanban, 
  Award, 
  MessageSquare, 
  LogOut, 
  UserCheck, 
  ShieldCheck,
  LayoutDashboard
} from 'lucide-react';

export default function Navbar({ activeTab, setActiveTab, user, onLogout }) {
  return (
    <header className="sticky top-0 z-50 glass-panel border-b border-amber-500/20 px-6 py-4 flex items-center justify-between">
      {/* Brand */}
      <div 
        onClick={() => setActiveTab('dashboard')} 
        className="flex items-center gap-3 cursor-pointer group"
      >
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-300 flex items-center justify-center text-black font-black text-xl shadow-lg shadow-amber-500/30 group-hover:scale-105 transition-transform">
          <Zap className="w-6 h-6 fill-black" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold tracking-wider bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500 bg-clip-text text-transparent">
            COLLABHUB
          </h1>
          <p className="text-[10px] text-amber-400/80 tracking-widest font-mono uppercase">
            AI-AUGMENTED PLATFORM
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="hidden md:flex items-center gap-1 bg-black/40 p-1.5 rounded-2xl border border-white/5">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
            activeTab === 'dashboard' 
              ? 'bg-amber-400 text-black shadow-md shadow-amber-400/20 font-bold' 
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          Dashboard
        </button>

        <button
          onClick={() => setActiveTab('matchmaker')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
            activeTab === 'matchmaker' 
              ? 'bg-amber-400 text-black shadow-md shadow-amber-400/20 font-bold' 
              : 'text-gray-400 hover:text-amber-300 hover:bg-amber-500/10'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-500" />
          AI Matchmaker
        </button>

        <button
          onClick={() => setActiveTab('projects')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
            activeTab === 'projects' 
              ? 'bg-amber-400 text-black shadow-md shadow-amber-400/20 font-bold' 
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <FolderKanban className="w-4 h-4" />
          Projects
        </button>

        <button
          onClick={() => setActiveTab('endorsements')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
            activeTab === 'endorsements' 
              ? 'bg-amber-400 text-black shadow-md shadow-amber-400/20 font-bold' 
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Award className="w-4 h-4" />
          Proof of Work
        </button>

        <button
          onClick={() => setActiveTab('recruiter')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
            activeTab === 'recruiter' 
              ? 'bg-amber-400 text-black shadow-md shadow-amber-400/20 font-bold' 
              : 'text-gray-400 hover:text-cyan-300 hover:bg-cyan-500/10'
          }`}
        >
          <Briefcase className="w-4 h-4 text-cyan-400" />
          Scout Mode
        </button>

        <button
          onClick={() => setActiveTab('messaging')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
            activeTab === 'messaging' 
              ? 'bg-amber-400 text-black shadow-md shadow-amber-400/20 font-bold' 
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          Workspace
        </button>
      </nav>

      {/* User Actions */}
      <div className="flex items-center gap-4">
        {user ? (
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-end">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-white">{user.full_name}</span>
                {user.email.endsWith('.edu') && (
                  <span className="bg-emerald-500/20 text-emerald-400 text-[10px] px-1.5 py-0.5 rounded border border-emerald-500/30 flex items-center gap-1 font-mono">
                    <ShieldCheck className="w-3 h-3" /> .EDU
                  </span>
                )}
              </div>
              <span className="text-[10px] text-amber-400 font-mono uppercase">
                {user.role} • {user.university || 'Institute'}
              </span>
            </div>

            <button 
              onClick={onLogout}
              className="p-2.5 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white transition-all border border-red-500/20"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setActiveTab('auth')}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-bold text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 hover:scale-105 transition-all"
          >
            Sign In / Register
          </button>
        )}
      </div>
    </header>
  );
}
