import { useState, useRef } from 'react';
import FormatOptions from './FormatOptions.jsx';
import { isYouTubeUrl, formatDuration, formatFileSize, addToHistory } from '../utils.js';

const API = (import.meta.env.VITE_API_URL || '/api/download').replace(/\/$/, '');

const TRACK_STATE = {
  pending:     { icon: '○', cls: 'text-white/20' },
  downloading: { icon: null, cls: 'text-violet-400' },
  done:        { icon: '✓', cls: 'text-emerald-400' },
  error:       { icon: '✕', cls: 'text-red-400' },
};

function TrackItem({ track, checked, status, progress, result, onToggle, converting, onDownload }) {
  const ts = TRACK_STATE[status] || TRACK_STATE.pending;
  return (
    <div className={`track-item ${checked ? 'checked' : ''}`}>
      {/* Checkbox */}
      {/* Checkbox — wrapped in 44×44 touch target */}
      <button
        onClick={() => !converting && onToggle()}
        disabled={converting}
        className="flex-shrink-0 flex items-center justify-center"
        style={{ minWidth: 36, minHeight: 36 }}
      >
        <div
          className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
            checked ? 'border-transparent' : 'border-white/20 bg-transparent'
          }`}
          style={checked ? { background: 'linear-gradient(135deg,#a855f7,#ec4899)', borderColor: 'transparent' } : {}}
        >
          {checked && (
            <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
              <path d="M1.5 4.5L3.5 6.5L7.5 2.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          )}
        </div>
      </button>

      {/* Thumbnail */}
      {track.thumbnail && (
        <img src={track.thumbnail} alt="" className="w-11 h-8 object-cover rounded-lg flex-shrink-0" />
      )}

      {/* Info + progress */}
      <div className="flex-1 min-w-0">
        <p className="text-sm truncate font-medium">{track.title}</p>
        {track.uploader && <p className="text-xs text-white/35 mt-0.5">{track.uploader}</p>}
        {status === 'downloading' && (
          <div className="mt-1.5 progress-track h-1">
            <div className="progress-fill h-1" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>

      {/* Duration — hidden on mobile to save space */}
      {track.duration && status === 'pending' && (
        <span className="hidden sm:inline text-[11px] font-mono text-white/20 flex-shrink-0">{formatDuration(track.duration)}</span>
      )}

      {/* Status indicator */}
      <div className={`text-sm flex-shrink-0 ${ts.cls}`}>
        {status === 'downloading' ? (
          <svg className="animate-spin" width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" strokeDasharray="10 6" strokeLinecap="round"/>
          </svg>
        ) : ts.icon}
      </div>

      {/* Download button */}
      {result && (
        <button
          onClick={onDownload}
          className="rounded-lg flex items-center justify-center bg-emerald-500/10 text-emerald-400
                     hover:bg-emerald-500/20 transition-colors flex-shrink-0"
          style={{ minWidth: 36, minHeight: 36 }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M6 2v6M3.5 6L6 8.5 8.5 6M2 10h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      )}
    </div>
  );
}

export default function PlaylistConverter() {
  const [url, setUrl] = useState('');
  const [tracks, setTracks] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [format, setFormat] = useState('mp3');
  const [quality, setQuality] = useState('0');
  const [trackStatus, setTrackStatus] = useState({});
  const [trackProgress, setTrackProgress] = useState({});
  const [trackResult, setTrackResult] = useState({});
  const [converting, setConverting] = useState(false);
  const [done, setDone] = useState(false);
  const abortRef = useRef(null);

  async function fetchPlaylist() {
    if (!url || !isYouTubeUrl(url)) { setLoadError('Please enter a valid YouTube playlist URL'); return; }
    setLoadError(''); setTracks([]); setSelected(new Set()); setTrackStatus({}); setTrackProgress({}); setTrackResult({}); setDone(false);
    setLoading(true);
    try {
      const res = await fetch(`${API}/playlist-info?url=${encodeURIComponent(url)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch playlist');
      setTracks(data.tracks);
      setSelected(new Set(data.tracks.map((_, i) => i)));
      const st = {};
      data.tracks.forEach((_, i) => (st[i] = 'pending'));
      setTrackStatus(st);
    } catch (e) { setLoadError(e.message); }
    finally { setLoading(false); }
  }

  function toggleTrack(i) {
    setSelected((prev) => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });
  }

  async function handleConvert() {
    const selectedTracks = tracks.filter((_, i) => selected.has(i));
    if (!selectedTracks.length) return;
    setConverting(true); setDone(false);
    abortRef.current = { aborted: false };

    for (let si = 0; si < selectedTracks.length; si++) {
      if (abortRef.current.aborted) break;
      const track = selectedTracks[si];
      const origIdx = tracks.indexOf(track);

      setTrackStatus((s) => ({ ...s, [origIdx]: 'downloading' }));
      setTrackProgress((p) => ({ ...p, [origIdx]: 0 }));

      try {
        // Step 1: resolve audio URL via server
        const res = await fetch(`${API}/convert`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: track.url, quality }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
          throw new Error(err.error || `HTTP ${res.status}`);
        }
        const { streamUrl, ext, mimeType, contentLength, filename: serverFilename } = await res.json();
        const finalExt = ext || 'm4a';
        const filename = serverFilename || `${(track.title || 'audio').replace(/[^\w\s-]/g, '').trim()}.${finalExt}`;

        setTrackProgress((p) => ({ ...p, [origIdx]: 20 }));

        // Step 2: browser fetches from YouTube CDN directly
        const audioRes = await fetch(streamUrl);
        if (!audioRes.ok) throw new Error(`Stream fetch failed: HTTP ${audioRes.status}`);
        const total = contentLength || parseInt(audioRes.headers.get('Content-Length') || '0', 10);
        const reader = audioRes.body.getReader();
        const chunks = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          const pct = total > 0 ? 20 + Math.round((received / total) * 78) : Math.min(90, received / 50000);
          setTrackProgress((p) => ({ ...p, [origIdx]: pct }));
        }

        const blob = new Blob(chunks, { type: mimeType || 'audio/mp4' });

        setTrackStatus((s) => ({ ...s, [origIdx]: 'done' }));
        setTrackProgress((p) => ({ ...p, [origIdx]: 100 }));
        setTrackResult((r) => ({ ...r, [origIdx]: { blob, filename, ext: finalExt, size: blob.size } }));
        addToHistory({ url: track.url, title: track.title, uploader: track.uploader, thumbnail: track.thumbnail, format: finalExt, quality, filename, fileSize: blob.size });
      } catch (e) {
        setTrackStatus((s) => ({ ...s, [origIdx]: 'error' }));
      }
    }

    setDone(true);
    setConverting(false);
  }

  function downloadFile(r) {
    const objectUrl = URL.createObjectURL(r.blob);
    const a = document.createElement('a'); a.href = objectUrl; a.download = r.filename; a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
  }

  function downloadAll() {
    Object.values(trackResult).filter(Boolean).forEach((r, i) => setTimeout(() => downloadFile(r), i * 300));
  }

  const doneCount = Object.values(trackStatus).filter((s) => s === 'done').length;
  const totalSelected = selected.size;

  return (
    <div className="space-y-5">
      {/* URL input */}
      <div className="glass-card p-5 space-y-3">
        <p className="text-xs font-semibold text-white/30 uppercase tracking-widest">Playlist URL</p>
        <div className="flex gap-2">
          <input
            type="url"
            placeholder="https://www.youtube.com/playlist?list=…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchPlaylist()}
            className="input-base flex-1"
          />
          <button onClick={fetchPlaylist} disabled={!url || loading}
            className="btn-brand px-4 flex items-center gap-2 flex-shrink-0 whitespace-nowrap">
            {loading ? (
              <svg className="animate-spin" width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="5" stroke="white" strokeWidth="2" strokeDasharray="8 12" strokeLinecap="round"/>
              </svg>
            ) : 'Load'}
          </button>
        </div>
        {loadError && <p className="text-xs text-red-400">{loadError}</p>}
      </div>

      {tracks.length > 0 && (
        <>
          {/* Format options */}
          <div className="glass-card p-5">
            <FormatOptions format={format} quality={quality} onFormatChange={setFormat} onQualityChange={setQuality} />
          </div>

          {/* Track list header */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-3">
              <button
                onClick={() => selected.size === tracks.length ? setSelected(new Set()) : setSelected(new Set(tracks.map((_, i) => i)))}
                disabled={converting}
                className="text-xs text-white/40 hover:text-white/70 transition-colors font-medium"
              >
                {selected.size === tracks.length ? 'Deselect all' : 'Select all'}
              </button>
              <span className="text-xs text-white/20">{selected.size} / {tracks.length} tracks</span>
            </div>

            {done && doneCount > 0 && (
              <button onClick={downloadAll}
                className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M6 1v7M3 6l3 2.5L9 6M1.5 10.5h9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                Download all ({doneCount})
              </button>
            )}
          </div>

          {/* Track list */}
          <div className="glass-card overflow-hidden">
            <div className="divide-y divide-white/[0.04] max-h-[45vh] sm:max-h-[420px] overflow-y-auto custom-scroll">
              {tracks.map((track, i) => (
                <TrackItem
                  key={track.id || i}
                  track={track}
                  checked={selected.has(i)}
                  status={trackStatus[i] || 'pending'}
                  progress={trackProgress[i] || 0}
                  result={trackResult[i]}
                  onToggle={() => toggleTrack(i)}
                  converting={converting}
                  onDownload={() => downloadFile(trackResult[i])}
                />
              ))}
            </div>
          </div>

          {/* Convert button */}
          {!done ? (
            <button
              onClick={converting ? () => { if (abortRef.current) abortRef.current.aborted = true; setConverting(false); } : handleConvert}
              disabled={!converting && !selected.size}
              className={converting
                ? 'w-full py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 btn-ghost border-red-500/20 text-red-400 hover:border-red-500/40'
                : 'btn-brand w-full flex items-center justify-center gap-2 py-3'}
            >
              {converting ? (
                <>
                  <svg className="animate-spin" width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" strokeDasharray="10 6"/>
                  </svg>
                  Converting… ({doneCount}/{totalSelected})
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M2 7h10M8 3l4 4-4 4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Convert {selected.size} track{selected.size !== 1 ? 's' : ''} → .{format.toUpperCase()}
                </>
              )}
            </button>
          ) : (
            <div className="result-card p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-emerald-500/15 flex items-center justify-center">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M2.5 6l2.5 2.5 5-5" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <p className="text-sm font-semibold text-emerald-400">{doneCount} tracks ready</p>
              </div>
              <button onClick={() => { setDone(false); setTracks([]); setUrl(''); }}
                className="text-xs text-white/30 hover:text-white/60 transition-colors">New playlist</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
