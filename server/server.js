const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');

const downloadRoutes = require('./routes/download');

const app = express();
const PORT = process.env.PORT || 3001;

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

app.use(cors({ origin: '*' }));
app.use(express.json());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again in 15 minutes.' },
});
app.use('/api/', limiter);

app.use('/api/download', downloadRoutes);

// Serve completed audio files for download
app.use('/files', express.static(uploadsDir));

// Auto-cleanup: delete files older than 10 minutes every 5 minutes
setInterval(() => {
  const now = Date.now();
  const maxAge = 10 * 60 * 1000;
  try {
    fs.readdirSync(uploadsDir).forEach((file) => {
      const fp = path.join(uploadsDir, file);
      const stat = fs.statSync(fp);
      if (now - stat.mtimeMs > maxAge) {
        fs.unlinkSync(fp);
      }
    });
  } catch (_) {}
}, 5 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`yt-to-mp3 server running on http://localhost:${PORT}`);
});
