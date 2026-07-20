const express = require('express');
const router = express.Router();
const {
  getInfo,
  getPlaylistInfo,
  searchYouTube,
  convertAndDownload,
} = require('../controllers/downloadController');

router.get('/info', getInfo);
router.get('/playlist-info', getPlaylistInfo);
router.get('/search', searchYouTube);
router.post('/convert', convertAndDownload);

module.exports = router;
