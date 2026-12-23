import React, { useState, useEffect } from 'react';
import { Award, Lock, ShieldCheck, CheckCircle2, AlertTriangle, Plus } from 'lucide-react';

export default function EndorsementsView({ user }) {
  const [completedProjects, setCompletedProjects] = useState([]);
  const [endorsements, setEndorsements] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [skill, setSkill] = useState('FastAPI');
  const [comment, setComment] = useState('Excellent async API architecture.');
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      // Fetch completed projects
      const pRes = await fetch('/api/projects?status=Completed');
      const pData = await pRes.json();
      setCompletedProjects(pData);

      // Fetch user endorsements if user logged in
      if (user) {
        const eRes = await fetch(`/api/endorsements/user/${user.id}`);
        const eData = await eRes.json();
        setEndorsements(eData);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const handleSubmitEndorsement = async (e) => {
    e.preventDefault();
    setError('');

    const token = localStorage.getItem('collab_token');
    if (!token) return setError('Please sign in to endorse a peer.');

    try {
      const res = await fetch('/api/endorsements', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          recipient_id: Number(recipientId),
          project_id: Number(selectedProjectId),
          skill_endorsed: skill,
          comment
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Endorsement submission failed');

      setShowModal(false);
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Banner */}
      <div className="glass-panel p-8 rounded-3xl border border-purple-500/30 relative overflow-hidden">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-xl bg-purple-500 text-white shadow-lg shadow-purple-500/30">
            <Award className="w-5 h-5" />
          </div>
          <h2 className="text-2xl font-black text-white tracking-wide">
            PROOF-OF-WORK VERIFIED ENDORSEMENTS
          </h2>
        </div>
        <p className="text-xs text-gray-300 max-w-2xl leading-relaxed">
          Unlike unverified resume claims, CollabHub endorsements require strict proof of work. Peers can only endorse skills after collaborating on a project that has been marked <strong>"Completed"</strong>.
        </p>
      </div>

      {/* Proof of Work Rules Alert */}
      <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-start gap-3 text-purple-200 text-xs">
        <Lock className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
        <div>
          <strong className="block text-purple-300 font-bold mb-0.5">Proof-of-Work Verification Protocol:</strong>
          <span>Skills remain locked until a shared project reaches 'Completed' status. Endorsements carry cryptographic integrity in our database.</span>
        </div>
      </div>

      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold text-white tracking-wide">
          COMPLETED PROJECTS WITH PROOF-OF-WORK ({completedProjects.length})
        </h3>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 rounded-xl bg-purple-500 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-purple-500/30 hover:scale-105 transition-all flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Endorse Collaborator
        </button>
      </div>

      {/* Completed Projects Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {completedProjects.map((p) => (
          <div key={p.id} className="glass-card p-6 rounded-2xl border border-purple-500/30">
            <div className="flex items-start justify-between mb-3">
              <h4 className="text-base font-bold text-white">{p.title}</h4>
              <span className="bg-emerald-500/20 text-emerald-400 text-[10px] px-2 py-0.5 rounded font-mono border border-emerald-500/30 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> VERIFIED COMPLETED
              </span>
            </div>
            <p className="text-xs text-gray-300 mb-4">{p.description}</p>
            <div className="text-[11px] text-amber-400 font-mono">
              Lead: {p.creator_name} • Team Size: {p.current_team}
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card w-full max-w-lg p-6 rounded-3xl border border-purple-500/30">
            <h3 className="text-xl font-extrabold text-white mb-2">Submit Proof-of-Work Endorsement</h3>
            <p className="text-xs text-gray-400 mb-4">Must reference a completed project where both of you participated.</p>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmitEndorsement} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-purple-300 uppercase mb-1">Select Completed Project</label>
                <select
                  required
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-purple-400"
                >
                  <option value="">-- Choose Completed Project --</option>
                  {completedProjects.map(cp => (
                    <option key={cp.id} value={cp.id}>{cp.title} (Status: {cp.status})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-purple-300 uppercase mb-1">Recipient User ID</label>
                <input
                  type="number"
                  required
                  placeholder="e.g. 2"
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-purple-300 uppercase mb-1">Skill Endorsed</label>
                <input
                  type="text"
                  required
                  placeholder="FastAPI, React, Python"
                  value={skill}
                  onChange={(e) => setSkill(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-purple-300 uppercase mb-1">Proof-of-Work Review Comment</label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none"
                />
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="w-1/2 py-2.5 rounded-xl border border-white/10 text-gray-400 text-xs font-bold uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 rounded-xl bg-purple-500 text-white text-xs font-extrabold uppercase shadow-lg shadow-purple-500/30"
                >
                  Submit Endorsement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
