import React, { useState } from 'react';
import { Sparkles, Zap, Clock, ShieldCheck, CheckCircle2, ArrowRight, UserPlus } from 'lucide-react';

export default function MatchmakerView() {
  const [description, setDescription] = useState(
    'Looking for a full-stack engineer and AI developer to build an asynchronous platform with FastAPI, PostgreSQL vector embeddings, and a high-converting React interface.'
  );
  const [skills, setSkills] = useState('FastAPI, React, Python, PostgreSQL');
  const [topK, setTopK] = useState(4);

  const [loading, setLoading] = useState(false);
  const [matchResponse, setMatchResponse] = useState(null);
  const [error, setError] = useState('');

  const handleRunMatching = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/matchmaker/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_description: description,
          required_skills: skills.split(',').map(s => s.trim()).filter(Boolean),
          top_k: Number(topK)
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Matchmaking query failed');

      setMatchResponse(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="glass-panel p-8 rounded-3xl border border-amber-500/30 relative overflow-hidden">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-xl bg-amber-400 text-black shadow-lg shadow-amber-400/30">
            <Sparkles className="w-5 h-5 fill-black" />
          </div>
          <h2 className="text-2xl font-black text-white tracking-wide">
            AI SEMANTIC MATCHMAKER STUDIO
          </h2>
        </div>
        <p className="text-xs text-gray-400 max-w-2xl font-mono uppercase">
          Vector-Indexed Teammate Recommendation Engine • Powered by pgvector Cosine Distance & NLP Embeddings
        </p>
      </div>

      {/* Input Form Card */}
      <form onSubmit={handleRunMatching} className="glass-card p-6 rounded-2xl space-y-4">
        <div>
          <label className="block text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">
            Project Description & Idea (NLP Input)
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe your project, architecture needs, and candidate requirements..."
            className="w-full bg-black/60 border border-white/10 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-amber-400 transition-colors"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">
              Exact Skill Requirements
            </label>
            <input
              type="text"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="FastAPI, React, Python, PostgreSQL"
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">
              Top Candidates (K)
            </label>
            <select
              value={topK}
              onChange={(e) => setTopK(e.target.value)}
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
            >
              <option value={3}>Top 3 Matches</option>
              <option value={5}>Top 5 Matches</option>
              <option value={8}>Top 8 Matches</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-amber-500/30 hover:scale-[1.01] transition-transform flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loading ? (
            'COMPUTING VECTOR SIMILARITY...'
          ) : (
            <>
              <Zap className="w-4 h-4 fill-black" />
              Run Semantic Matchmaker Query
            </>
          )}
        </button>
      </form>

      {/* Latency & Metrics Bar */}
      {matchResponse && (
        <div className="glass-panel p-4 rounded-xl border border-emerald-500/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-emerald-400 font-mono text-xs">
              <Clock className="w-4 h-4" />
              <span>QUERY LATENCY: <strong>{matchResponse.query_latency_ms} ms</strong></span>
            </div>
            <div className="text-gray-400 font-mono text-xs">
              VECTOR DIM: <strong className="text-amber-400">{matchResponse.vector_dim}-D</strong>
            </div>
          </div>
          <span className="text-[11px] text-gray-400 font-mono">
            ENGINE: {matchResponse.search_method}
          </span>
        </div>
      )}

      {/* Match Results */}
      {matchResponse && matchResponse.matches && (
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-white tracking-wide">
            RECOMMENDED TEAMMATES ({matchResponse.matches.length})
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {matchResponse.matches.map((item, idx) => {
              const matchPct = Math.round(item.similarity_score * 100);
              return (
                <div key={idx} className="glass-card p-6 rounded-2xl relative overflow-hidden">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-lg font-bold text-white">{item.full_name}</h4>
                        {item.email.endsWith('.edu') && (
                          <span className="bg-emerald-500/20 text-emerald-400 text-[10px] px-1.5 py-0.5 rounded border border-emerald-500/30 flex items-center gap-1 font-mono">
                            <ShieldCheck className="w-3 h-3" /> .EDU
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-amber-400 font-mono">
                        {item.major} • {item.university}
                      </p>
                    </div>

                    {/* Score Gauge Badge */}
                    <div className="text-right">
                      <div className="text-2xl font-black text-amber-400 font-mono">
                        {matchPct}%
                      </div>
                      <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider">
                        NLP VECTOR MATCH
                      </span>
                    </div>
                  </div>

                  {/* Similarity Progress Bar */}
                  <div className="w-full bg-black/60 rounded-full h-2 overflow-hidden mb-4 border border-white/10">
                    <div
                      className="bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-400 h-full rounded-full transition-all duration-700"
                      style={{ width: `${matchPct}%` }}
                    />
                  </div>

                  <p className="text-xs text-gray-300 mb-4 italic">
                    "{item.explanation}"
                  </p>

                  {/* Skills Tags */}
                  <div className="flex flex-wrap gap-1.5 mb-5">
                    {item.skills.map((sk, sIdx) => {
                      const isOverlapped = item.skill_overlap.some(
                        o => o.toLowerCase() === sk.toLowerCase()
                      );
                      return (
                        <span
                          key={sIdx}
                          className={`text-[11px] px-2.5 py-1 rounded-lg font-mono border ${
                            isOverlapped
                              ? 'bg-amber-400/20 border-amber-400 text-amber-300 font-bold'
                              : 'bg-white/5 border-white/10 text-gray-400'
                          }`}
                        >
                          {sk}
                        </span>
                      );
                    })}
                  </div>

                  <button className="w-full py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-amber-400 hover:text-black transition-all text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2">
                    <UserPlus className="w-4 h-4" /> Send Invite Request
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
