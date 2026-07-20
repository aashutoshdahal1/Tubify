const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const downloadRoutes = require('./routes/download');

const app = express();
const PORT = process.env.PORT || 5007;

app.set('trust proxy', 1); // Cloudflare Tunnel sets X-Forwarded-For

app.use(cors({
  origin: [
    'https://tubify-nine.vercel.app',
    /\.vercel\.app$/,
    'http://localhost:5173',
    'http://localhost:4173',
    'http://localhost:3000',
  ],
}));
app.use(express.json());

app.use('/api/download', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again in 15 minutes.' },
}));

app.use('/api/download', downloadRoutes);

app.get('/health', (_, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Tubify backend running on http://localhost:${PORT}`);
});
