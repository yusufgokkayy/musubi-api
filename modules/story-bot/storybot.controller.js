const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');
const StoryBotService = require('./storybot.service');
const WordService = require('../word/word.service');
const UploadService = require('../upload/upload.service');

const IZINLI_PRESET = ['story', 'storyCover'];

const StoryBotController = {
    words: catchAsync(async (req, res) => {
        const { jlptLevel, q, page, limit } = req.query;
        const data = await WordService.getAllWords({ jlptLevel, q, page, limit });
        res.status(200).json({ success: true, data });
    }),

    upload: catchAsync(async (req, res) => {
        if (!req.file) throw new AppError("Görsel dosyası gerekli (alan adı: 'image')", 400);
        const preset = req.body?.preset;
        if (!IZINLI_PRESET.includes(preset)) throw new AppError('preset story ya da storyCover olmalı', 400);
        const { key } = await UploadService.storeImage(req.file.buffer, preset);
        res.status(201).json({ success: true, data: { key } });
    }),

    list: catchAsync(async (req, res) => {
        res.status(200).json({ success: true, data: await StoryBotService.list() });
    }),

    create: catchAsync(async (req, res) => {
        const id = await StoryBotService.create(req.body);
        res.status(201).json({ success: true, data: { id } });
    }),

    remove: catchAsync(async (req, res) => {
        await StoryBotService.remove(req.params.id);
        res.status(200).json({ success: true, message: 'Hikâye silindi' });
    })
};

module.exports = StoryBotController;
