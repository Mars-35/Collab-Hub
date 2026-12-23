import React, { useState, useEffect } from 'react';
import { Briefcase, ShieldCheck, Award, Search, CheckCircle, TrendingUp, Mail } from 'lucide-react';

export default function RecruiterView() {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [skillFilter, setSkillFilter] = useState('');
  const [minEndorsements, setMinEndorsements] = useState(0);

  const fetchScoutData = async () => {
    setLoading(true);
    try {
      let url = '/api/recruiter/scout?';
      if (skillFilter) url += `skill=${encodeURIComponent(skillFilter)}&`;
      if (minEndorsements) url += `min_endorsements=${minEndorsements}&`;

      const res = await fetch(url);
      const data = await res.json();
      setCandidates(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchScoutData();
  }, [skillFilter, minEndorsements]);

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Banner */}
      <div className="glass-panel p-8 rounded-3xl border border-cyan-500/30 relative overflow-hidden">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-xl bg-cyan-400 text-black shadow-lg shadow-cyan-400/30">
            <Briefcase className="w-5 h-5 fill-black" />
          </div>
          <h2 className="text-2xl font-black text-white tracking-wide">
            RECRUITER "SCOUT MODE" DASHBOARD
          </h2>
        </div>
        <p className="text-xs text-gray-300 max-w-2xl font-mono uppercase">
          Filtered by Verified Proof-of-Work Project Completions & Peer Endorsements (No GPA Bias)
        </p>
      </div>

      {/* Scout Filters */}
      <div className="glass-card p-4 rounded-2xl flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-3" />
          <input
            type="text"
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            placeholder="Scout by verified skill (e.g. React, PyTorch, FastAPI)..."
            className="w-full bg-black/60 border border-white/10 rounded-xl pl-9 pr-4 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
          />
        </div>

        <select
          value={minEndorsements}
          onChange={(e) => setMinEndorsements(Number(e.target.value))}
          className="bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-xs text-gray-300 focus:outline-none focus:border-cyan-400"
        >
          <option value={0}>All Endorsements</option>
          <option value={1}>1+ Verified Endorsements</option>
          <option value={2}>2+ Verified Endorsements</option>
        </select>
      </div>

      {/* Scout Cards Grid */}
      {loading ? (
        <div className="text-center py-12 text-gray-400 font-mono text-xs">Scouting candidates...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {candidates.map((c) => (
            <div key={c.user_id} className="glass-card p-6 rounded-2xl border border-cyan-500/20 hover:border-cyan-400 transition-all">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-white">{c.full_name}</h3>
                    {c.email.endsWith('.edu') && (
                      <span className="bg-emerald-500/20 text-emerald-400 text-[10px] px-1.5 py-0.5 rounded border border-emerald-500/30 flex items-center gap-1 font-mono">
                        <ShieldCheck className="w-3 h-3" /> .EDU VERIFIED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-cyan-400 font-mono mt-0.5">
                    {c.major} • {c.university}
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-xl font-black text-cyan-400 font-mono">
                    {c.success_rate}%
                  </div>
                  <span className="text-[10px] text-gray-400 font-mono uppercase">PROJECT SUCCESS</span>
                </div>
              </div>

              {/* Stats pill */}
              <div className="grid grid-cols-2 gap-3 mb-4 p-3 rounded-xl bg-black/40 border border-white/5 text-xs">
                <div>
                  <span className="text-gray-400 text-[10px] uppercase font-mono block">Verified Endorsements</span>
                  <span className="font-extrabold text-amber-400 flex items-center gap-1 mt-0.5">
                    <Award className="w-3.5 h-3.5" /> {c.verified_endorsements} Badges
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] uppercase font-mono block">Completed Projects</span>
                  <span className="font-extrabold text-emerald-400 flex items-center gap-1 mt-0.5">
                    <CheckCircle className="w-3.5 h-3.5" /> {c.completed_projects} Projects
                  </span>
                </div>
              </div>

              {/* Skills */}
              <div className="flex flex-wrap gap-1.5 mb-5">
                {c.skills.map((s, idx) => (
                  <span key={idx} className="text-[10px] px-2.5 py-1 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-mono">
                    {s}
                  </span>
                ))}
              </div>

              <button className="w-full py-2.5 rounded-xl bg-cyan-400 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-cyan-400/20 hover:scale-[1.01] transition-transform flex items-center justify-center gap-2">
                <Mail className="w-4 h-4" /> Contact Candidate
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
