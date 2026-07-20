const { spawn } = require('child_process');
const https = require('https');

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

const QUALITY_FORMAT = {
  '0': 'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio',
  '3': 'bestaudio[ext=m4a][abr<=200]/bestaudio[abr<=200]/bestaudio',
  '5': 'bestaudio[ext=m4a][abr<=130]/bestaudio[abr<=130]/bestaudio',
  '9': 'bestaudio[ext=m4a][abr<=100]/bestaudio[abr<=100]/bestaudio',
};

async function convertAndDownload(req, res) {
  const { url, quality = '0', title } = req.body;

  if (!url || !isYouTubeUrl(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  const safeQuality = ['0', '3', '5', '9'].includes(String(quality)) ? String(quality) : '0';
  const formatStr = QUALITY_FORMAT[safeQuality];

  try {
    const raw = await runYtDlp([
      '--dump-single-json',
      '--no-playlist',
      '--no-warnings',
      '-f', formatStr,
      url,
    ]);

    const info = JSON.parse(raw);
    const videoTitle = title || info.title || 'audio';
    const safeTitle = videoTitle.replace(/[^\w\s\-]/g, '').trim().slice(0, 80) || 'audio';

    const streamUrl = info.url;
    if (!streamUrl) throw new Error('Could not resolve audio stream URL');

    const ext = info.ext === 'webm' ? 'webm' : 'm4a';
    const mimeType = ext === 'webm' ? 'audio/webm' : 'audio/mp4';
    const contentLength = info.filesize || info.filesize_approx;

    // Proxy the stream through the Pi — googlevideo.com has no CORS headers
    // so the browser can't fetch directly. Pi is residential so no bot block.
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.${ext}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (contentLength) res.setHeader('Content-Length', contentLength);

    await new Promise((resolve, reject) => {
      const parsedUrl = new URL(streamUrl);
      const options = {
        hostname: parsedUrl.hostname,
        path: parsedUrl.pathname + parsedUrl.search,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36',
          'Referer': 'https://www.youtube.com/',
        },
      };
      https.get(options, (upstream) => {
        if (!contentLength) {
          const cl = upstream.headers['content-length'];
          if (cl) res.setHeader('Content-Length', cl);
        }
        upstream.pipe(res);
        upstream.on('end', resolve);
        upstream.on('error', reject);
        req.on('close', () => upstream.destroy());
      }).on('error', reject);
    });
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getInfo,
  getPlaylistInfo,
  searchYouTube,
  convertAndDownload,
};
