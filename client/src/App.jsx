import { useState, useEffect, useRef } from 'react';
import { isYouTubeUrl, addToHistory } from './utils.js';

const API = (import.meta.env.VITE_API_URL || '/api/download').replace(/\/$/, '');
import Logo from './components/Logo.jsx';
import SingleConverter from './components/SingleConverter.jsx';
import PlaylistConverter from './components/PlaylistConverter.jsx';
import BatchConverter from './components/BatchConverter.jsx';
import SearchPanel from './components/SearchPanel.jsx';
import History from './components/History.jsx';

const TABS = [
  { id: 'Single',   label: 'Convert',  icon: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M6.5 5L11 8 6.5 11V5Z" fill="currentColor"/>
    </svg>
  )},
  { id: 'Playlist', label: 'Playlist', icon: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M2 4h12M2 8h12M2 12h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )},
  { id: 'Batch',    label: 'Batch',    icon: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="2" y="2" width="5" height="5" rx="1.2" fill="currentColor" opacity=".85"/>
      <rect x="9" y="2" width="5" height="5" rx="1.2" fill="currentColor" opacity=".5"/>
      <rect x="2" y="9" width="5" height="5" rx="1.2" fill="currentColor" opacity=".5"/>
      <rect x="9" y="9" width="5" height="5" rx="1.2" fill="currentColor" opacity=".3"/>
    </svg>
  )},
  { id: 'Search',   label: 'Search',   icon: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )},
  { id: 'History',  label: 'History',  icon: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M8 5v3.5l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )},
];

