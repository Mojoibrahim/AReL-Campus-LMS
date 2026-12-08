// routes/authRoutes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const User = require('../models/User');
const { registerUser, loginUser, verifyOTP, getOAuthSession } = require('../controllers/authController');
const { protect, authorize } = require('../middlewares/authMiddleware');

const uploadProfilePicture = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 3 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
            return callback(new Error('Profile picture must be a JPEG, PNG, or WebP image'));
        }
        callback(null, true);
    }
}).single('profilePicture');

const parseProfilePicture = (req, res, next) => {
    uploadProfilePicture(req, res, (error) => {
        if (!error) return next();
        const status = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        return res.status(status).json({ message: error.message });
    });
};

// Public Routes
router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/verify-otp', verifyOTP);
router.get('/oauth-session', getOAuthSession);

router.put('/profile', protect, parseProfilePicture, async(req, res) => {
    try {
        if (req.user.role === 'student') {
            const textFields = {
                firstName: 100,
                secondName: 100,
                lastName: 100,
                preferredName: 100,
                phoneNumber: 30,
                countryOfBirth: 100,
                zone: 100,
                block: 100,
                neighborhood: 100,
                household: 100
            };
            const studentDetails = {};
            for (const [field, maxLength] of Object.entries(textFields)) {
                const value = typeof req.body[field] === 'string' ? req.body[field].trim() : '';
                if (value.length > maxLength) {
                    return res.status(400).json({ message: `${field} must be ${maxLength} characters or fewer` });
                }
                if (['zone', 'block', 'neighborhood', 'household'].includes(field) && value && !/^\d+$/.test(value)) {
                    return res.status(400).json({ message: `${field} must contain numbers only` });
                }
                studentDetails[field] = value;
            }

            const genderOptions = ['Male', 'Female', 'Other', 'Prefer not to say'];
            const gender = typeof req.body.gender === 'string' ? req.body.gender.trim() : '';
            if (gender && !genderOptions.includes(gender)) {
                return res.status(400).json({ message: 'Select a valid gender' });
            }

            const campOptions = ['Kakuma 1', 'Kakuma 2', 'Kakuma 3', 'Kakuma 4', 'Kalobeyei Village 1', 'Kalobeyei Village 2', 'Kalobeyei Village 3'];
            const camp = typeof req.body.camp === 'string' ? req.body.camp.trim() : '';
            if (camp && !campOptions.includes(camp)) {
                return res.status(400).json({ message: 'Select a valid camp' });
            }

            const dateOfBirth = typeof req.body.dateOfBirth === 'string' ? req.body.dateOfBirth.trim() : '';
            if (dateOfBirth && (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(Date.parse(`${dateOfBirth}T00:00:00.000Z`)) || new Date(`${dateOfBirth}T00:00:00.000Z`).toISOString().slice(0, 10) !== dateOfBirth)) {
                return res.status(400).json({ message: 'Enter a valid date of birth' });
            }
            studentDetails.dateOfBirth = dateOfBirth || null;
            studentDetails.gender = gender || null;
            studentDetails.camp = camp || null;
            if (!camp.startsWith('Kakuma')) {
                studentDetails.zone = '';
                studentDetails.block = '';
            }
            if (!camp.startsWith('Kalobeyei')) {
                studentDetails.neighborhood = '';
                studentDetails.household = '';
            }

            const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
            if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return res.status(400).json({ message: 'Enter a valid primary email address' });
            }
            const existingUser = await User.findOne({ email, _id: { $ne: req.user._id } });
            if (existingUser) {
                return res.status(409).json({ message: 'This email address is already in use' });
            }

            req.user.set(studentDetails);
            req.user.email = email;
            const fullName = [studentDetails.firstName, studentDetails.secondName, studentDetails.lastName]
                .filter(Boolean)
                .join(' ');
            if (fullName.length > 100) {
                return res.status(400).json({ message: 'First, second, and last names must total 100 characters or fewer' });
            }
            if (fullName) req.user.name = fullName;
        } else {
            const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
            const department = typeof req.body.department === 'string' ? req.body.department.trim() : '';

            if (!name || name.length > 100) {
                return res.status(400).json({ message: 'Name must be between 1 and 100 characters' });
            }
            if (!department || department.length > 100) {
                return res.status(400).json({ message: 'Department must be between 1 and 100 characters' });
            }

            req.user.name = name;
            req.user.department = department;
        }
        if (req.file) {
            req.user.profilePicture = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
        }
        await req.user.save();

        return res.status(200).json({
            message: 'Profile updated successfully',
            user: {
                id: req.user._id,
                email: req.user.email,
                name: req.user.name,
                role: req.user.role,
                department: req.user.department,
                profilePicture: req.user.profilePicture,
                firstName: req.user.firstName,
                secondName: req.user.secondName,
                lastName: req.user.lastName,
                preferredName: req.user.preferredName,
                phoneNumber: req.user.phoneNumber,
                dateOfBirth: req.user.dateOfBirth,
                gender: req.user.gender,
                countryOfBirth: req.user.countryOfBirth,
                camp: req.user.camp,
                zone: req.user.zone,
                block: req.user.block,
                neighborhood: req.user.neighborhood,
                household: req.user.household,
                grade: req.user.grade ?? null,
                className: req.user.className || '',
                academicYear: req.user.academicYear || ''
            }
        });
    } catch (error) {
        if (error.code === 11000 && error.keyPattern?.email) {
            return res.status(409).json({ message: 'This email address is already in use' });
        }
        console.error('Error updating profile:', error);
        return res.status(500).json({ message: 'Failed to update profile' });
    }
});

router.post('/logout', (req, res) => {
    if (req.session) {
        req.session.destroy(() => {
            res.clearCookie('connect.sid');
            return res.status(200).json({ message: 'Successfully logged out' });
        });
    } else {
        res.clearCookie('connect.sid');
        return res.status(200).json({ message: 'Logged out successfully' });
    }
});

// Admin-Only Routes
router.get('/admin/users', protect, authorize('admin'), async(req, res) => {
    try {
        const studentsWithoutIds = await User.find({
            role: 'student',
            studentId: { $in: [null, ''] }
        }).select('_id').lean();
        if (studentsWithoutIds.length) {
            await User.collection.bulkWrite(studentsWithoutIds.map(({ _id }) => ({
                updateOne: {
                    filter: { _id, studentId: { $in: [null, ''] } },
                    update: { $set: { studentId: User.createStudentId(_id) } }
                }
            })));
        }

        const users = await User.find().select('name email phoneNumber role studentId grade className school academicYear classroom enrollmentDate');
        res.status(200).json(users);
    } catch (err) {
        res.status(500).json({ message: 'Failed to fetch users' });
    }
});

// Instructor & Admin Shared Routes
router.get('/courses/manage', protect, authorize('instructor', 'admin'), (req, res) => {
    res.json({ message: 'Instructor course management dashboard content' });
});

// Student, Instructor, & Admin Accessible Route
router.get('/student/profile', protect, authorize('student', 'instructor', 'admin'), (req, res) => {
    res.json({ message: `Access granted for ${req.user.role}`, user: req.user });
});

module.exports = router;