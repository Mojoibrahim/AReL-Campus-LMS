const mongoose = require('mongoose');

const performanceLevelSchema = new mongoose.Schema({
    key: { type: String, required: true, trim: true, maxlength: 60 },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: '' }
}, { _id: false });

const rubricCriterionSchema = new mongoose.Schema({
    id: { type: String, required: true, trim: true, maxlength: 100 },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    maxScore: {
        type: Number,
        required: function() { return !this.performanceLevels?.length; },
        min: 1,
        max: 10,
        validate: Number.isInteger
    },
    performanceLevels: {
        type: [performanceLevelSchema],
        default: [],
        validate: levels => levels.length <= 10
    }
}, { _id: false });

const rubricScoreSchema = new mongoose.Schema({
    criterionId: { type: String, required: true, trim: true, maxlength: 100 },
    score: {
        type: Number,
        min: 0,
        required: function() { return !this.levelKey; }
    },
    levelKey: { type: String, trim: true, maxlength: 60 }
}, { _id: false });

module.exports = { rubricCriterionSchema, rubricScoreSchema };
