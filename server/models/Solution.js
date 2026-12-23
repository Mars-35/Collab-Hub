const mongoose = require('mongoose');
const SolutionSchema = new mongoose.Schema({
    challengeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challenge' },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    studentName: String,
    title: String,
    description: String,
    filePath: String, // Path to uploaded file
    status: { type: String, default: 'submitted' }
});
module.exports = mongoose.model('Solution', SolutionSchema);