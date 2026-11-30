const mongoose = require('mongoose');

const competencyLevelSchema = new mongoose.Schema({
    key: { type: String, required: true, trim: true, maxlength: 60 },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: '' }
}, { _id: false });

const schoolSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 160 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40, unique: true },
    academicYears: {
        type: [{ type: String, trim: true, maxlength: 30 }],
        default: [],
        validate: years => years.length <= 20
    },
    activeAcademicYear: { type: String, trim: true, maxlength: 30, default: '' },
    competencyLevels: {
        type: [competencyLevelSchema],
        default: [],
        validate: levels => levels.length <= 10
    }
}, { timestamps: true });

module.exports = mongoose.model('School', schoolSchema, 'Schools');
