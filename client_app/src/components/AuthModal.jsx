import React, { useState } from 'react';
import { ShieldCheck, GraduationCap, Briefcase, Zap, AlertCircle } from 'lucide-react';

export default function AuthModal({ onLoginSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  const [role, setRole] = useState('student');
  const [email, setEmail] = useState('student@stanford.edu');
  const [password, setPassword] = useState('password123');
  const [fullName, setFullName] = useState('');
  const [major, setMajor] = useState('Computer Science');
  const [university, setUniversity] = useState('Stanford University');
  const [skills, setSkills] = useState('React, FastAPI, Python');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const body = isRegister ? {
        email: email.trim(),
        password,
        full_name: fullName || 'New Student',
        role,
        major,
        university,
        skills: skills.split(',').map(s => s.trim()).filter(Boolean)
      } : {
        email: email.trim(),
        password
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Authentication failed');
      }

      localStorage.setItem('collab_token', data.access_token);
      localStorage.setItem('collab_user', JSON.stringify(data.user));
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const setQuickDemo = (demoType) => {
    setError('');
    if (demoType === 'student') {
      setIsRegister(false);
      setEmail('s.rodriguez@stanford.edu');
      setPassword('password123');
    } else if (demoType === 'recruiter') {
      setIsRegister(false);
      setEmail('recruiter@techscout.com');
      setPassword('recruiter123');
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-6">
      <div className="glass-card w-full max-w-md p-8 rounded-3xl border border-amber-500/30 relative overflow-hidden shadow-2xl">
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl" />

        {/* Brand Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-400 text-black mb-3 shadow-lg shadow-amber-400/30">
            <Zap className="w-8 h-8 fill-black" />
          </div>
          <h2 className="text-2xl font-black text-white tracking-wide">
            {isRegister ? 'JOIN THE ECOSYSTEM' : 'WELCOME TO COLLABHUB'}
          </h2>
          <p className="text-xs text-gray-400 mt-1 font-mono uppercase">
            AI-Augmented Student Teammate & Portfolio Matching
          </p>
        </div>

        {/* Quick Demo Shortcuts */}
        <div className="mb-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setQuickDemo('student')}
            className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 transition-all flex items-center justify-center gap-1.5"
          >
            <GraduationCap className="w-4 h-4 text-amber-400" /> Student Demo
          </button>
          <button
            type="button"
            onClick={() => setQuickDemo('recruiter')}
            className="px-3 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold hover:bg-cyan-500/20 transition-all flex items-center justify-center gap-1.5"
          >
            <Briefcase className="w-4 h-4 text-cyan-400" /> Recruiter Demo
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <div>
              <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-1">
                Account Role
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole('student')}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 ${
                    role === 'student'
                      ? 'bg-amber-400 text-black border-amber-400 shadow-md'
                      : 'bg-black/40 border-white/10 text-gray-400'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" /> Student (.EDU)
                </button>
                <button
                  type="button"
                  onClick={() => setRole('recruiter')}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 ${
                    role === 'recruiter'
                      ? 'bg-cyan-400 text-black border-cyan-400 shadow-md'
                      : 'bg-black/40 border-white/10 text-gray-400'
                  }`}
                >
                  <Briefcase className="w-4 h-4" /> Recruiter
                </button>
              </div>
            </div>
          )}

          {isRegister && (
            <div>
              <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Chen"
                className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400 transition-colors"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-1 flex items-center justify-between">
              <span>Email Address</span>
              {isRegister && role === 'student' && (
                <span className="text-emerald-400 text-[10px] flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> REQUIRES .EDU
                </span>
              )}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={role === 'student' ? 'student@university.edu' : 'recruiter@company.com'}
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400 transition-colors"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400 transition-colors"
            />
          </div>

          {isRegister && role === 'student' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-1">
                    Major
                  </label>
                  <input
                    type="text"
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    placeholder="Computer Science"
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-1">
                    University
                  </label>
                  <input
                    type="text"
                    value={university}
                    onChange={(e) => setUniversity(e.target.value)}
                    placeholder="Stanford"
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-1">
                  Skills (Comma Separated)
                </label>
                <input
                  type="text"
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  placeholder="React, FastAPI, Python"
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-4 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-amber-500/30 hover:scale-[1.02] transition-transform disabled:opacity-50"
          >
            {loading ? 'AUTHENTICATING...' : isRegister ? 'CREATE ACCOUNT 🚀' : 'LOG IN TO DASHBOARD ⚡'}
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-gray-400">
          {isRegister ? 'Already have an account?' : "Don't have an account yet?"}{' '}
          <button
            onClick={() => {
              setIsRegister(!isRegister);
              setError('');
            }}
            className="text-amber-400 font-bold hover:underline"
          >
            {isRegister ? 'Sign In' : 'Register Now'}
          </button>
        </div>
      </div>
    </div>
  );
}
