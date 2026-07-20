const ytdl = require('@distube/ytdl-core');

// Quality index → ytdl audioBitrate preference
const QUALITY_BITRATE = { '0': 320, '3': 192, '5': 128, '9': 96 };

// Format → mime type
const MIME_MAP = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  webm: 'audio/webm',
  // flac and wav require transcoding — not feasible without ffmpeg on serverless
};

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }

  let body = req.body;
  if (!body) {
    // Parse body manually if needed
    body = await new Promise((resolve) => {
      let data = '';
      req.on('data', (c) => (data += c));
      req.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve({}); } });
    });
  }

  const { url, quality = '0', title, artist } = body;

  if (!url || !ytdl.validateURL(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  // On Vercel serverless, we stream audio as m4a/webm directly — no ffmpeg available.
  // The browser receives the audio stream and downloads it.
  const targetBitrate = QUALITY_BITRATE[String(quality)] || 320;

  try {
    const info = await ytdl.getInfo(url);
    const videoTitle = title || info.videoDetails.title;
    const safeTitle = videoTitle.replace(/[^\w\s\-]/g, '').trim().slice(0, 80) || 'audio';

    // Pick the best audio-only format
    const formats = ytdl.filterFormats(info.formats, 'audioonly');

    // Sort by bitrate descending, prefer m4a then webm
    formats.sort((a, b) => {
      const aBitrate = a.audioBitrate || 0;
      const bBitrate = b.audioBitrate || 0;
      if (bBitrate !== aBitrate) return bBitrate - aBitrate;
      // prefer m4a
      if (a.container === 'm4a' && b.container !== 'm4a') return -1;
      if (b.container === 'm4a' && a.container !== 'm4a') return 1;
      return 0;
    });

    // Pick closest to target bitrate without going over (prefer higher)
    let chosen = formats[0];
    for (const f of formats) {
      const br = f.audioBitrate || 0;
      if (br <= targetBitrate && (!chosen || br > (chosen.audioBitrate || 0))) {
        chosen = f;
      }
    }
    if (!chosen) chosen = formats[0];

    const ext = chosen.container === 'mp4' ? 'm4a' : (chosen.container || 'webm');
    const mimeType = MIME_MAP[ext] || 'audio/webm';

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.${ext}"`);
    if (chosen.contentLength) {
      res.setHeader('Content-Length', chosen.contentLength);
    }

    const stream = ytdl.downloadFromInfo(info, { format: chosen });
    stream.on('error', (err) => {
      console.error('Stream error:', err.message);
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    stream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ error: err.message });
    }
  }
};
