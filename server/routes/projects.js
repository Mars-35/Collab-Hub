const express = require('express');
const router = express.Router();
const Project = require('../models/Project');

// GET ALL PROJECTS (Explore Page)
router.get('/', async (req, res) => {
    try {
        const projects = await Project.find().sort({ createdAt: -1 });
        res.json(projects);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET MY PROJECTS
router.get('/my/:userId', async (req, res) => {
    try {
        const projects = await Project.find({ creator: req.params.userId }).sort({ createdAt: -1 });
        res.json(projects);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// CREATE PROJECT
router.post('/', async (req, res) => {
    try {
        const newProject = new Project(req.body);
        // Add creator to team automatically
        newProject.teamMembers.push(req.body.creator);
        await newProject.save();
        res.status(201).json(newProject);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// SEND JOIN REQUEST
router.post('/join/:projectId', async (req, res) => {
    try {
        const { userId, userName } = req.body;
        const project = await Project.findById(req.params.projectId);
        
        // Check if already requested or in team
        const alreadyRequested = project.joinRequests.some(r => r.userId.toString() === userId);
        const alreadyInTeam = project.teamMembers.some(m => m.toString() === userId);
        
        if(alreadyRequested || alreadyInTeam) {
            return res.status(400).json({ msg: 'Already requested or joined' });
        }

        project.joinRequests.push({ userId, userName });
        await project.save();
        res.json({ msg: 'Request Sent' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ACCEPT REQUEST
router.post('/accept', async (req, res) => {
    try {
        const { projectId, requestId, userId } = req.body;
        const project = await Project.findById(projectId);
        
        // Remove from requests
        project.joinRequests = project.joinRequests.filter(r => r._id.toString() !== requestId);
        // Add to team
        project.teamMembers.push(userId);
        
        await project.save();
        res.json(project);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;