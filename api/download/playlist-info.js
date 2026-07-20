const { Innertube } = require('youtubei.js');

function extractListId(url) {
  const m = url.match(/[?&]list=([^&]+)/);
  return m ? m[1] : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }

  const { url } = req.query;
  const listId = url && extractListId(url);
  if (!listId) return res.status(400).json({ error: 'Missing or invalid playlist URL' });

  try {
    const yt = await Innertube.create({ retrieve_player: false });
    const playlist = await yt.getPlaylist(listId);

    const tracks = (playlist.videos || []).map((v) => ({
      id: v.id,
      title: v.title?.text || '',
      uploader: v.author?.name || '',
      duration: v.duration?.seconds || 0,
      thumbnail: v.best_thumbnail?.url || `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${v.id}`,
    })).filter((v) => v.id);

    res.json({ tracks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
