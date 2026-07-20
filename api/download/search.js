const { Innertube } = require('youtubei.js');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }

  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Missing query parameter q' });

  try {
    const yt = await Innertube.create({ retrieve_player: false });
    const results = await yt.search(q, { type: 'video' });

    const videos = (results.videos || []).slice(0, 10).map((v) => ({
      id: v.id,
      title: v.title?.text || '',
      uploader: v.author?.name || '',
      duration: v.duration?.seconds || 0,
      thumbnail: v.best_thumbnail?.url || `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${v.id}`,
    }));

    res.json({ results: videos });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
