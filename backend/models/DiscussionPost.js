const mongoose = require('mongoose');

const discussionPostSchema = new mongoose.Schema({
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
    author: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    parentPost: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'DiscussionPost',
        default: null
    },
    message: {
        type: String,
        required: true,
        trim: true,
        maxlength: 10000
    },
    status: {
        type: String,
        enum: ['visible', 'hidden', 'resolved'],
        default: 'visible'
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

discussionPostSchema.index({ activity: 1, status: 1, createdAt: 1 });
discussionPostSchema.index({ parentPost: 1, createdAt: 1 });
discussionPostSchema.index({ course: 1, isPreview: 1, createdAt: -1 });

module.exports = mongoose.model('DiscussionPost', discussionPostSchema, 'DiscussionPosts');
