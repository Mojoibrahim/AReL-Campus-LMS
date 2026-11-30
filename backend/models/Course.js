const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true, maxlength: 200 },
    type: {
        type: String,
        enum: ['lesson', 'reading', 'video', 'audio', 'activity', 'download'],
        default: 'lesson'
    },
    content: { type: String, trim: true, maxlength: 20000, default: '' },
    contentUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    language: { type: String, trim: true, maxlength: 50, default: '' },
    estimatedMinutes: { type: Number, min: 0, max: 1440, default: null },
    downloadable: { type: Boolean, default: false }
}, { _id: false });

const moduleSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    prerequisite: { type: String, default: 'None', trim: true },
    topics: { type: [topicSchema], default: [] }
}, { _id: false });

const assessmentEvidenceSchema = new mongoose.Schema({
    id: { type: String, required: true, trim: true, maxlength: 100 },
    type: {
        type: String,
        enum: ['written', 'quiz', 'practical', 'project', 'oral', 'audio', 'observation', 'reflection', 'portfolio', 'photo', 'video'],
        required: true
    },
    description: { type: String, trim: true, maxlength: 1000, default: '' }
}, { _id: false });

const learningOutcomeSchema = new mongoose.Schema({
    id: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    assessmentEvidence: {
        type: [assessmentEvidenceSchema],
        default: [],
        validate: value => value.length <= 20
    }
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
    school: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'School',
        default: null
    },
    academicYear: { type: String, trim: true, maxlength: 30, default: '' },
    classrooms: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Classroom' }],
        default: []
    },
    curriculum: {
        framework: { type: String, trim: true, maxlength: 100, default: 'CBC' },
        authority: { type: String, trim: true, maxlength: 100, default: '' },
        version: { type: String, trim: true, maxlength: 100, default: '' },
        sourceReference: { type: String, trim: true, maxlength: 500, default: '' },
        sourceUrl: {
            type: String,
            trim: true,
            maxlength: 2048,
            default: '',
            validate: {
                validator: value => !value || /^https?:\/\/\S+$/i.test(value),
                message: 'Curriculum source must be a valid HTTP or HTTPS URL'
            }
        },
        license: { type: String, trim: true, maxlength: 200, default: '' }
    },
    isDemo: {
        type: Boolean,
        default: false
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
courseSchema.index({ school: 1, academicYear: 1, classrooms: 1 });

module.exports = mongoose.model('Course', courseSchema, 'Courses');
