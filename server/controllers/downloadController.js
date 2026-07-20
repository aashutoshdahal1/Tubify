const { spawn } = require('child_process');

// ─── helpers ────────────────────────────────────────────────────────────────

function isYouTubeUrl(url) {
  try {
    const u = new URL(url);
    return /youtube\.com|youtu\.be/.test(u.hostname);
  } catch {
    return false;
  }
}

function runYtDlp(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('yt-dlp', args);
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => (stdout += d.toString()));
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    proc.on('close', (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(stderr || `yt-dlp exited with code ${code}`));
    });
  });
}

// ─── GET /info ───────────────────────────────────────────────────────────────

async function getInfo(req, res) {
  const { url } = req.query;
  if (!url || !isYouTubeUrl(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  try {
    const raw = await runYtDlp([
      '--dump-json',
      '--no-playlist',
      '--no-warnings',
      url,
    ]);
    const data = JSON.parse(raw);
    const isPlaylist =
      url.includes('?list=') || url.includes('/playlist') || url.includes('&list=');

    res.json({
      id: data.id,
      title: data.title,
      uploader: data.uploader || data.channel,
      duration: data.duration,
      thumbnail: data.thumbnail,
      description: (data.description || '').slice(0, 300),
      viewCount: data.view_count,
      uploadDate: data.upload_date,
      isPlaylist,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// ─── GET /playlist-info ───────────────────────────────────────────────────────

async function getPlaylistInfo(req, res) {
  const { url } = req.query;
  if (!url || !isYouTubeUrl(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  try {
    const raw = await runYtDlp([
      '--dump-json',
      '--flat-playlist',
      '--yes-playlist',
      '--no-warnings',
      url,
    ]);
    const tracks = raw
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        try {
          const d = JSON.parse(line);
          return {
            id: d.id,
            title: d.title,
            uploader: d.uploader || d.channel || '',
            duration: d.duration,
            thumbnail: d.thumbnail || `https://i.ytimg.com/vi/${d.id}/mqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${d.id}`,
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    res.json({ tracks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// ─── GET /search ─────────────────────────────────────────────────────────────

async function searchYouTube(req, res) {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Missing query' });

  try {
    const raw = await runYtDlp([
      `ytsearch10:${q}`,
      '--dump-json',
      '--flat-playlist',
      '--no-warnings',
    ]);
    const results = raw
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        try {
          const d = JSON.parse(line);
          return {
            id: d.id,
            title: d.title,
            uploader: d.uploader || d.channel || '',
            duration: d.duration,
            thumbnail: d.thumbnail || `https://i.ytimg.com/vi/${d.id}/mqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${d.id}`,
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// ─── POST /convert ────────────────────────────────────────────────────────────
// Returns JSON { streamUrl, ext, mimeType, contentLength, filename }
// Browser fetches streamUrl directly from YouTube CDN — no proxying needed.

const MIME_MAP = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  webm: 'audio/webm',
};

const QUALITY_ARG = { '0': '0', '3': '3', '5': '5', '9': '9' };

async function convertAndDownload(req, res) {
  const { url, format = 'mp3', quality = '0', title } = req.body;

  if (!url || !isYouTubeUrl(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  const safeFormat = Object.keys(MIME_MAP).includes(format) ? format : 'mp3';
  const safeQuality = QUALITY_ARG[String(quality)] || '0';
  const mimeType = MIME_MAP[safeFormat];

  try {
    // Get title first if not provided
    let safeTitle = (title || '').replace(/[^\w\s\-]/g, '').trim().slice(0, 80);
    if (!safeTitle) {
      const infoRaw = await runYtDlp(['--dump-single-json', '--no-playlist', '--no-warnings', '--skip-download', url]);
      const info = JSON.parse(infoRaw);
      safeTitle = (info.title || 'audio').replace(/[^\w\s\-]/g, '').trim().slice(0, 80) || 'audio';
    }

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.${safeFormat}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');

    // yt-dlp pipes converted audio to stdout → stream directly to browser
    const args = [
      '--no-playlist',
      '--no-warnings',
      '-f', 'bestaudio/best',
      '-x',
      '--audio-format', safeFormat,
      '--audio-quality', safeQuality,
      '-o', '-',  // output to stdout
      url,
    ];

    await new Promise((resolve, reject) => {
      const proc = spawn('yt-dlp', args);
      proc.stdout.pipe(res);
      let stderr = '';
      proc.stderr.on('data', (d) => (stderr += d.toString()));
      proc.on('close', (code) => code === 0 ? resolve() : reject(new Error(stderr || `yt-dlp exit ${code}`)));
      proc.on('error', reject);
      req.on('close', () => proc.kill('SIGTERM'));
    });
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
    else res.end();
  }
}

module.exports = {
  getInfo,
  getPlaylistInfo,
  searchYouTube,
  convertAndDownload,
};
