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

const MIME_MAP = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  webm: 'audio/webm',
};

// ffmpeg codec per format
const CODEC_MAP = {
  mp3: 'libmp3lame',
  m4a: 'aac',
  flac: 'flac',
  wav: 'pcm_s16le',
  ogg: 'libvorbis',
  webm: 'libopus',
};

// yt-dlp audio quality → ffmpeg -q:a value (lower = better for VBR codecs)
const FFMPEG_QUALITY = { '0': '0', '3': '3', '5': '5', '9': '9' };

async function convertAndDownload(req, res) {
  const { url, format = 'mp3', quality = '0', title } = req.body;

  if (!url || !isYouTubeUrl(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  const safeFormat = MIME_MAP[format] ? format : 'mp3';
  const safeQuality = FFMPEG_QUALITY[String(quality)] || '0';
  const mimeType = MIME_MAP[safeFormat];
  const codec = CODEC_MAP[safeFormat];

  try {
    // Step 1: resolve stream URL + title via yt-dlp
    const raw = await runYtDlp([
      '--dump-single-json',
      '--no-playlist',
      '--no-warnings',
      '-f', 'bestaudio/best',
      url,
    ]);
    const info = JSON.parse(raw);

    const videoTitle = title || info.title || 'audio';
    const safeTitle = videoTitle.replace(/[^\w\s\-]/g, '').trim().slice(0, 80) || 'audio';
    const streamUrl = info.url;
    if (!streamUrl) throw new Error('Could not resolve stream URL');

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.${safeFormat}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');

    // Step 2: Node fetches the raw stream (with YouTube headers) and pipes into
    // ffmpeg stdin — ffmpeg encodes and writes to stdout → response.
    // ffmpeg can't fetch googlevideo.com directly (IP/header restrictions).
    const ffmpegArgs = [
      '-hide_banner', '-loglevel', 'error',
      '-i', 'pipe:0',             // read raw audio from stdin
      '-vn',
      '-acodec', codec,
      '-q:a', safeQuality,
      '-f', safeFormat === 'm4a' ? 'adts' : safeFormat,
      'pipe:1',                   // write encoded audio to stdout
    ];

    await new Promise((resolve, reject) => {
      const ff = spawn('ffmpeg', ffmpegArgs);
      ff.stdout.pipe(res);
      let stderr = '';
      ff.stderr.on('data', (d) => (stderr += d.toString()));
      ff.on('close', (code) => code === 0 ? resolve() : reject(new Error(stderr.slice(-400) || `ffmpeg exit ${code}`)));
      ff.on('error', (e) => reject(new Error(`ffmpeg not found: ${e.message}`)));
      req.on('close', () => { ff.kill('SIGTERM'); });

      // Pipe YouTube CDN → ffmpeg stdin with proper headers
      const parsed = new URL(streamUrl);
      https.get({
        hostname: parsed.hostname,
        path: parsed.pathname + parsed.search,
        headers: {
          'User-Agent': 'com.google.android.youtube/17.36.4 (Linux; U; Android 12)',
          'Referer': 'https://www.youtube.com/',
        },
      }, (upstream) => {
        upstream.pipe(ff.stdin);
        upstream.on('error', (e) => { ff.stdin.destroy(); reject(e); });
      }).on('error', (e) => { ff.kill('SIGTERM'); reject(e); });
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
