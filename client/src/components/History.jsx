import { useState, useEffect } from 'react';
import { getHistory, clearHistory, formatFileSize, formatDuration } from '../utils.js';

function timeAgo(ts) {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const d = Math.floor(diff / 86400000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${d}d ago`;
}

// color: [text, bg, border]
const FORMAT_STYLES = {
  mp3:  { color: '#a78bfa', bg: 'rgba(88,28,135,0.25)',   border: 'rgba(139,92,246,0.25)' },
  m4a:  { color: '#60a5fa', bg: 'rgba(30,58,138,0.25)',   border: 'rgba(59,130,246,0.25)' },
  flac: { color: '#34d399', bg: 'rgba(6,78,59,0.25)',     border: 'rgba(52,211,153,0.25)' },
  wav:  { color: '#fbbf24', bg: 'rgba(120,53,15,0.25)',   border: 'rgba(251,191,36,0.25)' },
  ogg:  { color: '#f472b6', bg: 'rgba(131,24,67,0.25)',   border: 'rgba(244,114,182,0.25)' },
};

function HistoryItem({ item }) {
  const fs = FORMAT_STYLES[item.format] || FORMAT_STYLES.mp3;

  function tryDownload() {
    if (!item.fileUrl) return;
    const a = document.createElement('a');
    a.href = item.fileUrl; a.download = item.filename || 'audio'; a.click();
  }

  return (
    <div className="flex items-center gap-3 p-3.5 border-b border-white/[0.04] last:border-0 group">
      {/* Thumbnail or placeholder */}
      <div className="flex-shrink-0 w-12 h-9 rounded-lg overflow-hidden flex items-center justify-center"
        style={{ backgroundColor: '#1e1e35' }}>
        {item.thumbnail ? (
          <img src={item.thumbnail} alt="" className="w-full h-full object-cover" />
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M8 2a6 6 0 100 12A6 6 0 008 2Z" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2"/>
            <path d="M6 5.5L11 8 6 10.5V5.5Z" fill="rgba(255,255,255,0.2)"/>
          </svg>
        )}
      </div>

      {/* Meta */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate text-white/90">
          {item.title || item.url || 'Unknown'}
        </p>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {item.uploader && (
            <span className="text-[11px] text-white/30">{item.uploader}</span>
          )}
          <span className="badge text-[10px] font-mono"
            style={{ color: fs.color, background: fs.bg, border: `1px solid ${fs.border}` }}>
            .{item.format}
          </span>
          {item.fileSize && (
            <span className="text-[11px] text-white/25">{formatFileSize(item.fileSize)}</span>
          )}
          <span className="text-[11px] text-white/20">{timeAgo(item.ts)}</span>
        </div>
      </div>

      {/* Re-download — always visible on mobile, hover-reveal on desktop */}
      {item.fileUrl && (
        <button
          onClick={tryDownload}
          title="Re-download (may have expired)"
          className="flex-shrink-0 rounded-xl flex items-center justify-center
                     bg-white/[0.05] hover:bg-white/[0.1] text-white/40 hover:text-white/70 transition-all
                     sm:opacity-0 sm:group-hover:opacity-100"
          style={{ minWidth: 36, minHeight: 36 }}
        >
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
            <path d="M6.5 2v7M4 7L6.5 9.5 9 7M2 11h9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      )}
    </div>
  );
}

export default function History({ active }) {
  const [history, setHistory] = useState(() => getHistory());

  useEffect(() => { if (active) setHistory(getHistory()); }, [active]);

  function handleClear() {
    if (confirm('Clear all download history?')) { clearHistory(); setHistory([]); }
  }

  if (history.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5"
          style={{ background: 'rgba(168,85,247,0.08)', border: '1px solid rgba(168,85,247,0.15)' }}>
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
            <circle cx="13" cy="13" r="9" stroke="url(#hg)" strokeWidth="1.4"/>
            <path d="M13 8v5.5l3 3" stroke="url(#hg)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
            <defs>
              <linearGradient id="hg" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#a855f7"/><stop offset="1" stopColor="#ec4899"/>
              </linearGradient>
            </defs>
          </svg>
        </div>
        <p className="text-sm font-medium text-white/30">No downloads yet</p>
        <p className="text-xs text-white/15 mt-1.5">Your conversion history will appear here</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <div>
          <p className="text-sm font-semibold text-white/70">
            {history.length} download{history.length !== 1 ? 's' : ''}
          </p>
          <p className="text-xs text-white/25 mt-0.5">Stored locally in your browser</p>
        </div>
        <button onClick={handleClear}
          className="text-xs text-white/25 hover:text-red-400 transition-colors font-medium px-3 py-2.5 rounded-lg hover:bg-red-500/10 min-h-[44px]">
          Clear all
        </button>
      </div>

      {/* List */}
      <div className="glass-card overflow-hidden">
        <div className="divide-y divide-white/[0.03] max-h-[55vh] sm:max-h-[520px] overflow-y-auto custom-scroll">
          {history.map((item, i) => <HistoryItem key={i} item={item} />)}
        </div>
      </div>

      <p className="text-[11px] text-white/15 text-center">
        Re-download links expire ~10 min after conversion · History never leaves your browser
      </p>
    </div>
  );
}
