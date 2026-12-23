import React, { useState, useEffect } from 'react';
import { FolderKanban, Plus, Search, Filter, CheckCircle, Clock, Users, ArrowRight } from 'lucide-react';

export default function ProjectsView({ user }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterDomain, setFilterDomain] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [searchTech, setSearchTech] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [skills, setSkills] = useState('React, FastAPI, PostgreSQL');
  const [domain, setDomain] = useState('AI/ML');
  const [teamSize, setTeamSize] = useState(3);

  const fetchProjects = async () => {
    setLoading(true);
    try {
      let url = '/api/projects?';
      if (filterDomain) url += `domain=${encodeURIComponent(filterDomain)}&`;
      if (filterStatus) url += `status=${encodeURIComponent(filterStatus)}&`;
      
      const res = await fetch(url);
      const data = await res.json();
      setProjects(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [filterDomain, filterStatus]);

  const handleCreateProject = async (e) => {
    e.preventDefault();
    const token = localStorage.getItem('collab_token');
    if (!token) return alert('Please sign in first');

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title,
          description,
          required_skills: skills.split(',').map(s => s.trim()).filter(Boolean),
          domain,
          team_size: Number(teamSize)
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || 'Failed to launch project');
      }

      setShowModal(false);
      setTitle('');
      setDescription('');
      fetchProjects();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleStatusUpdate = async (projId, newStatus) => {
    const token = localStorage.getItem('collab_token');
    if (!token) return alert('Please sign in first');

    try {
      const res = await fetch(`/api/projects/${projId}/status?status=${encodeURIComponent(newStatus)}`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || 'Status update failed');
      }

      fetchProjects();
    } catch (err) {
      alert(err.message);
    }
  };

  const filteredProjects = projects.filter(p => {
    if (!searchTech) return true;
    const term = searchTech.lowerCase();
    return p.required_skills.some(s => s.toLowerCase().includes(term)) || p.title.toLowerCase().includes(term);
  });

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 glass-panel p-6 rounded-3xl border border-amber-500/30">
        <div>
          <h2 className="text-2xl font-black text-white tracking-wide flex items-center gap-2">
            <FolderKanban className="w-6 h-6 text-amber-400" />
            PROJECT BOARDS & DISCOVERY
          </h2>
          <p className="text-xs text-gray-400 font-mono uppercase mt-0.5">
            Boolean Skill Filtering & Team Recruitment
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 hover:scale-105 transition-all flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4 stroke-[3]" /> Launch New Project
        </button>
      </div>

      {/* Filters Bar */}
      <div className="glass-card p-4 rounded-2xl flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchTech}
            onChange={(e) => setSearchTech(e.target.value)}
            placeholder="Boolean Search tech stack (e.g., React, FastAPI)..."
            className="w-full bg-black/60 border border-white/10 rounded-xl pl-9 pr-4 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
          />
        </div>

        <select
          value={filterDomain}
          onChange={(e) => setFilterDomain(e.target.value)}
          className="bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-xs text-gray-300 focus:outline-none focus:border-amber-400"
        >
          <option value="">All Domains</option>
          <option value="AI/ML">AI/ML</option>
          <option value="Web Dev">Web Dev</option>
          <option value="Blockchain">Blockchain</option>
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-xs text-gray-300 focus:outline-none focus:border-amber-400"
        >
          <option value="">All Statuses</option>
          <option value="Recruiting">Recruiting</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="text-center py-12 text-gray-400 font-mono text-xs">Loading projects...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((p) => {
            const isOwner = user && user.id === p.creator_id;
            return (
              <div key={p.id} className="glass-card p-6 rounded-2xl flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="text-lg font-bold text-white leading-snug">{p.title}</h3>
                    <span className={`text-[10px] px-2.5 py-1 rounded-full font-mono uppercase font-bold border shrink-0 ${
                      p.status === 'Completed' 
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                        : p.status === 'In Progress'
                        ? 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40'
                        : 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                    }`}>
                      {p.status}
                    </span>
                  </div>

                  <p className="text-xs text-amber-400/90 font-mono mb-3">by {p.creator_name}</p>
                  <p className="text-xs text-gray-300 line-clamp-3 leading-relaxed mb-4">{p.description}</p>

                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {p.required_skills.map((s, idx) => (
                      <span key={idx} className="text-[10px] px-2 py-0.5 rounded bg-white/5 border border-white/10 text-gray-300 font-mono">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                  <div className="text-xs text-gray-400 font-mono flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> Team: {p.current_team}/{p.team_size}
                  </div>

                  {isOwner ? (
                    <div className="flex items-center gap-2">
                      {p.status !== 'Completed' && (
                        <button
                          onClick={() => handleStatusUpdate(p.id, 'Completed')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-[11px] font-bold hover:bg-emerald-500 hover:text-black transition-all flex items-center gap-1"
                        >
                          <CheckCircle className="w-3.5 h-3.5" /> Mark Completed
                        </button>
                      )}
                    </div>
                  ) : (
                    <button className="px-3 py-1.5 rounded-lg bg-amber-400 text-black font-bold text-xs hover:scale-105 transition-transform">
                      JOIN TEAM
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card w-full max-w-lg p-6 rounded-3xl border border-amber-500/30">
            <h3 className="text-xl font-extrabold text-white mb-4">Launch New Project</h3>
            <form onSubmit={handleCreateProject} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-amber-400 uppercase mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-400 uppercase mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-400 uppercase mb-1">Required Skills (Comma separated)</label>
                <input
                  type="text"
                  required
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-amber-400 uppercase mb-1">Domain</label>
                  <select
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none"
                  >
                    <option value="AI/ML">AI/ML</option>
                    <option value="Web Dev">Web Dev</option>
                    <option value="Blockchain">Blockchain</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-amber-400 uppercase mb-1">Team Size</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={teamSize}
                    onChange={(e) => setTeamSize(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="w-1/2 py-2.5 rounded-xl border border-white/10 text-gray-400 text-xs font-bold uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 rounded-xl bg-amber-400 text-black text-xs font-extrabold uppercase shadow-lg shadow-amber-400/20"
                >
                  Publish Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
