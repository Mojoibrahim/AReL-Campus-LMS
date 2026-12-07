const mongoose = require('mongoose');

const classroomSchema = new mongoose.Schema({
    school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    academicYear: { type: String, required: true, trim: true, maxlength: 30 },
    startDate: { type: Date, default: null },
    endDate: {
        type: Date,
        default: null,
        validate: {
            validator(value) {
                return !value || !this.startDate || value >= this.startDate;
            },
            message: 'Cohort end date must be on or after its start date'
        }
    },
    grade: {
        type: Number,
        required: true,
        min: 1,
        max: 9,
        validate: Number.isInteger
    },
    stream: { type: String, required: true, trim: true, maxlength: 60 },
    learningAreas: {
        type: [{ type: String, trim: true, maxlength: 120 }],
        default: [],
        validate: areas => areas.length <= 30
    },
    teachers: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        default: []
    },
    learners: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        default: []
    }
}, { timestamps: true });

classroomSchema.index({ school: 1, academicYear: 1, grade: 1, stream: 1 }, { unique: true });
classroomSchema.index({ teachers: 1, school: 1, academicYear: 1 });
classroomSchema.index({ learners: 1, academicYear: 1 });

module.exports = mongoose.model('Classroom', classroomSchema, 'Classrooms');
