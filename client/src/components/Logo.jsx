export default function Logo({ size = 'md', className = '' }) {
  const sizes = {
    sm: { wrap: 28, icon: 13, textMain: 'text-base', textSub: 'text-[10px]' },
    md: { wrap: 38, icon: 18, textMain: 'text-xl',   textSub: 'text-[11px]' },
    lg: { wrap: 52, icon: 26, textMain: 'text-2xl',  textSub: 'text-xs' },
  };
  const s = sizes[size] || sizes.md;

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {/* Icon mark */}
      <div
        className="flex-shrink-0 rounded-xl flex items-center justify-center relative"
        style={{
          width: s.wrap,
          height: s.wrap,
          background: 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)',
          boxShadow: '0 4px 16px rgba(168,85,247,0.4)',
        }}
      >
        <svg width={s.icon} height={s.icon} viewBox="0 0 18 18" fill="none">
          <path d="M5 3.5L14.5 9 5 14.5V3.5Z" fill="white" />
        </svg>
        <div className="absolute bottom-1 right-1 flex gap-[2px] items-end">
          <span style={{ width: 2, height: 4, borderRadius: 1, background: 'rgba(255,255,255,0.7)' }} />
          <span style={{ width: 2, height: 6, borderRadius: 1, background: 'rgba(255,255,255,0.9)' }} />
          <span style={{ width: 2, height: 3, borderRadius: 1, background: 'rgba(255,255,255,0.6)' }} />
        </div>
      </div>

      {/* Wordmark */}
      <div>
        <div className={`${s.textMain} font-extrabold leading-none tracking-tight`}>
          <span className="text-gradient">Tubify</span>
        </div>
        <div className={`${s.textSub} mt-0.5 leading-none font-medium`} style={{ color: 'rgba(255,255,255,0.3)' }}>
          by Aashutosh Dahal
        </div>
      </div>
    </div>
  );
}
