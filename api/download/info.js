const ytdl = require('@distube/ytdl-core');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }

  const { url } = req.query;
  if (!url || !ytdl.validateURL(url)) {
    return res.status(400).json({ error: 'Invalid or missing YouTube URL' });
  }

  try {
    const info = await ytdl.getInfo(url);
    const d = info.videoDetails;
    const isPlaylist = url.includes('?list=') || url.includes('&list=') || url.includes('/playlist');

    res.json({
      id: d.videoId,
      title: d.title,
      uploader: d.author?.name || '',
      duration: parseInt(d.lengthSeconds, 10),
      thumbnail: d.thumbnails?.slice(-1)[0]?.url || '',
      viewCount: d.viewCount,
      uploadDate: d.uploadDate,
      isPlaylist,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
