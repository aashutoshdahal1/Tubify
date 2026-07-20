const ytdl = require('@distube/ytdl-core');

async function getPlaylistTracks(playlistUrl) {
  // Parse list ID from URL
  const listMatch = playlistUrl.match(/[?&]list=([^&]+)/);
  if (!listMatch) throw new Error('No playlist ID found in URL');
  const listId = listMatch[1];

  const url = `https://www.youtube.com/playlist?list=${listId}&hl=en`;
  const resp = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; Tubify/1.0)',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  const html = await resp.text();

  const match = html.match(/var ytInitialData = ({.+?});<\/script>/s);
  if (!match) throw new Error('Could not parse YouTube playlist page');

  const data = JSON.parse(match[1]);
  const items =
    data?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]
      ?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]
      ?.itemSectionRenderer?.contents?.[0]
      ?.playlistVideoListRenderer?.contents || [];

  return items
    .map((item) => {
      const v = item.playlistVideoRenderer;
      if (!v || v.isPrivate) return null;
      const id = v.videoId;
      const title = v.title?.runs?.[0]?.text || v.title?.simpleText || 'Unknown';
      const uploader = v.shortBylineText?.runs?.[0]?.text || '';
      const durationText = v.lengthText?.simpleText || '';
      let duration = 0;
      if (durationText) {
        const parts = durationText.split(':').map(Number);
        if (parts.length === 3) duration = parts[0] * 3600 + parts[1] * 60 + parts[2];
        else if (parts.length === 2) duration = parts[0] * 60 + parts[1];
      }
      return {
        id,
        title,
        uploader,
        duration,
        thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${id}`,
      };
    })
    .filter(Boolean);
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }

  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'Missing URL' });

  try {
    const tracks = await getPlaylistTracks(url);
    res.json({ tracks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
