import { useState } from 'react';

function toHMS(v) {
  if (!v) return '';
  const parts = v.split(':').map(Number);
  if (parts.length === 3) return parts.map((p) => String(p || 0).padStart(2, '0')).join(':');
  if (parts.length === 2) return ['00', ...parts.map((p) => String(p || 0).padStart(2, '0'))].join(':');
  return v;
}

function TimeInput({ label, value, placeholder, onChange, onBlur }) {
  return (
    <div className="flex-1">
      <p className="text-[11px] text-white/30 font-medium mb-1.5">{label}</p>
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onBlur && onBlur(e.target.value)}
        className="input-base font-mono text-xs py-2.5"
      />
    </div>
  );
}

export default function TrimOptions({ startTime, endTime, duration, onChange }) {
  const [enabled, setEnabled] = useState(false);

  function toggle() {
    const next = !enabled;
    setEnabled(next);
    if (!next) onChange({ startTime: '', endTime: '' });
  }

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        className="flex items-center gap-2.5 group"
      >
        <div className={`w-9 h-5 rounded-full transition-all duration-200 relative flex-shrink-0 ${
          enabled
            ? ''
            : 'border border-white/10'
        }`}
          style={enabled ? { background: 'linear-gradient(135deg,#a855f7,#ec4899)' } : { background: '#1e1e35' }}>
          <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all duration-200 ${
            enabled ? 'left-4.5' : 'left-0.5'
          }`}
            style={{ left: enabled ? 'calc(100% - 18px)' : '2px' }} />
        </div>
        <span className={`text-sm font-medium transition-colors ${enabled ? 'text-white' : 'text-white/40 group-hover:text-white/60'}`}>
          Trim clip
        </span>
        {!enabled && (
          <span className="text-[11px] text-white/20 font-normal">optional start / end time</span>
        )}
      </button>

      {enabled && (
        <div className="mt-3 flex flex-col sm:flex-row gap-3 animate-fade-up">
          <TimeInput
            label="Start time"
            value={startTime}
            placeholder="00:00:00"
            onChange={(v) => onChange({ startTime: v, endTime })}
            onBlur={(v) => onChange({ startTime: v ? toHMS(v) : '', endTime })}
          />
          <div className="hidden sm:flex items-end pb-2.5 text-white/20 font-light text-sm">→</div>
          <TimeInput
            label="End time"
            value={endTime}
            placeholder="leave blank = to end"
            onChange={(v) => onChange({ startTime, endTime: v })}
            onBlur={(v) => onChange({ startTime, endTime: v ? toHMS(v) : '' })}
          />
        </div>
      )}
    </div>
  );
}
