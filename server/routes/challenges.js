const express = require('express');
const router = express.Router();
const multer = require('multer');
const Challenge = require('../models/Challenge');
const Solution = require('../models/Solution');

// Multer Setup for File Uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'server/uploads/'),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// GET Challenges
router.get('/', async (req, res) => {
    const challenges = await Challenge.find();
    res.json(challenges);
});

// POST Challenge (Employer)
router.post('/', async (req, res) => {
    const challenge = new Challenge(req.body);
    await challenge.save();
    res.json(challenge);
});

// SUBMIT SOLUTION (Student)
router.post('/submit', upload.single('file'), async (req, res) => {
    try {
        const { challengeId, studentId, studentName, title, description } = req.body;
        const solution = new Solution({
            challengeId, studentId, studentName, title, description,
            filePath: req.file ? req.file.path : ''
        });
        await solution.save();
        
        // Increment submission count
        await Challenge.findByIdAndUpdate(challengeId, { $inc: { submissionsCount: 1 }});
        
        res.json({ msg: 'Solution submitted' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;