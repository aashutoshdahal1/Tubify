import FormatOptions from './FormatOptions.jsx';
import { formatDuration } from '../utils.js';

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

      {track.thumbnail && (
        <img src={track.thumbnail} alt="" className="w-11 h-8 object-cover rounded-lg flex-shrink-0" />
      )}

      <div className="flex-1 min-w-0">
        <p className="text-sm truncate font-medium">{track.title}</p>
        {track.uploader && <p className="text-xs text-white/35 mt-0.5">{track.uploader}</p>}
        {status === 'downloading' && (
          <div className="mt-1.5 progress-track h-1">
            <div className="progress-fill h-1" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>

      {track.duration && status === 'pending' && (
        <span className="hidden sm:inline text-[11px] font-mono text-white/20 flex-shrink-0">{formatDuration(track.duration)}</span>
      )}

      <div className={`text-sm flex-shrink-0 ${ts.cls}`}>
        {status === 'downloading' ? (
          <svg className="animate-spin" width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" strokeDasharray="10 6" strokeLinecap="round"/>
          </svg>
        ) : ts.icon}
      </div>

      {result && (
        <button
          type="button"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDownload(); }}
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

export default function PlaylistConverter({
  url, setUrl,
  tracks, selected, setSelected,
  loading, loadError,
  format, setFormat, quality, setQuality,
  trackStatus, trackProgress, trackResult,
  converting, done, setDone,
  onFetchPlaylist, onConvert, onAbort, onReset, onDownloadFile,
}) {
  function toggleTrack(i) {
    setSelected((prev) => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });
  }

  function downloadAll() {
    Object.values(trackResult).filter(Boolean).forEach((r, i) => setTimeout(() => onDownloadFile(r), i * 300));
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
            onKeyDown={(e) => e.key === 'Enter' && onFetchPlaylist(url)}
            className="input-base flex-1"
          />
          <button onClick={() => onFetchPlaylist(url)} disabled={!url || loading}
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
                  onDownload={() => onDownloadFile(trackResult[i])}
                />
              ))}
            </div>
          </div>

          {/* Convert button */}
          {!done ? (
            <button
              onClick={converting ? onAbort : onConvert}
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
              <button onClick={onReset}
                className="text-xs text-white/30 hover:text-white/60 transition-colors">New playlist</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
