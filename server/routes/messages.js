const express = require('express');
const router = express.Router();
const multer = require('multer');
const Message = require('../models/Message');

// Configure Storage
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'server/uploads/'),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

router.get('/', async (req, res) => {
    try {
        const messages = await Message.find().sort({ timestamp: 1 });
        res.json(messages);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', upload.single('file'), async (req, res) => {
    try {
        const { senderId, senderName, text } = req.body;
        let fileUrl = '';
        let fileType = '';

        if (req.file) {
            fileUrl = `http://localhost:5000/uploads/${req.file.filename}`;
            if (req.file.mimetype.startsWith('image')) fileType = 'image';
            else if (req.file.mimetype.startsWith('video')) fileType = 'video';
            else fileType = 'file';
        }

        const msg = new Message({ senderId, senderName, text, fileUrl, fileType });
        await msg.save();
        res.status(201).json(msg);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;