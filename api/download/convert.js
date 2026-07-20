const youtubedl = require('youtube-dl-exec');

const QUALITY_FORMAT = {
  '0': 'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio',
  '3': 'bestaudio[ext=m4a][abr<=200]/bestaudio[abr<=200]/bestaudio',
  '5': 'bestaudio[ext=m4a][abr<=130]/bestaudio[abr<=130]/bestaudio',
  '9': 'bestaudio[ext=m4a][abr<=100]/bestaudio[abr<=100]/bestaudio',
};

function extractVideoId(url) {
  const m = url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }

  let body = req.body;
  if (!body) {
    body = await new Promise((resolve) => {
      let data = '';
      req.on('data', (c) => (data += c));
      req.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve({}); } });
    });
  }

  const { url, quality = '0', title } = body;
  if (!url || !extractVideoId(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  try {
    // Use yt-dlp to get the direct audio stream URL (no download, just URL extraction)
    const formatStr = QUALITY_FORMAT[String(quality)] || QUALITY_FORMAT['0'];
    const info = await youtubedl(url, {
      dumpSingleJson: true,
      noCheckCertificates: true,
      noWarnings: true,
      format: formatStr,
    });

    const videoTitle = title || info.title || 'audio';
    const safeTitle = videoTitle.replace(/[^\w\s\-]/g, '').trim().slice(0, 80) || 'audio';

    // Pick the requested format from formats list (or use info.url which is the resolved format)
    const streamUrl = info.url;
    if (!streamUrl) throw new Error('Could not resolve audio stream URL');

    const ext = info.ext === 'webm' ? 'webm' : 'm4a';
    const mimeType = ext === 'webm' ? 'audio/webm' : 'audio/mp4';
    const contentLength = info.filesize || info.filesize_approx;

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.${ext}"`);
    if (contentLength) res.setHeader('Content-Length', contentLength);

    // Proxy-stream the audio from YouTube's CDN to the client
    const upstream = await fetch(streamUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36',
        'Referer': 'https://www.youtube.com/',
      },
    });

    if (!upstream.ok) throw new Error(`Upstream HTTP ${upstream.status}`);

    // If Content-Length wasn't set from yt-dlp, use upstream header
    if (!contentLength) {
      const upstreamCL = upstream.headers.get('Content-Length');
      if (upstreamCL) res.setHeader('Content-Length', upstreamCL);
    }

    const reader = upstream.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
    else res.end();
  }
};
