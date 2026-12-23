const mongoose = require('mongoose');

const ChallengeSchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: String,
    difficulty: String,
    reward: String,
    extraRewards: String,
    deadline: Date,
    eligibility: String,
    evaluation: String,
    
    // Relationships
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    companyName: String,
    
    submissionsCount: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Challenge', ChallengeSchema);