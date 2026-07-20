import { useState, useRef } from 'react';
import { formatDuration } from '../utils.js';

const API = '/api/download';

function SearchResultCard({ result, onImport }) {
  return (
    <div className="glass-card-sm p-3 flex gap-3 items-center hover:border-white/[0.12] transition-all duration-150 group">
      {/* Thumbnail */}
      <div className="flex-shrink-0 relative">
        <img
          src={result.thumbnail}
          alt=""
          className="w-16 sm:w-[88px] h-[46px] sm:h-[58px] object-cover rounded-lg"
        />
        {result.duration && (
          <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] font-mono px-1 rounded">
            {formatDuration(result.duration)}
          </span>
        )}
      </div>

      {/* Meta */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white line-clamp-2 leading-snug">{result.title}</p>
        <p className="text-xs text-white/35 mt-0.5 truncate">{result.uploader}</p>
      </div>

      {/*
        Convert button:
        - On mobile: always visible, icon-only, 44×44 touch target
        - On desktop (sm+): label shown, revealed on hover
      */}
      <button
        onClick={() => onImport(result.url)}
        className="flex-shrink-0 flex items-center justify-center gap-1.5 rounded-xl text-white
                   transition-all duration-150 font-semibold text-xs
                   sm:opacity-0 sm:group-hover:opacity-100
                   px-0 sm:px-3 py-0 sm:py-2"
        style={{
          background: 'linear-gradient(135deg,#a855f7,#ec4899)',
          minWidth: 44,
          minHeight: 44,
        }}
      >
        <svg width="11" height="11" viewBox="0 0 10 10" fill="none" className="flex-shrink-0">
          <path d="M3 2L8 5 3 8V2Z" fill="white"/>
        </svg>
        <span className="hidden sm:inline">Convert</span>
      </button>
    </div>
  );
}

export default function SearchPanel({ onImport }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const debounceRef = useRef(null);

  async function doSearch(q) {
    if (!q.trim()) { setResults([]); setSearched(false); return; }
    setLoading(true); setError(''); setSearched(true);
    try {
      const res = await fetch(`${API}/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed');
      setResults(data.results || []);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') { clearTimeout(debounceRef.current); doSearch(query); }
  }

  function handleChange(e) {
    setQuery(e.target.value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(e.target.value), 700);
  }

  return (
    <div className="space-y-5">
      {/* Search input */}
      <div className="glass-card p-5 space-y-3">
        <p className="text-xs font-semibold text-white/30 uppercase tracking-widest">Search YouTube</p>
        <div className="relative flex items-center">
          <div className="absolute left-4 text-white/25 pointer-events-none">
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
              <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4"/>
              <path d="M10 10L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
          </div>
          <input
            type="text"
            placeholder="Artist, song, or keyword…"
            value={query}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className="input-base pl-10 pr-[90px]"
          />
          <button
            onClick={() => { clearTimeout(debounceRef.current); doSearch(query); }}
            disabled={!query || loading}
            className="absolute right-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-white
                       disabled:opacity-30 disabled:cursor-not-allowed transition-opacity"
            style={{ background: 'linear-gradient(135deg,#a855f7,#ec4899)' }}
          >
            {loading ? (
              <svg className="animate-spin" width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="5" stroke="white" strokeWidth="2" strokeDasharray="8 12" strokeLinecap="round"/>
              </svg>
            ) : 'Search'}
          </button>
        </div>
        <p className="text-[11px] text-white/20">Press Enter or wait 0.7s — results from YouTube top 10</p>
      </div>

      {/* Error */}
      {error && (
        <div className="error-card">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {/* Loading skeletons */}
      {loading && (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="glass-card-sm p-3 flex gap-3 items-center">
              <div className="skeleton w-[88px] h-[58px] rounded-lg flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3.5 w-3/4 rounded" />
                <div className="skeleton h-2.5 w-1/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {!loading && results.length > 0 && (
        <div className="space-y-2 animate-fade-up">
          <p className="text-xs text-white/25 px-1">{results.length} results</p>
          {results.map((r) => (
            <SearchResultCard key={r.id} result={r} onImport={onImport} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && searched && results.length === 0 && !error && (
        <div className="text-center py-16">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
            style={{ backgroundColor: '#1e1e35' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <circle cx="10" cy="10" r="7" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5"/>
              <path d="M16 16L20 20" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </div>
          <p className="text-sm text-white/30">No results for <span className="text-white/50">"{query}"</span></p>
        </div>
      )}

      {/* Initial state */}
      {!searched && !loading && (
        <div className="text-center py-16">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
            style={{ background: 'linear-gradient(135deg, rgba(168,85,247,0.15), rgba(236,72,153,0.1))', border: '1px solid rgba(168,85,247,0.2)' }}>
            <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
              <circle cx="11" cy="11" r="8" stroke="url(#sg2)" strokeWidth="1.5"/>
              <path d="M17 17L22 22" stroke="url(#sg2)" strokeWidth="1.5" strokeLinecap="round"/>
              <defs><linearGradient id="sg2" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a855f7"/><stop offset="1" stopColor="#ec4899"/></linearGradient></defs>
            </svg>
          </div>
          <p className="text-sm text-white/30">Type to search YouTube</p>
          <p className="text-xs text-white/15 mt-1">Tap any result to convert it instantly</p>
        </div>
      )}
    </div>
  );
}
