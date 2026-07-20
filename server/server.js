const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const downloadRoutes = require('./routes/download');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: '*' }));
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
