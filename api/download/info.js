const { create } = require('youtube-dl-exec');
const path = require('path');

const BINARY = process.env.VERCEL
  ? path.join(process.cwd(), 'bin', 'yt-dlp')
  : (process.env.YTDLP_PATH || 'yt-dlp');

const youtubedl = create(BINARY);

function extractVideoId(url) {
  const m = url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

function isValidYouTubeUrl(url) {
  return !!(url && (url.includes('youtube.com/') || url.includes('youtu.be/')));
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }

  const { url } = req.query;
  if (!url || !isValidYouTubeUrl(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  try {
    const info = await youtubedl(url, {
      dumpSingleJson: true,
      noCheckCertificates: true,
      noWarnings: true,
      skipDownload: true,
    });

    const videoId = extractVideoId(url) || info.id;
    const isPlaylist = !!(url.includes('?list=') || url.includes('&list='));

    res.json({
      id: videoId,
      title: info.title || '',
      uploader: info.uploader || info.channel || '',
      duration: info.duration || 0,
      thumbnail: info.thumbnail || `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      viewCount: info.view_count,
      isPlaylist,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
