const mongoose = require('mongoose');

const quizAnswerSchema = new mongoose.Schema({
    questionId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    optionId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true
    }
}, { _id: false });

const quizAttemptSchema = new mongoose.Schema({
    course: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Course',
        required: true
    },
    activity: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CourseActivity',
        required: true
    },
    student: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    answers: {
        type: [quizAnswerSchema],
        required: true,
        validate: value => value.length > 0
    },
    attemptNumber: {
        type: Number,
        required: true,
        min: 1
    },
    score: {
        type: Number,
        required: true,
        min: 0,
        max: 100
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

quizAttemptSchema.index({ activity: 1, student: 1, attemptNumber: 1 }, { unique: true });
quizAttemptSchema.index({ course: 1, isPreview: 1, submittedAt: -1 });

module.exports = mongoose.model('QuizAttempt', quizAttemptSchema, 'QuizAttempts');
