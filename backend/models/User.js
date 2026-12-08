// models/User.js
const mongoose = require('mongoose');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const urlPattern = /^https?:\/\/\S+$/i;

function createStudentId(id) {
    return `AReL-${BigInt(`0x${id.toString()}`).toString()}`;
}

const userSchema = new mongoose.Schema({
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true,
        match: [emailPattern, 'Email must be a valid email address']
    },
    password: {
        type: String,
        // Allows local login to enforce passwords while letting OAuth bypass it
        required: function() {
            return !this.googleId && !this.facebookId;
        },
        minlength: [8, 'Password must be at least 8 characters long']
    },
    googleId: {
        type: String,
        unique: true,
        sparse: true
    },
    facebookId: {
        type: String,
        unique: true,
        sparse: true
    },
    name: {
        type: String,
        required: true,
        default: 'New User',
        trim: true,
        minlength: [2, 'Name must be at least 2 characters long']
    },
    firstName: { type: String, trim: true, maxlength: 100 },
    secondName: { type: String, trim: true, maxlength: 100 },
    lastName: { type: String, trim: true, maxlength: 100 },
    preferredName: { type: String, trim: true, maxlength: 100 },
    phoneNumber: { type: String, trim: true, maxlength: 30 },
    dateOfBirth: { type: Date },
    gender: {
        type: String,
        enum: ['Male', 'Female', 'Other', 'Prefer not to say']
    },
    countryOfBirth: { type: String, trim: true, maxlength: 100 },
    camp: {
        type: String,
        enum: ['Kakuma 1', 'Kakuma 2', 'Kakuma 3', 'Kakuma 4', 'Kalobeyei Village 1', 'Kalobeyei Village 2', 'Kalobeyei Village 3']
    },
    zone: { type: String, trim: true, maxlength: 100, match: [/^\d*$/, 'Zone must contain numbers only'] },
    block: { type: String, trim: true, maxlength: 100, match: [/^\d*$/, 'Block must contain numbers only'] },
    neighborhood: { type: String, trim: true, maxlength: 100, match: [/^\d*$/, 'Neighborhood must contain numbers only'] },
    household: { type: String, trim: true, maxlength: 100, match: [/^\d*$/, 'Household must contain numbers only'] },
    profilePicture: {
        type: String,
        default: ''
    },
    avatar: {
        type: String,
        trim: true,
        match: [urlPattern, 'Avatar must be a valid HTTP or HTTPS URL']
    },
    isActive: {
        type: Boolean,
        default: true
    },
    department: {
        type: String,
        default: 'Unassigned'
    },
    role: {
        type: String,
        enum: {
            values: ['admin', 'instructor', 'student'],
            message: '{VALUE} is not a valid role'
        },
        default: 'student'
    },
    studentId: {
        type: String,
        unique: true,
        sparse: true,
        immutable: true,
        match: /^AReL-\d+$/
    },
    enrolledCourses: {
        type: [String],
        default: []
    },
    className: {
        type: String,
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
    school: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'School',
        default: null
    },
    academicYear: {
        type: String,
        trim: true,
        maxlength: 30
    },
    classroom: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Classroom',
        default: null
    },
    enrollmentDate: {
        type: Date
    },
    checkedIn: {
        type: Boolean,
        default: false
    },
    otp: {
        type: String,
        default: null
    },
    otpExpiry: {
        type: Date,
        default: null
    },
    isVerified: {
        type: Boolean,
        default: false
    }
}, { timestamps: true });

userSchema.pre('validate', function() {
    if (this.role === 'student' && !this.studentId) {
        this.studentId = createStudentId(this._id);
    }
});

userSchema.index({ role: 1 });

const User = mongoose.model('User', userSchema, 'Users');
User.createStudentId = createStudentId;

module.exports = User;