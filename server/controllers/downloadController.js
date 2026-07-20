const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const uploadsDir = path.join(__dirname, '..', 'uploads');

// ─── helpers ────────────────────────────────────────────────────────────────

function isYouTubeUrl(url) {
  try {
    const u = new URL(url);
    return /youtube\.com|youtu\.be/.test(u.hostname);
  } catch {
    return false;
  }
}

function formatToMimeType(fmt) {
  const map = { mp3: 'audio/mpeg', m4a: 'audio/mp4', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg' };
  return map[fmt] || 'audio/mpeg';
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

// ─── POST /convert (SSE) ─────────────────────────────────────────────────────

async function convertAndDownload(req, res) {
  const {
    url,
    format = 'mp3',
    quality = '0',
    startTime,
    endTime,
    title: customTitle,
    artist: customArtist,
  } = req.body;

  if (!url || !isYouTubeUrl(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  const allowedFormats = ['mp3', 'm4a', 'flac', 'wav', 'ogg'];
  const allowedQualities = ['0', '3', '5', '9'];
  const safeFormat = allowedFormats.includes(format) ? format : 'mp3';
  const safeQuality = allowedQualities.includes(String(quality)) ? String(quality) : '0';

  const fileId = uuidv4();
  const outputTemplate = path.join(uploadsDir, `${fileId}.%(ext)s`);

  // Build yt-dlp args
  const args = [
    '--no-playlist',
    '-f',
    'bestaudio/best',
    '--extract-audio',
    '--audio-format',
    safeFormat,
    '--audio-quality',
    safeQuality,
    '--embed-thumbnail',
    '--embed-metadata',
    '--add-metadata',
    '-o',
    outputTemplate,
    '--newline',
    '--no-warnings',
  ];

  // Trim support — postprocessor args for ffmpeg
  if (startTime || endTime) {
    const start = startTime || '00:00:00';
    const end = endTime || '';
    if (end) {
      args.push('--postprocessor-args', `ffmpeg:-ss ${start} -to ${end}`);
    } else {
      args.push('--postprocessor-args', `ffmpeg:-ss ${start}`);
    }
  }

  args.push(url);

  // SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  let proc;
  let killed = false;

  req.on('close', () => {
    killed = true;
    if (proc) proc.kill('SIGTERM');
  });

  try {
    proc = spawn('yt-dlp', args);

    proc.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      for (const line of text.split('\n')) {
        const m = line.match(/\[download\]\s+([\d.]+)%/);
        if (m) {
          send({ type: 'progress', percent: parseFloat(m[1]) });
        }
      }
    });

    proc.stderr.on('data', (chunk) => {
      const msg = chunk.toString().trim();
      if (msg) send({ type: 'log', msg });
    });

    proc.on('close', (code) => {
      if (killed) return;
      if (code !== 0) {
        send({ type: 'error', error: `yt-dlp exited with code ${code}` });
        res.end();
        return;
      }

      // Find the output file
      let outputFile = null;
      try {
        const files = fs.readdirSync(uploadsDir);
        outputFile = files.find((f) => f.startsWith(fileId));
      } catch (_) {}

      if (!outputFile) {
        send({ type: 'error', error: 'Output file not found after conversion' });
        res.end();
        return;
      }

      const filePath = path.join(uploadsDir, outputFile);
      const stat = fs.statSync(filePath);

      send({
        type: 'done',
        fileUrl: `/files/${outputFile}`,
        filename: `${(customTitle || fileId).replace(/[^\w\s-]/g, '')}.${safeFormat}`,
        mimeType: formatToMimeType(safeFormat),
        fileSize: stat.size,
      });
      res.end();
    });
  } catch (err) {
    send({ type: 'error', error: err.message });
    res.end();
  }
}

// ─── POST /playlist-convert (SSE) ────────────────────────────────────────────

async function convertPlaylist(req, res) {
  const { tracks, format = 'mp3', quality = '0' } = req.body;

  if (!Array.isArray(tracks) || tracks.length === 0) {
    return res.status(400).json({ error: 'tracks array required' });
  }

  const allowedFormats = ['mp3', 'm4a', 'flac', 'wav', 'ogg'];
  const allowedQualities = ['0', '3', '5', '9'];
  const safeFormat = allowedFormats.includes(format) ? format : 'mp3';
  const safeQuality = allowedQualities.includes(String(quality)) ? String(quality) : '0';

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  let aborted = false;
  req.on('close', () => (aborted = true));

  for (let i = 0; i < tracks.length; i++) {
    if (aborted) break;
    const track = tracks[i];
    const trackUrl = track.url;

    if (!trackUrl || !isYouTubeUrl(trackUrl)) {
      send({ type: 'track-error', index: i, error: 'Invalid URL' });
      continue;
    }

    send({ type: 'track-start', index: i, title: track.title });

    const fileId = uuidv4();
    const outputTemplate = path.join(uploadsDir, `${fileId}.%(ext)s`);

    const args = [
      '--no-playlist',
      '-f',
      'bestaudio/best',
      '--extract-audio',
      '--audio-format',
      safeFormat,
      '--audio-quality',
      safeQuality,
      '--embed-thumbnail',
      '--embed-metadata',
      '--add-metadata',
      '-o',
      outputTemplate,
      '--newline',
      '--no-warnings',
      trackUrl,
    ];

    await new Promise((resolve) => {
      const proc = spawn('yt-dlp', args);

      proc.stdout.on('data', (chunk) => {
        for (const line of chunk.toString().split('\n')) {
          const m = line.match(/\[download\]\s+([\d.]+)%/);
          if (m) send({ type: 'track-progress', index: i, percent: parseFloat(m[1]) });
        }
      });

      proc.on('close', (code) => {
        if (code !== 0) {
          send({ type: 'track-error', index: i, error: `Exit code ${code}` });
          return resolve();
        }
        try {
          const files = fs.readdirSync(uploadsDir);
          const outputFile = files.find((f) => f.startsWith(fileId));
          if (outputFile) {
            const stat = fs.statSync(path.join(uploadsDir, outputFile));
            send({
              type: 'track-done',
              index: i,
              fileUrl: `/files/${outputFile}`,
              filename: `${(track.title || fileId).replace(/[^\w\s-]/g, '')}.${safeFormat}`,
              mimeType: formatToMimeType(safeFormat),
              fileSize: stat.size,
            });
          } else {
            send({ type: 'track-error', index: i, error: 'File not found' });
          }
        } catch {
          send({ type: 'track-error', index: i, error: 'File read error' });
        }
        resolve();
      });
    });
  }

  send({ type: 'playlist-done', total: tracks.length });
  res.end();
}

module.exports = {
  getInfo,
  getPlaylistInfo,
  searchYouTube,
  convertAndDownload,
  convertPlaylist,
};
