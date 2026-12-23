const express = require('express');
const router = express.Router();
const User = require('../models/User');

// REGISTER
router.post('/register', async (req, res) => {
    try {
        console.log("📝 Registering:", req.body.email); // Debug Log
        const { email } = req.body;

        const existing = await User.findOne({ email });
        if (existing) return res.status(400).json({ msg: 'Email already exists' });

        const newUser = new User(req.body);
        await newUser.save();

        res.status(201).json({ msg: 'Success', user: newUser });
    } catch (err) {
        console.error("❌ Register Error:", err.message);
        res.status(500).json({ error: err.message, msg: 'Server error during registration' });
    }
});

// LOGIN
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user || user.password !== password) return res.status(400).json({ msg: 'Invalid credentials' });
        res.json(user);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// PROFILE
router.get('/profile/:id', async (req, res) => {
    try {
        const user = await User.findById(req.params.id).select('-password');
        res.json(user);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// LEADERBOARD
router.get('/leaderboard', async (req, res) => {
    try {
        const users = await User.find({ role: 'student' }).sort({ points: -1 }).limit(10);
        res.json(users);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;