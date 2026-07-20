import { useState, useEffect, useRef } from 'react';
import FormatOptions from './FormatOptions.jsx';
import TrimOptions from './TrimOptions.jsx';
import ProgressBar from './ProgressBar.jsx';
import VideoCard from './VideoCard.jsx';
import { isYouTubeUrl, isPlaylistUrl, estimateSize, addToHistory, formatFileSize } from '../utils.js';

const API = '/api/download';

function PasteButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/40 hover:text-white/70
                 border border-white/[0.07] hover:border-white/20 transition-all duration-150"
      style={{ backgroundColor: '#16162a' }}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <rect x="1" y="3" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.2"/>
        <path d="M4 3V2a1 1 0 011-1h4a1 1 0 011 1v6a1 1 0 01-1 1H8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
      </svg>
      Paste
    </button>
  );
}

function UrlInput({ url, onChange, onFetch, onPaste, loading }) {
  const inputRef = useRef(null);

  async function handlePasteBtn() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onChange(text);
        if (isYouTubeUrl(text)) onFetch(text);
      }
    } catch {
      inputRef.current?.focus();
    }
  }

  return (
    <div className="relative flex items-center">
      <div className="absolute left-4 text-white/25 pointer-events-none">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M8 1.5C4.41 1.5 1.5 4.41 1.5 8S4.41 14.5 8 14.5 14.5 11.59 14.5 8 11.59 1.5 8 1.5Z"
            stroke="currentColor" strokeWidth="1.4"/>
          <path d="M5.5 8C5.5 8 6 5.5 8 5.5s2.5 1.5 2.5 2.5-2.5 2.5-2.5 2.5" stroke="currentColor"
            strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      </div>
      <input
        ref={inputRef}
        type="url"
        value={url}
        onChange={(e) => onChange(e.target.value)}
        onPaste={(e) => {
          const t = e.clipboardData?.getData('text')?.trim();
          if (t && isYouTubeUrl(t)) {
            e.preventDefault();
            onChange(t);
            onFetch(t);
          }
        }}
        onKeyDown={(e) => e.key === 'Enter' && onFetch()}
        placeholder="Paste a YouTube link…"
        className="input-base pl-10 pr-[90px]"
      />
      {/* Right slot */}
      <div className="absolute right-2 flex items-center gap-1.5">
        {url ? (
          <button
            onClick={() => onChange('')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-white/30 hover:text-white/70
                       hover:bg-white/10 transition-colors text-xs"
          >
            ✕
          </button>
        ) : (
          <PasteButton onClick={handlePasteBtn} />
        )}
        <button
          onClick={() => onFetch()}
          disabled={!url || loading}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all duration-150
                     disabled:opacity-30 disabled:cursor-not-allowed"
          style={{ background: 'linear-gradient(135deg,#a855f7,#ec4899)', opacity: (!url || loading) ? 0.4 : 1 }}
        >
          {loading ? (
            <svg className="animate-spin" width="14" height="14" viewBox="0 0 14 14" fill="none">
              <circle cx="7" cy="7" r="5" stroke="white" strokeWidth="2" strokeDasharray="8 12" strokeLinecap="round"/>
            </svg>
          ) : 'Fetch'}
        </button>
      </div>
    </div>
  );
}

