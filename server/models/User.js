const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    // Common Fields
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['student', 'recruiter'], required: true },
    avatar: String,
    points: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },

    // Student Specific (Optional)
    university: String,
    year: String,
    fieldOfStudy: String,
    skills: [String],
    bio: String,

    // Recruiter Specific (Optional)
    company: String,
    contactPerson: String,
    industry: String,
    companySize: String
});

module.exports = mongoose.model('User', UserSchema);