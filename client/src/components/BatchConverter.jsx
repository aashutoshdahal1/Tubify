import { useState, useRef } from 'react';
import FormatOptions from './FormatOptions.jsx';
import { isYouTubeUrl, addToHistory, formatFileSize } from '../utils.js';

const API = (import.meta.env.VITE_API_URL || '/api/download').replace(/\/$/, '');

const JOB_LABEL = {
  pending:    { text: 'Waiting',   cls: 'text-white/25' },
  converting: { text: '',          cls: 'text-violet-400' },
  done:       { text: 'Done',      cls: 'text-emerald-400' },
  error:      { text: 'Failed',    cls: 'text-red-400' },
};

function JobRow({ job, index }) {
  const jl = JOB_LABEL[job.status] || JOB_LABEL.pending;

  function download() {
    const objectUrl = URL.createObjectURL(job.result.blob);
    const a = document.createElement('a');
    a.href = objectUrl; a.download = job.result.filename; a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
  }

  return (
    <div className="p-3.5 border-b border-white/[0.04] last:border-0">
      <div className="flex items-center gap-3">
        {/* Index */}
        <span className="w-5 text-center text-xs font-mono text-white/20 flex-shrink-0">{index + 1}</span>

        {/* URL + name */}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-mono text-white/35 truncate">{job.url}</p>
          {job.status === 'done' && job.result && (
            <p className="text-xs text-white/50 mt-0.5 truncate">{job.result.filename}</p>
          )}
          {job.status === 'error' && (
            <p className="text-xs text-red-400/70 mt-0.5">{job.error}</p>
          )}
        </div>

        {/* Status + progress */}
        <div className="flex-shrink-0 flex items-center gap-2">
          {job.status === 'converting' ? (
            <div className="flex items-center gap-1.5">
              <svg className="animate-spin" width="12" height="12" viewBox="0 0 12 12" fill="none">
                <circle cx="6" cy="6" r="4.5" stroke="url(#sg)" strokeWidth="1.5" strokeDasharray="8 6" strokeLinecap="round"/>
                <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a855f7"/><stop offset="1" stopColor="#ec4899"/></linearGradient></defs>
              </svg>
              <span className="text-xs font-mono text-violet-400">{job.progress.toFixed(0)}%</span>
            </div>
          ) : (
            <span className={`text-xs font-medium ${jl.cls}`}>{jl.text}</span>
          )}

          {job.status === 'done' && job.result && (
            <button onClick={download}
              className="w-7 h-7 rounded-lg flex items-center justify-center bg-emerald-500/10 text-emerald-400
                         hover:bg-emerald-500/20 transition-colors">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M6 2v6M3.5 6L6 8.5 8.5 6M2 10h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Progress bar for active */}
      {job.status === 'converting' && (
        <div className="mt-2 ml-8 progress-track h-0.5">
          <div className="progress-fill h-0.5" style={{ width: `${job.progress}%` }} />
        </div>
      )}
    </div>
  );
}

export default function BatchConverter() {
  const [urlsText, setUrlsText] = useState('');
  const [format, setFormat] = useState('mp3');
  const [quality, setQuality] = useState('0');
  const [jobs, setJobs] = useState([]);
  const [running, setRunning] = useState(false);
  const abortedRef = useRef(false);

  const validUrls = urlsText
    .split('\n').map((l) => l.trim())
    .filter((l) => l && isYouTubeUrl(l));

  async function processOne(url, index) {
    const update = (patch) => setJobs((prev) => prev.map((j, i) => (i === index ? { ...j, ...patch } : j)));
    update({ status: 'converting', progress: 10 });
    try {
      // Step 1: server resolves audio URL via yt-dlp
      const res = await fetch(`${API}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, quality }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const { streamUrl, ext, mimeType, contentLength, filename: serverFilename } = await res.json();
      const finalExt = ext || 'm4a';
      const filename = serverFilename || `audio.${finalExt}`;
      update({ progress: 30 });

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
        update({ progress: total > 0 ? 30 + Math.round((received / total) * 65) : Math.min(90, 30 + received / 50000) });
      }
      const blob = new Blob(chunks, { type: mimeType || 'audio/mp4' });
      update({ status: 'done', progress: 100, result: { blob, filename, ext: finalExt, size: blob.size } });
      addToHistory({ url, format: finalExt, quality, filename, fileSize: blob.size });
    } catch (e) { update({ status: 'error', error: e.message }); }
  }

  async function handleRun() {
    if (!validUrls.length) return;
    abortedRef.current = false;
    setJobs(validUrls.map((url) => ({ url, status: 'pending', progress: 0, result: null, error: '' })));
    setRunning(true);
    for (let i = 0; i < validUrls.length; i++) {
      if (abortedRef.current) break;
      await processOne(validUrls[i], i);
    }
    setRunning(false);
  }

  const doneCount = jobs.filter((j) => j.status === 'done').length;

  return (
    <div className="space-y-5">
      <div className="glass-card p-5 space-y-4">
        <p className="text-xs font-semibold text-white/30 uppercase tracking-widest">URLs — one per line</p>
        <textarea
          placeholder={`https://www.youtube.com/watch?v=...\nhttps://youtu.be/...\nhttps://www.youtube.com/watch?v=...`}
          value={urlsText}
          onChange={(e) => setUrlsText(e.target.value)}
          disabled={running}
          rows={6}
          className="input-base font-mono text-xs resize-none disabled:opacity-50 leading-relaxed"
        />
        {validUrls.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-violet-500" />
            <p className="text-xs text-white/40">
              <span className="text-white/70 font-semibold">{validUrls.length}</span> valid YouTube URL{validUrls.length !== 1 ? 's' : ''} detected
            </p>
          </div>
        )}
      </div>

      <div className="glass-card p-5">
        <FormatOptions format={format} quality={quality} onFormatChange={setFormat} onQualityChange={setQuality} />
      </div>

      <div className="flex gap-3">
        {!running ? (
          <button onClick={handleRun} disabled={!validUrls.length}
            className="btn-brand flex-1 flex items-center justify-center gap-2 py-3">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 7h10M8 3l4 4-4 4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Convert {validUrls.length} URL{validUrls.length !== 1 ? 's' : ''} → .{format.toUpperCase()}
          </button>
        ) : (
          <button onClick={() => { abortedRef.current = true; setRunning(false); }}
            className="btn-ghost flex-1 border-red-500/20 text-red-400 hover:border-red-500/40 flex items-center justify-center gap-2 py-3">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <rect x="3" y="3" width="6" height="6" rx="1" fill="currentColor"/>
            </svg>
            Stop
          </button>
        )}
      </div>

      {/* Job list */}
      {jobs.length > 0 && (
        <div className="glass-card overflow-hidden animate-fade-up">
          <div className="px-4 py-3 border-b border-white/[0.05] flex items-center justify-between">
            <p className="text-xs font-semibold text-white/40">
              {doneCount}/{jobs.length} complete
            </p>
            {doneCount > 0 && (
              <p className="text-xs text-emerald-400">
                {formatFileSize(jobs.filter((j) => j.result?.size).reduce((a, j) => a + j.result.size, 0))} total
              </p>
            )}
          </div>
          <div className="divide-y divide-white/[0.03] max-h-[45vh] sm:max-h-96 overflow-y-auto custom-scroll">
            {jobs.map((job, i) => <JobRow key={i} job={job} index={i} />)}
          </div>
        </div>
      )}
    </div>
  );
}
