const mongoose = require('mongoose');

const moduleSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    prerequisite: { type: String, default: 'None', trim: true },
    topics: { type: [mongoose.Schema.Types.Mixed], default: [] }
}, { _id: false });

const learningOutcomeSchema = new mongoose.Schema({
    id: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: '' }
}, { _id: false });

const unitSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    term: { type: Number, enum: [1, 2, 3] },
    strand: { type: String, trim: true, maxlength: 200 },
    subStrand: { type: String, trim: true, maxlength: 200 },
    specificLearningOutcomes: {
        type: [learningOutcomeSchema],
        default: [],
        validate: value => value.length <= 50
    },
    suggestedLearningExperiences: {
        type: [{ type: String, trim: true, maxlength: 1000 }],
        default: [],
        validate: value => value.length <= 100
    },
    keyInquiryQuestions: {
        type: [{ type: String, trim: true, maxlength: 500 }],
        default: [],
        validate: value => value.length <= 20
    },
    modules: { type: [moduleSchema], default: [] }
}, { _id: false });

const courseSchema = new mongoose.Schema({
    catalogId: {
        type: String,
        unique: true,
        sparse: true,
        trim: true
    },
    sourceId: {
        type: String,
        trim: true
    },
    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    slug: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    description: {
        type: String,
        required: true,
        trim: true
    },
    instructor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    category: {
        type: String,
        required: true,
        trim: true
    },
    grade: {
        type: Number,
        min: 1,
        max: 9,
        validate: {
            validator: value => value == null || Number.isInteger(value),
            message: 'Grade must be a whole number from 1 to 9'
        }
    },
    learningArea: {
        type: String,
        trim: true,
        maxlength: 120
    },
    price: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    thumbnail: {
        type: String,
        trim: true,
        default: '',
        validate: {
            validator: value => !value || /^https?:\/\/\S+$/i.test(value),
            message: 'Thumbnail must be a valid HTTP or HTTPS URL'
        }
    },
    isPublished: {
        type: Boolean,
        default: false
    },
    status: {
        type: String,
        enum: ['draft', 'published', 'archived'],
        default: 'draft'
    },
    visibility: {
        type: String,
        enum: ['Public', 'Private'],
        default: 'Private'
    },
    color: {
        type: String,
        trim: true,
        default: 'violet'
    },
    initials: {
        type: String,
        trim: true,
        maxlength: 8
    },
    learners: {
        type: Number,
        min: 0,
        default: 0
    },
    completion: {
        type: Number,
        min: 0,
        max: 100,
        default: 0
    },
    lessons: {
        type: Number,
        min: 0,
        default: 0
    },
    units: {
        type: [unitSchema],
        default: []
    }
}, { timestamps: true });

courseSchema.index({ instructor: 1 });
courseSchema.index({ category: 1 });
courseSchema.index({ grade: 1, learningArea: 1 });

module.exports = mongoose.model('Course', courseSchema, 'Courses');