export default function SingleConverter({ prefillUrl, onClearPrefill }) {
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState(null);
  const [infoLoading, setInfoLoading] = useState(false);
  const [infoError, setInfoError] = useState('');
  const [format, setFormat] = useState('mp3');
  const [quality, setQuality] = useState('0');
  const [trim, setTrim] = useState({ startTime: '', endTime: '' });
  const [status, setStatus] = useState('idle');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  useEffect(() => {
    if (prefillUrl) { setUrl(prefillUrl); onClearPrefill(); fetchInfo(prefillUrl); }
  }, [prefillUrl]);

  async function fetchInfo(targetUrl) {
    const u = (targetUrl || url).trim();
    if (!u || !isYouTubeUrl(u)) { setInfoError('Please enter a valid YouTube URL'); return; }
    setInfoError(''); setInfo(null); setResult(null); setError(''); setStatus('idle'); setProgress(0);
    setInfoLoading(true);
    try {
      const res = await fetch(`${API}/info?url=${encodeURIComponent(u)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch info');
      setInfo(data);
    } catch (e) { setInfoError(e.message); }
    finally { setInfoLoading(false); }
  }

  async function handleConvert() {
    if (!url || !isYouTubeUrl(url)) return;
    setStatus('converting'); setProgress(0); setResult(null); setError('');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch(`${API}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), format, quality, startTime: trim.startTime, endTime: trim.endTime, title: info?.title, artist: info?.uploader }),
        signal: controller.signal,
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n'); buffer = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          try {
            const evt = JSON.parse(line.slice(5).trim());
            if (evt.type === 'progress') setProgress(evt.percent);
            if (evt.type === 'done') {
              setResult(evt); setStatus('done'); setProgress(100);
              addToHistory({ url: url.trim(), title: info?.title || url, uploader: info?.uploader || '', thumbnail: info?.thumbnail || '', format, quality, fileUrl: evt.fileUrl, filename: evt.filename, fileSize: evt.fileSize });
            }
            if (evt.type === 'error') { setError(evt.error); setStatus('error'); }
          } catch (_) {}
        }
      }
    } catch (e) {
      if (e.name !== 'AbortError') { setError(e.message); setStatus('error'); }
      else setStatus('idle');
    }
  }

  function handleCancel() { abortRef.current?.abort(); setStatus('idle'); setProgress(0); }

  function handleDownload() {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.fileUrl; a.download = result.filename; a.click();
  }

  function handleShareUrl() {
    const shareUrl = `${window.location.origin}/?url=${encodeURIComponent(url)}`;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      // show toast via native — keep it simple
      const el = document.createElement('div');
      el.textContent = 'Share link copied!';
      el.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#a855f7;color:white;padding:8px 16px;border-radius:8px;font-size:13px;font-weight:500;z-index:9999;animation:fadeUp .3s ease-out';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 2500);
    });
  }

  const isPlaylist = isPlaylistUrl(url);
  const estSize = info?.duration ? estimateSize(info.duration, quality, format) : null;
  const progressLabel = progress < 20 ? 'Fetching audio stream…' : progress < 70 ? 'Encoding audio…' : progress < 95 ? 'Embedding metadata…' : 'Finalizing…';

  return (
    <div className="space-y-5">

      {/* URL input card */}
      <div className="glass-card p-5 space-y-4">
        <div>
          <p className="text-xs font-semibold text-white/30 uppercase tracking-widest mb-3">YouTube URL</p>
          <UrlInput
            url={url}
            onChange={(v) => { setUrl(v); if (!v) { setInfo(null); setInfoError(''); }}}
            onFetch={fetchInfo}
            loading={infoLoading}
          />
          {infoError && (
            <p className="mt-2 text-xs text-red-400 flex items-center gap-1.5">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2"/>
                <path d="M6 3.5v3M6 8h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
              {infoError}
            </p>
          )}
          {isPlaylist && !info && (
            <p className="mt-2 text-xs text-amber-400/80 flex items-center gap-1.5">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M6 1.5L10.5 9.5H1.5L6 1.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
                <path d="M6 5v2M6 8.5h.01" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
              </svg>
              Playlist URL detected — use the <strong className="font-semibold">Playlist tab</strong> for full download
            </p>
          )}
        </div>

        {/* Skeleton while loading */}
        {infoLoading && (
          <div className="flex gap-4 animate-pulse">
            <div className="skeleton w-28 h-[72px] flex-shrink-0" />
            <div className="flex-1 space-y-2 py-1">
              <div className="skeleton h-3.5 w-4/5 rounded" />
              <div className="skeleton h-3 w-1/2 rounded" />
              <div className="skeleton h-2.5 w-1/4 rounded mt-3" />
            </div>
          </div>
        )}

        {/* Video info */}
        {info && !infoLoading && (
          <VideoCard
            info={info}
            extra={estSize ? (
              <span className="badge border"
                style={{ background: 'rgba(88,28,135,0.3)', color: '#c084fc', borderColor: 'rgba(168,85,247,0.15)' }}>
                <svg width="9" height="9" viewBox="0 0 9 9" fill="currentColor">
                  <rect x="1" y="1" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2"/>
                  <path d="M3 4.5L4 5.5L6 3.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {estSize}
              </span>
            ) : null}
          />
        )}
      </div>

      {/* Options card */}
      {info && (
        <div className="glass-card p-5 space-y-5 animate-fade-up">
          <FormatOptions format={format} quality={quality} onFormatChange={setFormat} onQualityChange={setQuality} />
          <div className="h-px bg-white/[0.05]" />
          <TrimOptions startTime={trim.startTime} endTime={trim.endTime} duration={info.duration} onChange={setTrim} />
        </div>
      )}

      {/* Convert / Cancel button */}
      {info && (
        <div className="flex gap-3 animate-fade-up">
          {status !== 'converting' ? (
            <button onClick={handleConvert} className="btn-brand flex-1 flex items-center justify-center gap-2">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="6" stroke="white" strokeWidth="1.5" opacity=".5"/>
                <path d="M5 4.5L10 7 5 9.5V4.5Z" fill="white"/>
              </svg>
              <span>Convert to .{format.toUpperCase()}</span>
            </button>
          ) : (
            <button onClick={handleCancel}
              className="btn-ghost flex-1 flex items-center justify-center gap-2 border-red-500/20 text-red-400 hover:border-red-500/40">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
              Cancel
            </button>
          )}
          <button onClick={handleShareUrl} className="btn-ghost px-3 py-3 min-h-[44px] min-w-[44px]" title="Copy shareable link">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <circle cx="12" cy="4" r="2" stroke="currentColor" strokeWidth="1.4"/>
              <circle cx="4" cy="8" r="2" stroke="currentColor" strokeWidth="1.4"/>
              <circle cx="12" cy="12" r="2" stroke="currentColor" strokeWidth="1.4"/>
              <path d="M6 7l4-2M6 9l4 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
          </button>
        </div>
      )}

      {/* Progress */}
      {status === 'converting' && (
        <div className="glass-card p-4 animate-fade-up">
          <ProgressBar percent={progress} label="Converting" subLabel={progressLabel} />
        </div>
      )}

      {/* Error */}
      {status === 'error' && (
        <div className="error-card animate-fade-up">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-red-500/15 flex items-center justify-center flex-shrink-0 mt-0.5">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="7" cy="7" r="5.5" stroke="#f87171" strokeWidth="1.5"/>
                <path d="M7 4v3.5M7 9.5h.01" stroke="#f87171" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-red-400">Conversion failed</p>
              <p className="text-xs text-red-300/70 mt-0.5">{error}</p>
            </div>
          </div>
          <button onClick={() => setStatus('idle')}
            className="mt-3 text-xs text-white/40 hover:text-white/70 transition-colors">
            ← Try again
          </button>
        </div>
      )}

      {/* Success */}
      {status === 'done' && result && (
        <div className="result-card animate-fade-up">
          <div className="px-5 pt-5 pb-4">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-full bg-emerald-500/15 flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <circle cx="7" cy="7" r="5.5" stroke="#34d399" strokeWidth="1.5"/>
                  <path d="M4.5 7l1.5 1.5 3-3" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-emerald-400">Ready to download</p>
                <p className="text-xs text-white/30 font-mono mt-0.5">
                  {result.filename}
                  {result.fileSize ? ` · ${formatFileSize(result.fileSize)}` : ''}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <button onClick={handleDownload}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm
                           text-emerald-950 transition-all duration-150 hover:opacity-90 active:scale-[0.98]"
                style={{ background: 'linear-gradient(135deg,#34d399,#10b981)' }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M7 2v7M4 7l3 3 3-3M2 11h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                Download .{format.toUpperCase()}
              </button>
              <button onClick={() => { setStatus('idle'); setResult(null); setInfo(null); setUrl(''); }}
                className="btn-ghost px-4">
                New
              </button>
            </div>
          </div>
          <div className="px-5 pb-3 border-t border-white/[0.04] pt-3">
            <p className="text-[11px] text-white/20 flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <circle cx="5" cy="5" r="4" stroke="currentColor" strokeWidth="1.2"/>
                <path d="M5 3v2.5M5 7h.01" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
              </svg>
              File will be automatically deleted from the server in ~10 minutes
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
