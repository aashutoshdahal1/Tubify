const { create } = require('youtube-dl-exec');
const path = require('path');

const BINARY = process.env.VERCEL
  ? path.join(process.cwd(), 'bin', 'yt-dlp')
  : (process.env.YTDLP_PATH || 'yt-dlp');

const youtubedl = create(BINARY);

// Quality → yt-dlp format string
const QUALITY_FORMAT = {
  '0': 'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio',
  '3': 'bestaudio[ext=m4a][abr<=200]/bestaudio[abr<=200]/bestaudio',
  '5': 'bestaudio[ext=m4a][abr<=130]/bestaudio[abr<=130]/bestaudio',
  '9': 'bestaudio[ext=m4a][abr<=100]/bestaudio[abr<=100]/bestaudio',
};

function isValidYouTubeUrl(url) {
  return !!(url && (url.includes('youtube.com/') || url.includes('youtu.be/')));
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
  if (!url || !isValidYouTubeUrl(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  try {
    const formatStr = QUALITY_FORMAT[String(quality)] || QUALITY_FORMAT['0'];
    const info = await youtubedl(url, {
      dumpSingleJson: true,
      noCheckCertificates: true,
      noWarnings: true,
      format: formatStr,
    });

    const videoTitle = title || info.title || 'audio';
    const safeTitle = videoTitle.replace(/[^\w\s\-]/g, '').trim().slice(0, 80) || 'audio';

    const streamUrl = info.url;
    if (!streamUrl) throw new Error('Could not resolve audio stream URL');

    const ext = info.ext === 'webm' ? 'webm' : 'm4a';
    const mimeType = ext === 'webm' ? 'audio/webm' : 'audio/mp4';
    const contentLength = info.filesize || info.filesize_approx;

    // Return the resolved URL as JSON — the browser fetches it directly.
    // YouTube CDN (googlevideo.com) allows browser requests; only datacenter IPs are bot-blocked.
    res.json({
      streamUrl,
      ext,
      mimeType,
      contentLength: contentLength || null,
      filename: `${safeTitle}.${ext}`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
