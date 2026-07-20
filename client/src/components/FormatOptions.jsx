const FORMATS = [
  { id: 'mp3',  label: 'MP3',  desc: 'Universal' },
  { id: 'm4a',  label: 'M4A',  desc: 'Apple' },
  { id: 'flac', label: 'FLAC', desc: 'Lossless' },
  { id: 'wav',  label: 'WAV',  desc: 'Studio' },
  { id: 'ogg',  label: 'OGG',  desc: 'Open' },
];

const QUALITIES = [
  { value: '0', label: 'Best',    kbps: 'VBR ~320', color: 'text-violet-400' },
  { value: '3', label: 'High',    kbps: '192 kbps', color: 'text-emerald-400' },
  { value: '5', label: 'Medium',  kbps: '128 kbps', color: 'text-yellow-400' },
  { value: '9', label: 'Economy', kbps: '96 kbps',  color: 'text-orange-400' },
];

const LOSSLESS = ['flac', 'wav'];

export default function FormatOptions({ format, quality, onFormatChange, onQualityChange }) {
  const isLossless = LOSSLESS.includes(format);

  return (
    <div className="space-y-4">
      {/* Format row */}
      <div>
        <p className="text-[11px] font-semibold text-white/30 uppercase tracking-widest mb-2.5">Format</p>
        <div className="flex flex-wrap gap-2">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              onClick={() => onFormatChange(f.id)}
              className={`format-pill ${format === f.id ? 'selected' : ''}`}
            >
              <span>{f.label}</span>
              <span className={`ml-1 font-sans font-normal ${format === f.id ? 'opacity-70' : 'opacity-40'}`}>
                {f.desc}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Quality — only for lossy */}
      {!isLossless && (
        <div>
          <p className="text-[11px] font-semibold text-white/30 uppercase tracking-widest mb-2.5">Quality</p>
          <div className="flex flex-wrap gap-2">
            {QUALITIES.map((q) => {
              const active = quality === q.value;
              return (
                <button
                  key={q.value}
                  onClick={() => onQualityChange(q.value)}
                  className={`flex flex-col items-start px-3 py-2 rounded-xl border text-xs font-medium transition-all duration-150 ${
                    active
                      ? 'border-violet-500/40 text-white'
                      : 'border-white/[0.06] text-white/50 hover:text-white/80 hover:border-white/15'
                  }`}
                  style={active
                    ? { backgroundColor: '#252542', boxShadow: '0 0 15px rgba(168,85,247,0.15)' }
                    : { backgroundColor: '#16162a' }
                  }
                >
                  <span>{q.label}</span>
                  <span className={`font-mono text-[10px] mt-0.5 ${active ? q.color : 'text-white/30'}`}>
                    {q.kbps}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isLossless && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl"
          style={{ background: 'rgba(88,28,135,0.2)', border: '1px solid rgba(168,85,247,0.15)' }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="flex-shrink-0" style={{ color: '#a855f7' }}>
            <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M5 7l1.5 1.5L9 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <p className="text-xs" style={{ color: '#c084fc' }}>
            {format.toUpperCase()} is lossless — full original quality, larger file size
          </p>
        </div>
      )}
    </div>
  );
}
