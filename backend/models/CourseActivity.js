const mongoose = require('mongoose');
const { rubricCriterionSchema } = require('./rubricSchemas');

const quizOptionSchema = new mongoose.Schema({
    text: {
        type: String,
        required: true,
        trim: true,
        maxlength: 300
    },
    isCorrect: {
        type: Boolean,
        default: false
    }
});

const quizQuestionSchema = new mongoose.Schema({
    prompt: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2000
    },
    options: {
        type: [quizOptionSchema],
        default: []
    }
});

quizQuestionSchema.path('options').validate(
    options => options.length >= 2 && options.length <= 10 && options.filter(option => option.isCorrect).length === 1,
    'Each quiz question must have 2 to 10 options and exactly one correct answer'
);

const courseActivitySchema = new mongoose.Schema({
    course: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Course',
        required: true
    },
    instructor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    clientId: {
        type: String,
        required: true,
        trim: true
    },
    type: {
        type: String,
        enum: ['Quiz', 'Assignment', 'Practical Task', 'Discussion'],
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 200
    },
    instructions: {
        type: String,
        required: true,
        trim: true,
        maxlength: 5000
    },
    learningOutcomeIds: {
        type: [{ type: String, trim: true, maxlength: 100 }],
        default: [],
        validate: value => value.length <= 100
    },
    evidenceTypes: {
        type: [{
            type: String,
            enum: ['written', 'quiz', 'practical', 'project', 'oral', 'audio', 'observation', 'reflection', 'portfolio', 'photo', 'video']
        }],
        default: [],
        validate: value => value.length <= 20
    },
    rubricCriteria: {
        type: [rubricCriterionSchema],
        default: [],
        validate: value => value.length <= 20
    },
    quizQuestions: {
        type: [quizQuestionSchema],
        default: [],
        validate: value => value.length <= 100
    },
    dueDate: {
        type: Date,
        default: null
    },
    status: {
        type: String,
        enum: ['Draft', 'Published'],
        default: 'Draft'
    },
    publishedAt: {
        type: Date,
        default: null
    }
}, { timestamps: true });

courseActivitySchema.index({ course: 1, status: 1, type: 1 });
courseActivitySchema.index({ course: 1, instructor: 1, clientId: 1 }, { unique: true });

module.exports = mongoose.model('CourseActivity', courseActivitySchema, 'CourseActivities');