export default function App() {
  const [tab, setTab] = useState('Single');
  const [prefillUrl, setPrefillUrl] = useState('');

  // Playlist job state lives here so it survives tab switches
  const [plUrl, setPlUrl] = useState('');
  const [plTracks, setPlTracks] = useState([]);
  const [plSelected, setPlSelected] = useState(new Set());
  const [plLoading, setPlLoading] = useState(false);
  const [plLoadError, setPlLoadError] = useState('');
  const [plFormat, setPlFormat] = useState('mp3');
  const [plQuality, setPlQuality] = useState('0');
  const [plTrackStatus, setPlTrackStatus] = useState({});
  const [plTrackProgress, setPlTrackProgress] = useState({});
  const [plTrackResult, setPlTrackResult] = useState({});
  const [plConverting, setPlConverting] = useState(false);
  const [plDone, setPlDone] = useState(false);
  const plAbortRef = useRef(null);

  async function plFetchPlaylist(url) {
    if (!url || !isYouTubeUrl(url)) { setPlLoadError('Please enter a valid YouTube playlist URL'); return; }
    setPlLoadError(''); setPlTracks([]); setPlSelected(new Set()); setPlTrackStatus({}); setPlTrackProgress({}); setPlTrackResult({}); setPlDone(false);
    setPlLoading(true);
    try {
      const res = await fetch(`${API}/playlist-info?url=${encodeURIComponent(url)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch playlist');
      setPlTracks(data.tracks);
      setPlSelected(new Set(data.tracks.map((_, i) => i)));
      const st = {};
      data.tracks.forEach((_, i) => (st[i] = 'pending'));
      setPlTrackStatus(st);
    } catch (e) { setPlLoadError(e.message); }
    finally { setPlLoading(false); }
  }

  async function plHandleConvert() {
    const selectedTracks = plTracks.filter((_, i) => plSelected.has(i));
    if (!selectedTracks.length) return;
    setPlConverting(true); setPlDone(false);
    plAbortRef.current = { aborted: false };

    for (let si = 0; si < selectedTracks.length; si++) {
      if (plAbortRef.current.aborted) break;
      const track = selectedTracks[si];
      const origIdx = plTracks.indexOf(track);

      setPlTrackStatus((s) => ({ ...s, [origIdx]: 'downloading' }));
      setPlTrackProgress((p) => ({ ...p, [origIdx]: 0 }));

      try {
        const res = await fetch(`${API}/convert`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: track.url, format: plFormat, quality: plQuality }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
          throw new Error(err.error || `HTTP ${res.status}`);
        }
        const mimeType = res.headers.get('Content-Type') || 'audio/mpeg';
        const disposition = res.headers.get('Content-Disposition') || '';
        const nameMatch = disposition.match(/filename="([^"]+)"/);
        const filename = nameMatch ? nameMatch[1] : `${(track.title || 'audio').replace(/[^\w\s-]/g, '').trim()}.${plFormat}`;
        const finalExt = filename.split('.').pop() || plFormat;
        const total = parseInt(res.headers.get('Content-Length') || '0', 10);
        const reader = res.body.getReader();
        const chunks = [];
        let received = 0;

        setPlTrackProgress((p) => ({ ...p, [origIdx]: 10 }));

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          const pct = total > 0 ? 10 + Math.round((received / total) * 88) : Math.min(90, received / 50000);
          setPlTrackProgress((p) => ({ ...p, [origIdx]: pct }));
        }

        const blob = new Blob(chunks, { type: mimeType });
        setPlTrackStatus((s) => ({ ...s, [origIdx]: 'done' }));
        setPlTrackProgress((p) => ({ ...p, [origIdx]: 100 }));
        setPlTrackResult((r) => ({ ...r, [origIdx]: { blob, filename, ext: finalExt, size: blob.size } }));
        addToHistory({ url: track.url, title: track.title, uploader: track.uploader, thumbnail: track.thumbnail, format: finalExt, quality: plQuality, filename, fileSize: blob.size });
      } catch (e) {
        setPlTrackStatus((s) => ({ ...s, [origIdx]: 'error' }));
      }
    }

    setPlDone(true);
    setPlConverting(false);
  }

  const plProps = {
    url: plUrl, setUrl: setPlUrl,
    tracks: plTracks, setTracks: setPlTracks,
    selected: plSelected, setSelected: setPlSelected,
    loading: plLoading, loadError: plLoadError,
    format: plFormat, setFormat: setPlFormat,
    quality: plQuality, setQuality: setPlQuality,
    trackStatus: plTrackStatus, trackProgress: plTrackProgress, trackResult: plTrackResult,
    converting: plConverting, done: plDone, setDone: setPlDone,
    abortRef: plAbortRef,
    onFetchPlaylist: plFetchPlaylist,
    onConvert: plHandleConvert,
    onAbort: () => { if (plAbortRef.current) plAbortRef.current.aborted = true; setPlConverting(false); },
    onReset: () => { setPlDone(false); setPlTracks([]); setPlUrl(''); },
    onDownloadFile: (r) => {
      const objectUrl = URL.createObjectURL(r.blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = r.filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    },
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const u = params.get('url');
    if (u) { setPrefillUrl(u); setTab('Single'); }
  }, []);

  function handleSearchImport(url) {
    setPrefillUrl(url);
    setTab('Single');
  }

  return (
    <div className="min-h-screen flex flex-col">

      {/* ── Header ── */}
      <header className="sticky top-0 z-50 border-b border-white/[0.06]"
        style={{ background: 'rgba(10,10,15,0.88)', backdropFilter: 'blur(20px)' }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-5 h-14 sm:h-16 flex items-center justify-between">
          <Logo size="sm" className="sm:hidden" />
          <Logo size="md" className="hidden sm:flex" />

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium"
              style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)' }}>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-slow flex-shrink-0" />
              <span className="text-emerald-400 hidden sm:inline">Free · No sign-up</span>
              <span className="text-emerald-400 sm:hidden">Free</span>
            </div>
          </div>
        </div>
      </header>

      {/* ── Desktop top tab bar (hidden on mobile) ── */}
      <div className="hidden sm:block border-b border-white/[0.06] sticky top-16 z-40"
        style={{ background: 'rgba(10,10,15,0.88)', backdropFilter: 'blur(20px)' }}>
        <div className="max-w-2xl mx-auto px-5">
          <div className="flex overflow-x-auto scrollbar-hide gap-1">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`tab-btn ${tab === t.id ? 'active' : ''}`}>
                <span className="opacity-80">{t.icon}</span>
                {t.label}
                {t.id === 'Playlist' && plConverting && (
                  <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse flex-shrink-0" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Hero strip ── */}
      <div className="border-b border-white/[0.04]"
        style={{ background: 'linear-gradient(to bottom, rgba(168,85,247,0.05), transparent)' }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-5 pt-5 sm:pt-8 pb-4 sm:pb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
            Convert YouTube to{' '}
            <span className="text-gradient">any audio format</span>
          </h1>
          <p className="text-white/40 text-sm mt-2 max-w-md">
            MP3, M4A, FLAC, WAV — pick quality, trim clips, batch-convert playlists.
          </p>
        </div>
      </div>

      {/* ── Main content ── */}
      {/* pb-24 on mobile leaves room above the bottom nav bar */}
      <main className="flex-1 py-5 sm:py-8 px-4 sm:px-5 pb-24 sm:pb-8">
        <div className="max-w-2xl mx-auto animate-fade-up">
          <div style={{ display: tab === 'Single'   ? 'block' : 'none' }}><SingleConverter prefillUrl={prefillUrl} onClearPrefill={() => setPrefillUrl('')} /></div>
          <div style={{ display: tab === 'Playlist' ? 'block' : 'none' }}><PlaylistConverter {...plProps} /></div>
          <div style={{ display: tab === 'Batch'    ? 'block' : 'none' }}><BatchConverter /></div>
          <div style={{ display: tab === 'Search'   ? 'block' : 'none' }}><SearchPanel onImport={handleSearchImport} /></div>
          <div style={{ display: tab === 'History'  ? 'block' : 'none' }}><History active={tab === 'History'} /></div>
        </div>
      </main>

      {/* ── Footer (desktop only) ── */}
      <footer className="hidden sm:block border-t border-white/[0.04] py-8 px-5">
        <div className="max-w-2xl mx-auto">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <Logo size="sm" />
            <div className="text-xs text-white/20 text-center sm:text-right space-y-0.5">
              <p>Files auto-deleted after 10 minutes · For personal use only</p>
              <p>Respect copyright laws · Designed &amp; built by <span className="text-white/40 font-medium">Aashutosh Dahal</span></p>
              <p className="text-white/10 font-mono">v{__APP_VERSION__}</p>
            </div>
          </div>
        </div>
      </footer>

      {/* ── Mobile bottom nav bar ── */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-50 border-t border-white/[0.08]"
        style={{
          background: 'rgba(10,10,15,0.95)',
          backdropFilter: 'blur(20px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}>
        <div className="flex">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5 transition-colors"
                style={{ minHeight: 56 }}
              >
                <span className="relative" style={{ color: active ? '#a855f7' : 'rgba(255,255,255,0.35)' }}>
                  {t.icon}
                  {t.id === 'Playlist' && plConverting && (
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
                  )}
                </span>
                <span className="text-[10px] font-medium leading-none"
                  style={{ color: active ? '#a855f7' : 'rgba(255,255,255,0.35)' }}>
                  {t.label}
                </span>
                {active && (
                  <span className="absolute bottom-0 w-10 h-0.5 rounded-full"
                    style={{ background: 'linear-gradient(90deg,#a855f7,#ec4899)' }} />
                )}
              </button>
            );
          })}
        </div>
      </nav>

    </div>
  );
}
