const express = require('express');
const mongoose = require('mongoose');
const School = require('../models/School');
const Classroom = require('../models/Classroom');
const User = require('../models/User');
const Course = require('../models/Course');
const { parsePagination, getPaginationMetadata } = require('../Utils/pagination');
const { protect, authorize } = require('../middlewares/authMiddleware');

const router = express.Router();
router.use(protect);

const validIdList = values => Array.isArray(values)
    && values.length <= 500
    && values.every(value => mongoose.isValidObjectId(value))
    && new Set(values.map(String)).size === values.length;

const isValidDateOnly = value => value === null
    || value === undefined
    || (typeof value === 'string'
        && /^\d{4}-\d{2}-\d{2}$/.test(value)
        && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`))
        && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value);

const detachLearnersFromOtherClasses = async (learnerIds, currentClassroomId, session) => {
    if (!learnerIds.length) return;
    const previousClassesQuery = Classroom.find({
        _id: { $ne: currentClassroomId },
        learners: { $in: learnerIds }
    }).select('_id');
    if (session) previousClassesQuery.session(session);
    const previousClasses = await previousClassesQuery;
    if (previousClasses.length) {
        await Classroom.updateMany(
            { _id: { $in: previousClasses.map(classroom => classroom._id) } },
            { $pull: { learners: { $in: learnerIds } } },
            session ? { session } : undefined
        );
    }
};

const serializeClassroom = (classroom, includeAssignments = false) => ({
    id: String(classroom._id),
    schoolId: String(classroom.school._id || classroom.school),
    schoolName: classroom.school.name || '',
    academicYear: classroom.academicYear,
    grade: classroom.grade,
    learningAreas: classroom.learningAreas || [],
    competencyLevels: classroom.school?.competencyLevels || [],
    startDate: classroom.startDate ? classroom.startDate.toISOString().slice(0, 10) : null,
    endDate: classroom.endDate ? classroom.endDate.toISOString().slice(0, 10) : null,
    ...(includeAssignments ? {
        teacherIds: (classroom.teachers || []).map(String),
        learnerIds: (classroom.learners || []).map(String)
    } : {}),
    learnerCount: (classroom.learners || []).length
});

router.get('/schools', authorize('admin'), async (_req, res) => {
    try {
        const schools = await School.find().sort({ name: 1 }).select('name code academicYears activeAcademicYear competencyLevels');
        return res.status(200).json({ schools: schools.map(school => ({
            id: String(school._id),
            name: school.name,
            code: school.code,
            academicYears: school.academicYears,
            activeAcademicYear: school.activeAcademicYear,
            competencyLevels: school.competencyLevels || []
        })) });
    } catch (error) {
        console.error('Failed to fetch schools:', error);
        return res.status(500).json({ message: 'Could not fetch schools' });
    }
});

router.put('/schools/:schoolId/competency-levels', authorize('admin'), async (req, res) => {
    const levels = req.body?.competencyLevels;
    if (
        !mongoose.isValidObjectId(req.params.schoolId)
        || !Array.isArray(levels)
        || levels.length > 10
        || levels.some(level => (
            !level
            || typeof level.key !== 'string'
            || !/^[A-Za-z0-9_-]{1,60}$/.test(level.key)
            || typeof level.label !== 'string'
            || !level.label.trim()
            || level.label.length > 100
            || (level.description !== undefined && (typeof level.description !== 'string' || level.description.length > 1000))
        ))
        || new Set(levels.map(level => level.key)).size !== levels.length
    ) {
        return res.status(400).json({ message: 'Provide up to 10 competency descriptors with unique keys and labels' });
    }

    try {
        const school = await School.findByIdAndUpdate(
            req.params.schoolId,
            { $set: { competencyLevels: levels.map(level => ({
                key: level.key,
                label: level.label.trim(),
                description: typeof level.description === 'string' ? level.description.trim() : ''
            })) } },
            { new: true, runValidators: true }
        );
        if (!school) return res.status(404).json({ message: 'School not found' });
        return res.status(200).json({ competencyLevels: school.competencyLevels });
    } catch (error) {
        console.error('Failed to save school competency descriptors:', error);
        return res.status(500).json({ message: 'Could not save school competency descriptors' });
    }
});

router.post('/schools', authorize('admin'), async (req, res) => {
    const { name, code, academicYears = [], activeAcademicYear = '' } = req.body || {};
    if (
        typeof name !== 'string' || !name.trim() || name.trim().length > 160
        || typeof code !== 'string' || !/^[A-Za-z0-9_-]{2,40}$/.test(code.trim())
        || !Array.isArray(academicYears) || academicYears.length > 20
        || academicYears.some(year => typeof year !== 'string' || !year.trim() || year.trim().length > 30)
        || typeof activeAcademicYear !== 'string' || activeAcademicYear.length > 30
    ) {
        return res.status(400).json({ message: 'Provide a school name, unique school code, and valid academic years' });
    }

    try {
        const years = [...new Set(academicYears.map(year => year.trim()))];
        if (activeAcademicYear && !years.includes(activeAcademicYear.trim())) years.push(activeAcademicYear.trim());
        const school = await School.create({
            name: name.trim(),
            code: code.trim(),
            academicYears: years,
            activeAcademicYear: activeAcademicYear.trim()
        });
        return res.status(201).json({ school: { id: String(school._id), name: school.name, code: school.code, academicYears: school.academicYears, activeAcademicYear: school.activeAcademicYear } });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ message: 'A school with this code already exists' });
        console.error('Failed to create school:', error);
        return res.status(500).json({ message: 'Could not create school' });
    }
});

router.get('/classrooms', authorize('admin', 'instructor', 'student'), async (req, res) => {
    const pagination = parsePagination(req.query);
    if (!pagination) return res.status(400).json({ message: 'Provide a valid page and limit (1–100)' });

    try {
        const filter = req.user.role === 'instructor'
            ? { teachers: req.user._id }
            : req.user.role === 'student' ? { learners: req.user._id } : {};
        const [classrooms, total] = await Promise.all([
            Classroom.find(filter)
                .populate('school', 'name competencyLevels')
                .sort({ grade: 1 })
                .skip(pagination.skip)
                .limit(pagination.limit),
            Classroom.countDocuments(filter)
        ]);
        return res.status(200).json({
            classrooms: classrooms.map(classroom => serializeClassroom(classroom, req.user.role === 'admin')),
            pagination: getPaginationMetadata(pagination.page, pagination.limit, total)
        });
    } catch (error) {
        console.error('Failed to fetch assigned classrooms:', error);
        return res.status(500).json({ message: 'Could not fetch assigned classrooms' });
    }
});

router.post('/schools/:schoolId/classrooms', authorize('admin'), async (req, res) => {
    const {
        academicYear,
        grade,
        learningAreas = [],
        teachers = [],
        learners = [],
        startDate = null,
        endDate = null
    } = req.body || {};
    if (
        !mongoose.isValidObjectId(req.params.schoolId)
        || typeof academicYear !== 'string' || !academicYear.trim() || academicYear.trim().length > 30
        || !Number.isInteger(grade) || grade < 1 || grade > 9
        || !Array.isArray(learningAreas) || learningAreas.length > 30
        || learningAreas.some(area => typeof area !== 'string' || !area.trim() || area.trim().length > 120)
        || !validIdList(teachers) || !validIdList(learners)
        || !isValidDateOnly(startDate)
        || !isValidDateOnly(endDate)
        || (startDate && endDate && endDate < startDate)
    ) {
        return res.status(400).json({ message: 'Provide a valid academic year, cohort, cohort dates, learning areas, and user assignments' });
    }

    try {
        const school = await School.findOne({ name: 'AReL Campus' })
            || await School.findById(req.params.schoolId);
        if (!school) return res.status(404).json({ message: 'School not found' });
        if (school.academicYears.length && !school.academicYears.includes(academicYear.trim())) {
            return res.status(400).json({ message: 'Academic year is not configured for this school' });
        }
        const existingClassroom = await Classroom.findOne({
            school: school._id,
            academicYear: academicYear.trim(),
            grade
        });
        if (existingClassroom) {
            await existingClassroom.populate('school', 'name competencyLevels');
            return res.status(200).json({
                classroom: serializeClassroom(existingClassroom, true),
                reused: true
            });
        }

        const [teacherUsers, learnerUsers] = await Promise.all([
            User.find({ _id: { $in: teachers }, role: 'instructor' }).select('_id'),
            User.find({ _id: { $in: learners }, role: 'student' }).select('_id')
        ]);
        if (teacherUsers.length !== teachers.length || learnerUsers.length !== learners.length) {
            return res.status(400).json({ message: 'Assignments must reference existing instructors and learners' });
        }
        const classroom = await Classroom.create({
            school: school._id,
            academicYear: academicYear.trim(),
            grade,
            startDate: startDate ? new Date(`${startDate}T00:00:00.000Z`) : null,
            endDate: endDate ? new Date(`${endDate}T00:00:00.000Z`) : null,
            learningAreas: [...new Set(learningAreas.map(area => area.trim()))],
            teachers,
            learners
        });
        await detachLearnersFromOtherClasses(learners, classroom._id);
        await User.updateMany(
            { _id: { $in: learners } },
            { $set: { school: school._id, academicYear: classroom.academicYear, grade, classroom: classroom._id, className: `Cohort ${grade}` } }
        );
        await classroom.populate('school', 'name competencyLevels');
        return res.status(201).json({ classroom: serializeClassroom(classroom, true) });
    } catch (error) {
        if (error.code === 11000) {
            try {
                const school = await School.findOne({ name: 'AReL Campus' })
                    || await School.findById(req.params.schoolId);
                const existingClassroom = school && await Classroom.findOne({
                    school: school._id,
                    academicYear: academicYear.trim(),
                    grade
                });
                if (existingClassroom) {
                    await existingClassroom.populate('school', 'name competencyLevels');
                    return res.status(200).json({
                        classroom: serializeClassroom(existingClassroom, true),
                        reused: true
                    });
                }
            } catch (lookupError) {
                console.error('Could not find existing cohort after duplicate creation:', lookupError);
                return res.status(500).json({ message: 'Could not find existing cohort' });
            }
            return res.status(409).json({ message: 'This cohort already exists for the academic year' });
        }
        console.error('Failed to create classroom:', error);
        return res.status(500).json({ message: 'Could not create classroom' });
    }
});

router.put('/classrooms/:classroomId/assignments', authorize('admin'), async (req, res) => {
    const { teachers, learners } = req.body || {};
    if (!mongoose.isValidObjectId(req.params.classroomId) || !validIdList(teachers) || !validIdList(learners)) {
        return res.status(400).json({ message: 'Provide valid instructor and learner assignment lists' });
    }

    try {
        const session = await mongoose.startSession();
        let classroom;
        let responseStatus = 200;
        let responseBody;
        try {
            await session.withTransaction(async () => {
                const classroomQuery = Classroom.findById(req.params.classroomId).session(session);
                const currentClassroom = await classroomQuery;
                if (!currentClassroom) {
                    responseStatus = 404;
                    responseBody = { message: 'Classroom not found' };
                    return;
                }

                const teacherQuery = User.find({ _id: { $in: teachers }, role: 'instructor' }).select('_id').session(session);
                const learnerQuery = User.find({ _id: { $in: learners }, role: 'student' }).select('_id').session(session);
                const [teacherUsers, learnerUsers] = await Promise.all([teacherQuery, learnerQuery]);
                if (teacherUsers.length !== teachers.length || learnerUsers.length !== learners.length) {
                    responseStatus = 400;
                    responseBody = { message: 'Assignments must reference existing instructors and learners' };
                    return;
                }

                await detachLearnersFromOtherClasses(learners, currentClassroom._id, session);
                await User.updateMany(
                    { classroom: currentClassroom._id, _id: { $nin: learners } },
                    { $set: { school: null, academicYear: '', grade: null, classroom: null, className: '' } },
                    { session }
                );
                await User.updateMany(
                    { _id: { $in: learners } },
                    { $set: { school: currentClassroom.school, academicYear: currentClassroom.academicYear, grade: currentClassroom.grade, classroom: currentClassroom._id, className: `Cohort ${currentClassroom.grade}` } },
                    { session }
                );
                currentClassroom.teachers = teachers;
                currentClassroom.learners = learners;
                await currentClassroom.save({ session });
                classroom = currentClassroom;
            });
        } finally {
            await session.endSession();
        }

        if (responseStatus !== 200) return res.status(responseStatus).json(responseBody);
        await classroom.populate('school', 'name competencyLevels');
        return res.status(200).json({ classroom: serializeClassroom(classroom, true) });
    } catch (error) {
        console.error('Failed to update classroom assignments:', error);
        return res.status(500).json({ message: 'Could not update classroom assignments' });
    }
});

router.delete('/classrooms/:classroomId', authorize('admin'), async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.classroomId)) {
        return res.status(400).json({ message: 'Provide a valid cohort classroom ID' });
    }

    try {
        const session = await mongoose.startSession();
        let responseStatus = 200;
        let responseBody;
        try {
            await session.withTransaction(async () => {
                const classroom = await Classroom.findById(req.params.classroomId).session(session);
                if (!classroom) {
                    responseStatus = 404;
                    responseBody = { message: 'Cohort not found' };
                    return;
                }

                await User.updateMany(
                    { classroom: classroom._id },
                    { $set: { school: null, academicYear: '', grade: null, classroom: null, className: '' } },
                    { session }
                );
                await Course.updateMany(
                    { classrooms: classroom._id },
                    { $pull: { classrooms: classroom._id } },
                    { session }
                );
                await Classroom.deleteOne({ _id: classroom._id }, { session });
                responseBody = { deleted: true, id: String(classroom._id) };
            });
        } finally {
            await session.endSession();
        }

        if (responseStatus !== 200) return res.status(responseStatus).json(responseBody);
        return res.status(200).json(responseBody);
    } catch (error) {
        console.error('Failed to delete cohort:', error);
        return res.status(500).json({ message: 'Could not delete cohort' });
    }
});

module.exports = router;
