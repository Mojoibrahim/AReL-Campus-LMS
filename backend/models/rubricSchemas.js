const mongoose = require('mongoose');

const rubricCriterionSchema = new mongoose.Schema({
    id: { type: String, required: true, trim: true, maxlength: 100 },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    maxScore: { type: Number, required: true, min: 1, max: 10, validate: Number.isInteger }
}, { _id: false });

const rubricScoreSchema = new mongoose.Schema({
    criterionId: { type: String, required: true, trim: true, maxlength: 100 },
    score: { type: Number, required: true, min: 0 }
}, { _id: false });

module.exports = { rubricCriterionSchema, rubricScoreSchema };
