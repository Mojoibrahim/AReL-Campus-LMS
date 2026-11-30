const mongoose = require('mongoose');
const { rubricCriterionSchema, rubricScoreSchema } = require('./rubricSchemas');

const submissionFileSchema = new mongoose.Schema({
    storageKey: {
        type: String,
        required: true,
        trim: true
    },
    originalName: {
        type: String,
        required: true,
        trim: true,
        maxlength: 255
    },
    mimeType: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    size: {
        type: Number,
        required: true,
        min: 1
    }
}, { _id: false });

const submissionSchema = new mongoose.Schema({
    course: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Course',
        required: true
    },
    activity: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CourseActivity'
    },
    student: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    clientSubmissionId: { type: String, trim: true, maxlength: 100 },
    assignmentTitle: {
        type: String,
        required: true,
        trim: true
    },
    fileUrl: {
        type: String,
        trim: true
    },
    responseText: {
        type: String,
        trim: true,
        maxlength: 20000,
        default: ''
    },
    evidenceType: {
        type: String,
        enum: ['written', 'quiz', 'practical', 'project', 'oral', 'audio', 'observation', 'reflection', 'portfolio', 'photo', 'video'],
        default: 'written'
    },
    file: {
        type: submissionFileSchema,
        default: undefined
    },
    rubricCriteria: {
        type: [rubricCriterionSchema],
        default: []
    },
    rubricScores: {
        type: [rubricScoreSchema],
        default: [],
        validate: value => value.length <= 20
    },
    grade: {
        type: Number,
        min: 0,
        max: 100
    },
    feedback: {
        type: String,
        trim: true
    },
    gradedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    gradedAt: {
        type: Date,
        default: null
    },
    status: {
        type: String,
        enum: ['submitted', 'graded', 'revision_requested'],
        default: 'submitted'
    },
    submittedAt: {
        type: Date,
        default: Date.now
    },
    isPreview: {
        type: Boolean,
        default: false
    },
    previewOwner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    }
}, { timestamps: true });

submissionSchema.index({ student: 1, course: 1 });
submissionSchema.index({ course: 1, status: 1 });
submissionSchema.index({ activity: 1, student: 1, submittedAt: -1 });
submissionSchema.index({ course: 1, isPreview: 1, status: 1 });
submissionSchema.index(
    { student: 1, activity: 1, clientSubmissionId: 1 },
    { unique: true, partialFilterExpression: { clientSubmissionId: { $type: 'string' } } }
);

module.exports = mongoose.model('Submission', submissionSchema, 'Submissions');
