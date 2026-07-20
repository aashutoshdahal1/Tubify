const ytdl = require('@distube/ytdl-core');

// ytdl-core doesn't have search — use YouTube's internal suggest endpoint
// which returns autocomplete results, then scrape oEmbed for metadata.
// For a real search we use YouTube's undocumented search suggest + data API fallback.

async function searchYouTube(query) {
  // Use youtube.com/results and scrape ytInitialData
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en`;
  const resp = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; Tubify/1.0)',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  const html = await resp.text();

  const match = html.match(/var ytInitialData = ({.+?});<\/script>/s);
  if (!match) throw new Error('Could not parse YouTube search results');

  const data = JSON.parse(match[1]);
  const contents =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
      ?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];

  const results = [];
  for (const item of contents) {
    const v = item.videoRenderer;
    if (!v) continue;
    const id = v.videoId;
    const title = v.title?.runs?.[0]?.text || '';
    const uploader = v.ownerText?.runs?.[0]?.text || v.shortBylineText?.runs?.[0]?.text || '';
    const durationText = v.lengthText?.simpleText || '';
    const thumbnail = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

    // Parse "M:SS" or "H:MM:SS" to seconds
    let duration = 0;
    if (durationText) {
      const parts = durationText.split(':').map(Number);
      if (parts.length === 3) duration = parts[0] * 3600 + parts[1] * 60 + parts[2];
      else if (parts.length === 2) duration = parts[0] * 60 + parts[1];
    }

    results.push({ id, title, uploader, duration, thumbnail, url: `https://www.youtube.com/watch?v=${id}` });
    if (results.length >= 10) break;
  }
  return results;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }

  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Missing query' });

  try {
    const results = await searchYouTube(q);
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
