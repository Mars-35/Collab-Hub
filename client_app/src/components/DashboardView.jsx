import React from 'react';
import { Sparkles, Users, FolderKanban, Award, Zap, ArrowRight, ShieldCheck, Database, Clock } from 'lucide-react';

export default function DashboardView({ user, onNavigate }) {
  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Hero Welcome Banner */}
      <div className="glass-card p-8 rounded-3xl relative overflow-hidden border border-amber-500/30">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl -z-10" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono mb-4">
              <Zap className="w-3.5 h-3.5" /> FASTAPI & PGVECTOR ENGINE ONLINE
            </div>
            <h2 className="text-3xl md:text-4xl font-black text-white tracking-tight">
              WELCOME BACK, <span className="text-amber-400">{user ? user.full_name.toUpperCase() : 'BUILDER'}</span>!
            </h2>
            <p className="text-gray-400 text-sm max-w-xl mt-2 leading-relaxed">
              CollabHub combines traditional Boolean query filters with NLP vector embeddings to deliver 30% lower query latency and precise portfolio teammate recommendations.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => onNavigate('matchmaker')}
              className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-amber-500/30 hover:scale-105 transition-all flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4 fill-black" />
              Launch AI Matchmaker
            </button>
            <button
              onClick={() => onNavigate('projects')}
              className="px-6 py-3.5 rounded-2xl glass-panel text-white font-bold text-xs uppercase tracking-wider border border-white/10 hover:border-amber-400 hover:text-amber-400 transition-all flex items-center justify-center gap-2"
            >
              Browse Projects
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="glass-card p-6 rounded-2xl">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold text-gray-400 uppercase tracking-wider">
              Student Profiles
            </span>
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white mt-3">50+</div>
          <p className="text-[11px] text-emerald-400 font-mono mt-1 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Seeded & .EDU Verified
          </p>
        </div>

        <div className="glass-card p-6 rounded-2xl">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold text-gray-400 uppercase tracking-wider">
              Vector Space Dim
            </span>
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <Database className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white mt-3">128-D</div>
          <p className="text-[11px] text-cyan-400 font-mono mt-1">
            Cosine Distance RAG Index
          </p>
        </div>

        <div className="glass-card p-6 rounded-2xl">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold text-gray-400 uppercase tracking-wider">
              Proof-of-Work Badges
            </span>
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
              <Award className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white mt-3">Active</div>
          <p className="text-[11px] text-purple-400 font-mono mt-1">
            Locked to Completed Projects
          </p>
        </div>

        <div className="glass-card p-6 rounded-2xl">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold text-gray-400 uppercase tracking-wider">
              Avg Search Latency
            </span>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-white mt-3">&lt; 15ms</div>
          <p className="text-[11px] text-emerald-400 font-mono mt-1">
            30% Query Speed Optimization
          </p>
        </div>
      </div>

      {/* Feature Highlights Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div 
          onClick={() => onNavigate('matchmaker')}
          className="glass-card p-6 rounded-2xl cursor-pointer hover:border-amber-400 transition-all group"
        >
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4 group-hover:scale-110 transition-transform">
            <Sparkles className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white mb-2">1. AI Semantic Matchmaker</h3>
          <p className="text-xs text-gray-400 leading-relaxed">
            Move beyond naive keyword search. Uses dense vector embeddings to match project requirements against student portfolios.
          </p>
        </div>

        <div 
          onClick={() => onNavigate('endorsements')}
          className="glass-card p-6 rounded-2xl cursor-pointer hover:border-amber-400 transition-all group"
        >
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 mb-4 group-hover:scale-110 transition-transform">
            <Award className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white mb-2">2. Proof-of-Work Endorsements</h3>
          <p className="text-xs text-gray-400 leading-relaxed">
            Eliminates fake resume padding. Skill endorsements are strictly unlocked only after a shared project is marked "Completed".
          </p>
        </div>

        <div 
          onClick={() => onNavigate('recruiter')}
          className="glass-card p-6 rounded-2xl cursor-pointer hover:border-cyan-400 transition-all group"
        >
          <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mb-4 group-hover:scale-110 transition-transform">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white mb-2">3. Recruiter Scout Mode</h3>
          <p className="text-xs text-gray-400 leading-relaxed">
            Dedicated scout dashboard for tech recruiters to discover top talent based on verified project success rates rather than GPA.
          </p>
        </div>
      </div>
    </div>
  );
}
