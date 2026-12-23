import React, { useState, useEffect } from 'react';
import { MessageSquare, Send, Link as LinkIcon, Code2, FileCode, Globe } from 'lucide-react';

export default function MessagingView({ user }) {
  const [messages, setMessages] = useState([]);
  const [content, setContent] = useState('');
  const [githubLink, setGithubLink] = useState('https://github.com/collabhub/platform');
  const [figmaLink, setFigmaLink] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchMessages = async () => {
    try {
      const res = await fetch('/api/messages');
      const data = await res.json();
      setMessages(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMessages();
  }, []);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;

    const token = localStorage.getItem('collab_token');
    if (!token) return alert('Please sign in to send messages');

    const links = [];
    if (githubLink.trim()) links.push(githubLink.trim());
    if (figmaLink.trim()) links.push(figmaLink.trim());

    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          content,
          links
        })
      });

      if (!res.ok) throw new Error('Message sending failed');
      setContent('');
      fetchMessages();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="h-[calc(100vh-140px)] flex flex-col glass-card rounded-3xl border border-amber-500/20 overflow-hidden animate-fadeIn">
      {/* Header */}
      <div className="p-5 border-b border-white/10 glass-panel flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-amber-400 text-black">
            <MessageSquare className="w-5 h-5 fill-black" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">COLLABHUB GLOBAL WORKSPACE CHAT</h3>
            <p className="text-[11px] text-gray-400 font-mono">Resource & Repository Link Sharing</p>
          </div>
        </div>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 p-6 overflow-y-auto space-y-4">
        {loading ? (
          <div className="text-center text-xs text-gray-400 font-mono">Loading messages...</div>
        ) : (
          messages.map((msg) => {
            const isSelf = user && user.id === msg.sender_id;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[10px] text-gray-400 font-mono mb-1">
                  {msg.sender_name}
                </span>
                <div
                  className={`max-w-md p-4 rounded-2xl text-xs leading-relaxed ${
                    isSelf
                      ? 'bg-amber-400 text-black font-medium shadow-md shadow-amber-400/10'
                      : 'bg-white/10 text-white border border-white/10'
                  }`}
                >
                  <p>{msg.content}</p>

                  {/* Links display */}
                  {msg.links && msg.links.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-black/10 flex flex-wrap gap-2">
                      {msg.links.map((link, lIdx) => (
                        <a
                          key={lIdx}
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/20 hover:bg-black/40 text-[10px] font-mono text-black font-bold transition-all underline"
                        >
                          <LinkIcon className="w-3 h-3" />
                          {link.includes('github') ? 'GitHub Repo' : link.includes('figma') ? 'Figma Spec' : 'Notion Link'}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Input Area */}
      <form onSubmit={handleSendMessage} className="p-4 glass-panel border-t border-white/10 space-y-3">
        <div className="flex items-center gap-3">
          <input
            type="text"
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Type workspace message or link update..."
            className="flex-1 bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-amber-400 text-black font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-amber-400/20 hover:scale-105 transition-transform flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" /> Send
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <input
            type="url"
            value={githubLink}
            onChange={(e) => setGithubLink(e.target.value)}
            placeholder="GitHub Repo URL..."
            className="bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-gray-300 focus:outline-none focus:border-amber-400"
          />
          <input
            type="url"
            value={figmaLink}
            onChange={(e) => setFigmaLink(e.target.value)}
            placeholder="Figma or Notion Link..."
            className="bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-gray-300 focus:outline-none focus:border-amber-400"
          />
        </div>
      </form>
    </div>
  );
}
