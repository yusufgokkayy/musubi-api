const express = require('express');
const StoryBotController = require('./storybot.controller');
const { requireBotKey } = require('../../middlewares/botKey.middleware');
const { uploadSingleImage } = require('../../middlewares/upload.middleware');
const { uploadLimiter } = require('../../middlewares/rateLimiter');

const router = express.Router();

// HER uç anahtar ister; router seviyesinde ki yeni uçta unutulamasın.
// Burada olmayan hiçbir şeye bot erişemez: güncelleme, sıralama, sabitleme,
// görsel silme, kullanıcı verisi bilerek YOK.
router.use(requireBotKey);

router.get('/words', StoryBotController.words);
router.post('/uploads', uploadLimiter, uploadSingleImage, StoryBotController.upload);
router.get('/stories', StoryBotController.list);
router.post('/stories', StoryBotController.create);
router.delete('/stories/:id', StoryBotController.remove);

module.exports = router;
