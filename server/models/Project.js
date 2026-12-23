const mongoose = require('mongoose');

const ProjectSchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String, required: true },
    domain: String,
    techStack: [String],
    complexity: String,
    duration: String,
    teamSize: { type: Number, required: true },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    creatorName: String,
    
    // NEW: Manage Team & Requests
    teamMembers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    joinRequests: [{ 
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        userName: String,
        status: { type: String, default: 'pending' } // pending, accepted, rejected
    }],
    
    status: { type: String, default: 'recruiting' },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Project', ProjectSchema);