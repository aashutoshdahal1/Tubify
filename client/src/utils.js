export function formatDuration(seconds) {
  if (!seconds) return '--:--';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Rough estimate: bitrate (kbps) × duration (s) / 8 / 1024 = KB
export function estimateSize(durationSec, qualityIndex, format) {
  const bitrateMap = { '0': 320, '3': 192, '5': 128, '9': 96 };
  const kbps = bitrateMap[String(qualityIndex)] || 192;
  if (format === 'flac') return `~${((durationSec * 800) / 8 / 1024).toFixed(1)} MB`;
  if (format === 'wav') return `~${((durationSec * 1411) / 8 / 1024).toFixed(1)} MB`;
  const kb = (durationSec * kbps) / 8;
  if (kb > 1024) return `~${(kb / 1024).toFixed(1)} MB`;
  return `~${kb.toFixed(0)} KB`;
}

export function isYouTubeUrl(url) {
  try {
    const u = new URL(url);
    return /youtube\.com|youtu\.be/.test(u.hostname);
  } catch {
    return false;
  }
}

export function isPlaylistUrl(url) {
  return url.includes('?list=') || url.includes('&list=') || url.includes('/playlist');
}

const HISTORY_KEY = 'yt2mp3_history';

export function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

export function addToHistory(entry) {
  const history = getHistory();
  const next = [{ ...entry, ts: Date.now() }, ...history].slice(0, 50);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

export function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}
