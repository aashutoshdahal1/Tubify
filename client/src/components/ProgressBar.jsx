export default function ProgressBar({ percent, label, subLabel, size = 'md' }) {
  const h = size === 'sm' ? 'h-1' : 'h-1.5';
  return (
    <div className="w-full animate-fade-up">
      {(label || subLabel) && (
        <div className="flex justify-between items-center mb-2">
          <span className="text-xs font-medium text-white/60">{label}</span>
          <span className="text-xs text-white/35 font-mono">{percent.toFixed(1)}%</span>
        </div>
      )}
      <div className={`progress-track ${h}`}>
        <div
          className={`progress-fill ${h}`}
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </div>
      {subLabel && (
        <p className="text-[11px] text-white/30 mt-1.5">{subLabel}</p>
      )}
    </div>
  );
}
