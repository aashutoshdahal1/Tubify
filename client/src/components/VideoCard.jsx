import { formatDuration } from '../utils.js';

export default function VideoCard({ info, extra, compact = false }) {
  if (!info) return null;

  if (compact) {
    return (
      <div className="flex items-center gap-3">
        {info.thumbnail && (
          <img src={info.thumbnail} alt="" className="w-12 h-8 object-cover rounded-lg flex-shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate">{info.title}</p>
          <p className="text-xs text-white/40">{info.uploader}</p>
        </div>
        {extra}
      </div>
    );
  }

  return (
    <div className="glass-card p-4 flex gap-4 animate-fade-up">
      {/* Thumbnail */}
      {info.thumbnail && (
        <div className="flex-shrink-0 relative">
          <img
            src={info.thumbnail}
            alt="thumbnail"
            className="w-20 sm:w-28 h-[56px] sm:h-[72px] object-cover rounded-xl"
          />
          {info.duration && (
            <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] font-mono px-1 py-0.5 rounded font-medium">
              {formatDuration(info.duration)}
            </span>
          )}
        </div>
      )}

      {/* Meta */}
      <div className="flex-1 min-w-0 py-0.5">
        <p className="font-semibold text-sm leading-snug line-clamp-2 text-white">{info.title}</p>
        <p className="text-xs text-white/45 mt-1">{info.uploader}</p>

        <div className="flex flex-wrap items-center gap-3 mt-2.5">
          {info.viewCount && (
            <span className="badge text-white/35">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <circle cx="5" cy="4" r="2" stroke="currentColor" strokeWidth="1.2"/>
                <path d="M1 8.5c0-2 1.8-3 4-3s4 1 4 3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
              </svg>
              {Number(info.viewCount).toLocaleString()}
            </span>
          )}
          {extra}
        </div>
      </div>
    </div>
  );
}
