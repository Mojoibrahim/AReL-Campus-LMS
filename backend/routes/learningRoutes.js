const express = require('express');
const mongoose = require('mongoose');
const { isDeepStrictEqual } = require('node:util');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const multer = require('multer');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const CourseActivity = require('../models/CourseActivity');
const Submission = require('../models/Submission');
const QuizAttempt = require('../models/QuizAttempt');
const DiscussionPost = require('../models/DiscussionPost');
const AttendanceRecord = require('../models/AttendanceRecord');
const Classroom = require('../models/Classroom');
const User = require('../models/User');
const { parsePagination, getPaginationMetadata } = require('../Utils/pagination');
const { protect, authorize } = require('../middlewares/authMiddleware');

const router = express.Router();
router.use(protect);

const asObjectId = value => String(value);
const makeSlug = value => value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'course';

const normalizeCourseUnits = units => units.map(unit => ({
    ...unit,
    modules: (Array.isArray(unit.modules) ? unit.modules : []).map(module => ({
        ...module,
        topics: (Array.isArray(module.topics) ? module.topics : []).map((topic, index) => {
            const value = typeof topic === 'string'
                ? { title: topic }
                : topic && typeof topic === 'object' && !Array.isArray(topic) ? topic : {};
            return {
                title: typeof value.title === 'string' && value.title.trim()
                    ? value.title.trim()
                    : typeof value.name === 'string' && value.name.trim() ? value.name.trim() : `Topic ${index + 1}`,
                type: ['lesson', 'reading', 'video', 'audio', 'activity', 'download'].includes(value.type) ? value.type : 'lesson',
                content: [value.content, value.description, value.text].find(item => typeof item === 'string') || '',
                contentUrl: typeof value.contentUrl === 'string' ? value.contentUrl : typeof value.resourceUrl === 'string' ? value.resourceUrl : '',
                language: typeof value.language === 'string' ? value.language : '',
                estimatedMinutes: Number.isInteger(value.estimatedMinutes) ? value.estimatedMinutes : null,
                downloadable: Boolean(value.downloadable)
            };
        })
    }))
}));

const serializeCourse = (course, learnerCounts, useCatalogId = false) => ({
    id: useCatalogId ? (course.catalogId || asObjectId(course._id)) : (course.sourceId || course.catalogId || asObjectId(course._id)),
    catalogId: course.catalogId || asObjectId(course._id),
    serverId: asObjectId(course._id),
    title: course.title,
    description: course.description,
    category: course.category,
    grade: course.grade ?? null,
    learningArea: course.learningArea || '',
    school: course.school ? asObjectId(course.school._id || course.school) : null,
    academicYear: course.academicYear || '',
    classrooms: (course.classrooms || []).map(classroom => asObjectId(classroom._id || classroom)),
    curriculum: course.curriculum || {},
    isDemo: Boolean(course.isDemo),
    price: course.price,
    thumbnail: course.thumbnail,
    status: !course.catalogId && course.isPublished ? 'published' : (course.status || (course.isPublished ? 'published' : 'draft')),
    visibility: course.visibility || (!course.catalogId && course.isPublished ? 'Public' : 'Private'),
    color: course.color || 'violet',
    initials: course.initials || course.title.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase(),
    learners: learnerCounts.get(asObjectId(course._id)) || 0,
    completion: course.completion || 0,
    lessons: course.lessons || 0,
    units: course.units || []
});

const getLearnerCounts = async courses => {
    if (!courses.length) return new Map();
    const counts = await Enrollment.aggregate([
        { $match: { course: { $in: courses.map(course => course._id) } } },
        { $group: { _id: '$course', count: { $sum: 1 } } }
    ]);
    return new Map(counts.map(item => [asObjectId(item._id), item.count]));
};

const findCourseByCatalogId = async catalogId => {
    const identifiers = [{ catalogId }];
    if (mongoose.isValidObjectId(catalogId)) identifiers.push({ _id: catalogId });
    return Course.findOne({ $or: identifiers });
};

const findOwnedCourse = async (catalogId, user) => {
    const identifiers = [{ catalogId }];
    if (mongoose.isValidObjectId(catalogId)) identifiers.push({ _id: catalogId });
    const course = await Course.findOne({ $or: identifiers });
    if (!course || user.role === 'admin' || course.instructor.equals(user._id)) return course;
    if (course.classrooms?.length && await Classroom.exists({ _id: { $in: course.classrooms }, teachers: user._id })) {
        return course;
    }
    return null;
};

const learnerHasCoursePlacement = (user, course) => {
    if (course.grade != null && user.grade !== course.grade) return false;
    if (course.school && !course.school.equals(user.school)) return false;
    if (course.academicYear && user.academicYear !== course.academicYear) return false;
    if (course.classrooms?.length && !course.classrooms.some(classroom => classroom.equals(user.classroom))) return false;
    return true;
};

const learnerCoursePlacementFilter = user => {
    const conditions = [
        { $or: [{ grade: null }, { grade: user.grade ?? null }] },
        { $or: [{ school: null }, { school: user.school ?? null }] },
        {
            $or: [
                { academicYear: null },
                { academicYear: '' },
                ...(user.academicYear ? [{ academicYear: user.academicYear }] : [])
            ]
        },
        {
            $or: [
                { classrooms: { $exists: false } },
                { classrooms: { $size: 0 } },
                ...(user.classroom ? [{ classrooms: user.classroom }] : [])
            ]
        }
    ];
    return { $and: conditions };
};

const comparableValue = value => {
    if (value === null || value === undefined || typeof value !== 'object') return value;
    if (value instanceof mongoose.Types.ObjectId) return String(value);
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map(comparableValue);
    const plainValue = typeof value.toObject === 'function'
        ? value.toObject({ depopulate: true })
        : value;
    return Object.fromEntries(Object.keys(plainValue)
        .filter(key => !['_id', '__v', 'createdAt', 'updatedAt'].includes(key) && plainValue[key] !== undefined)
        .sort()
        .map(key => [key, comparableValue(plainValue[key])]));
};

const courseUpdateIsUnchanged = (existing, update) => Object.entries(update).every(([key, value]) => {
    const currentValue = key === 'units' ? normalizeCourseUnits(existing[key] || []) : existing[key];
    return isDeepStrictEqual(comparableValue(currentValue), comparableValue(value));
});

const getInstructorCourseLearnerIds = async (course, instructor) => {
    if (!course.classrooms?.length) return null;
    const assignedClassrooms = await Classroom.find({
        _id: { $in: course.classrooms },
        teachers: instructor._id
    }).select('learners');
    return assignedClassrooms.flatMap(classroom => classroom.learners);
};

const parseDateOnly = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const parseQuizQuestions = questions => {
    if (!Array.isArray(questions) || questions.length > 100) {
        return { error: 'Quiz questions must be an array of up to 100 questions' };
    }

    const parsedQuestions = [];
    for (const question of questions) {
        if (
            !question
            || typeof question.prompt !== 'string'
            || !question.prompt.trim()
            || question.prompt.trim().length > 2000
            || !Array.isArray(question.options)
            || question.options.length < 2
            || question.options.length > 10
        ) {
            return { error: 'Each quiz question requires a prompt and between 2 and 10 options' };
        }

        const options = [];
        for (const option of question.options) {
            if (
                !option
                || typeof option.text !== 'string'
                || !option.text.trim()
                || option.text.trim().length > 300
                || typeof option.isCorrect !== 'boolean'
            ) {
                return { error: 'Each quiz option requires text and a correct-answer selection' };
            }
            options.push({
                ...(mongoose.isValidObjectId(option.id) ? { _id: option.id } : {}),
                text: option.text.trim(),
                isCorrect: option.isCorrect
            });
        }

        if (options.filter(option => option.isCorrect).length !== 1) {
            return { error: 'Each quiz question must have exactly one correct option' };
        }
        parsedQuestions.push({
            ...(mongoose.isValidObjectId(question.id) ? { _id: question.id } : {}),
            prompt: question.prompt.trim(),
            options
        });
    }
    return { questions: parsedQuestions };
};

const serializeQuizQuestions = (questions, includeAnswers) => questions.map(question => ({
    id: asObjectId(question._id),
    prompt: question.prompt,
    options: question.options.map(option => ({
        id: asObjectId(option._id),
        text: option.text,
        ...(includeAnswers ? { isCorrect: option.isCorrect } : {})
    }))
}));

const parseRubricCriteria = criteria => {
    if (!Array.isArray(criteria) || criteria.length > 20) {
        return { error: 'Rubrics must contain an array of up to 20 criteria' };
    }

    const ids = new Set();
    const parsedCriteria = [];
    for (const criterion of criteria) {
        if (
            !criterion
            || typeof criterion.id !== 'string'
            || !criterion.id.trim()
            || criterion.id.trim().length > 100
            || ids.has(criterion.id.trim())
            || typeof criterion.label !== 'string'
            || !criterion.label.trim()
            || criterion.label.trim().length > 120
            || (criterion.description !== undefined && (
                typeof criterion.description !== 'string' || criterion.description.length > 1000
            ))
            || (!Array.isArray(criterion.performanceLevels) && !Number.isInteger(criterion.maxScore))
            || (Array.isArray(criterion.performanceLevels) && !criterion.performanceLevels.length && !Number.isInteger(criterion.maxScore))
            || (criterion.performanceLevels?.length
                ? criterion.performanceLevels.length > 10
                    || criterion.performanceLevels.some(level => (
                        !level
                        || typeof level.key !== 'string'
                        || !level.key.trim()
                        || typeof level.label !== 'string'
                        || !level.label.trim()
                        || level.label.length > 100
                        || (level.description !== undefined && (typeof level.description !== 'string' || level.description.length > 1000))
                    ))
                    || new Set(criterion.performanceLevels.map(level => level.key.trim())).size !== criterion.performanceLevels.length
                : criterion.maxScore < 1 || criterion.maxScore > 10)
        ) {
            return { error: 'Each rubric criterion requires a unique id, label, and either a maximum score or valid performance levels' };
        }

        ids.add(criterion.id.trim());
        parsedCriteria.push({
            id: criterion.id.trim(),
            label: criterion.label.trim(),
            description: typeof criterion.description === 'string' ? criterion.description.trim() : '',
            maxScore: Number.isInteger(criterion.maxScore) ? criterion.maxScore : 4,
            ...(criterion.performanceLevels?.length ? {
                performanceLevels: criterion.performanceLevels.map(level => ({
                    key: level.key.trim(),
                    label: level.label.trim(),
                    description: typeof level.description === 'string' ? level.description.trim() : ''
                }))
            } : {})
        });
    }
    return { criteria: parsedCriteria };
};

const serializeRubricCriteria = criteria => (criteria || []).map(criterion => ({
    id: criterion.id,
    label: criterion.label,
    description: criterion.description || '',
    maxScore: criterion.maxScore,
    ...((criterion.performanceLevels || []).length ? {
        performanceLevels: criterion.performanceLevels.map(level => ({
            key: level.key,
            label: level.label,
            description: level.description || ''
        }))
    } : {})
}));

const submissionUploadDirectory = path.join(__dirname, '..', 'uploads', 'submissions');
fs.mkdirSync(submissionUploadDirectory, { recursive: true });

const allowedSubmissionTypes = new Map([
    ['.pdf', new Set(['application/pdf'])],
    ['.doc', new Set(['application/msword'])],
    ['.docx', new Set(['application/vnd.openxmlformats-officedocument.wordprocessingml.document'])],
    ['.ppt', new Set(['application/vnd.ms-powerpoint'])],
    ['.pptx', new Set(['application/vnd.openxmlformats-officedocument.presentationml.presentation'])],
    ['.txt', new Set(['text/plain'])],
    ['.zip', new Set(['application/zip', 'application/x-zip-compressed'])],
    ['.jpg', new Set(['image/jpeg'])],
    ['.jpeg', new Set(['image/jpeg'])],
    ['.png', new Set(['image/png'])],
    ['.webp', new Set(['image/webp'])],
    ['.mp3', new Set(['audio/mpeg'])],
    ['.m4a', new Set(['audio/mp4', 'audio/x-m4a'])],
    ['.wav', new Set(['audio/wav', 'audio/x-wav'])],
    ['.ogg', new Set(['audio/ogg', 'application/ogg'])],
    ['.webm', new Set(['audio/webm', 'video/webm'])],
]);

const submissionUpload = multer({
    storage: multer.diskStorage({
        destination: submissionUploadDirectory,
        filename: (req, file, callback) => {
            callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
        }
    }),
    limits: { fileSize: 15 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        if (!allowedSubmissionTypes.get(extension)?.has(file.mimetype)) {
            return callback(new Error('Upload a document, image, audio, or WebM evidence file'));
        }
        return callback(null, true);
    }
});

const handleSubmissionUpload = (req, res, next) => {
    submissionUpload.single('file')(req, res, error => {
        if (!error) return next();
        if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({ message: 'Submission files must be 15 MB or smaller' });
        }
        console.error('Rejected assignment upload:', error);
        return res.status(400).json({ message: error.message || 'Assignment file could not be uploaded' });
    });
};

const serializePerson = person => person && person._id
    ? { id: asObjectId(person._id), name: person.name || 'Learner', email: person.email || '' }
    : null;

const serializeSubmission = submission => {
    const activity = submission.activity && submission.activity._id ? submission.activity : null;
    return {
        id: asObjectId(submission._id),
        activityId: activity ? asObjectId(activity._id) : submission.activity ? asObjectId(submission.activity) : '',
        activityTitle: activity?.title || submission.assignmentTitle || 'Assignment',
        type: activity?.type || 'Assignment',
        student: serializePerson(submission.student),
        responseText: submission.responseText || '',
        file: submission.file ? {
            originalName: submission.file.originalName,
            mimeType: submission.file.mimeType,
            size: submission.file.size,
            downloadUrl: `/api/learning/submissions/${asObjectId(submission._id)}/file`
        } : null,
        rubricCriteria: serializeRubricCriteria(submission.rubricCriteria),
        rubricScores: (submission.rubricScores || []).map(score => ({
            criterionId: score.criterionId,
            score: score.score,
            ...(score.levelKey ? { levelKey: score.levelKey } : {})
        })),
        evidenceType: submission.evidenceType || 'written',
        grade: submission.grade,
        feedback: submission.feedback || '',
        status: submission.status,
        submittedAt: submission.submittedAt
    };
};

const serializeQuizAttempt = attempt => {
    const activity = attempt.activity && attempt.activity._id ? attempt.activity : null;
    return {
        id: asObjectId(attempt._id),
        activityId: activity ? asObjectId(activity._id) : asObjectId(attempt.activity),
        activityTitle: activity?.title || 'Quiz',
        student: serializePerson(attempt.student),
        answers: attempt.answers.map(answer => ({
            questionId: asObjectId(answer.questionId),
            optionId: asObjectId(answer.optionId)
        })),
        attemptNumber: attempt.attemptNumber,
        score: attempt.score,
        learningOutcomeIds: activity?.learningOutcomeIds || [],
        submittedAt: attempt.submittedAt
    };
};

const serializeDiscussionPost = post => {
    const activity = post.activity && post.activity._id ? post.activity : null;
    const author = serializePerson(post.author);
    return {
        id: asObjectId(post._id),
        activityId: activity ? asObjectId(activity._id) : asObjectId(post.activity),
        activityTitle: activity?.title || 'Discussion',
        author,
        authorRole: post.author?.role || '',
        parentPostId: post.parentPost ? asObjectId(post.parentPost._id || post.parentPost) : null,
        message: post.message,
        status: post.status,
        createdAt: post.createdAt
    };
};

const serializeCourseActivity = (activity, includeAnswers) => ({
    id: activity.clientId,
    serverId: asObjectId(activity._id),
    type: activity.type,
    title: activity.title,
    instructions: activity.instructions,
    dueDate: activity.dueDate ? activity.dueDate.toISOString().slice(0, 10) : '',
    status: activity.status,
    publishedAt: activity.publishedAt,
    learningOutcomeIds: activity.learningOutcomeIds || [],
    evidenceTypes: activity.evidenceTypes || [],
    quizQuestions: serializeQuizQuestions(activity.quizQuestions || [], includeAnswers),
    rubricCriteria: serializeRubricCriteria(activity.rubricCriteria)
});

const loadPublishedActivityForStudent = type => async (req, res, next) => {
    try {
        const course = await findCourseByCatalogId(req.params.catalogId);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        const enrollment = await Enrollment.exists({ course: course._id, student: req.user._id });
        if (!enrollment) return res.status(403).json({ message: 'Enroll in this course to participate in its activities' });
        if (!learnerHasCoursePlacement(req.user, course)) {
            return res.status(403).json({ message: 'This course is not assigned to your grade and school placement' });
        }
        if (!mongoose.isValidObjectId(req.params.activityId)) {
            return res.status(404).json({ message: 'Activity not found' });
        }
        const activityTypes = Array.isArray(type) ? type : [type];
        const activity = await CourseActivity.findOne({
            _id: req.params.activityId,
            course: course._id,
            type: activityTypes.length === 1 ? activityTypes[0] : { $in: activityTypes },
            status: 'Published'
        });
        if (!activity) return res.status(404).json({ message: 'Published activity not found' });
        req.activityCourse = course;
        req.courseActivity = activity;
        return next();
    } catch (error) {
        console.error('Failed to validate student course activity:', error);
        return res.status(500).json({ message: 'Could not validate this course activity' });
    }
};

router.get('/courses/mine', authorize('instructor', 'admin'), async (req, res) => {
    const pagination = parsePagination(req.query);
    if (!pagination) return res.status(400).json({ message: 'Provide a valid page and limit (1–100)' });

    try {
        const assignedClassrooms = req.user.role === 'admin'
            ? []
            : await Classroom.find({ teachers: req.user._id }).distinct('_id');
        const filter = req.user.role === 'admin'
            ? {}
            : { $or: [{ instructor: req.user._id }, { classrooms: { $in: assignedClassrooms } }] };
        const [courses, total] = await Promise.all([
            Course.find(filter).sort({ createdAt: 1 }).skip(pagination.skip).limit(pagination.limit),
            Course.countDocuments(filter)
        ]);
        const learnerCounts = await getLearnerCounts(courses);
        return res.status(200).json({
            courses: courses.map(course => ({
                ...serializeCourse(course, learnerCounts),
                isManagedByMe: req.user.role === 'admin' || course.instructor.equals(req.user._id)
            })),
            pagination: getPaginationMetadata(pagination.page, pagination.limit, total)
        });
    } catch (error) {
        console.error('Failed to fetch instructor courses:', error);
        return res.status(500).json({ message: 'Failed to fetch instructor courses' });
    }
});

router.delete('/courses/:catalogId', authorize('instructor'), async (req, res) => {
    try {
        const course = await Course.findOne({
            catalogId: req.params.catalogId,
            instructor: req.user._id
        });
        if (!course) return res.status(404).json({ message: 'Course not found' });
        if (course.status !== 'draft' || course.isPublished) {
            return res.status(409).json({ message: 'Only draft courses can be deleted' });
        }

        const linkedRecords = await Promise.all([
            Enrollment.exists({ course: course._id }),
            CourseActivity.exists({ course: course._id }),
            AttendanceRecord.exists({ course: course._id })
        ]);
        if (linkedRecords.some(Boolean)) {
            return res.status(409).json({ message: 'Draft courses with learner or activity data cannot be deleted' });
        }

        await Course.deleteOne({ _id: course._id });
        return res.status(200).json({ message: 'Draft course deleted' });
    } catch (error) {
        console.error('Failed to delete instructor course draft:', error);
        return res.status(500).json({ message: 'Failed to delete course draft' });
    }
});

router.put('/courses/catalog', authorize('instructor', 'admin'), async (req, res) => {
    const inputs = req.body?.courses;
    if (!Array.isArray(inputs) || inputs.length > 100) {
        return res.status(400).json({ message: 'Provide up to 100 courses to synchronize' });
    }

    for (const course of inputs) {
        if (
            !course
            || typeof course.id !== 'string'
            || !course.id.trim()
            || typeof course.title !== 'string'
            || !course.title.trim()
            || course.title.trim().length > 100
            || typeof course.category !== 'string'
            || !course.category.trim()
            || course.category.trim().length > 100
        ) {
            return res.status(400).json({ message: 'Each course requires an id, title, and category' });
        }
        if (!['draft', 'published', 'archived'].includes(course.status)) {
            return res.status(400).json({ message: `Invalid status for course '${course.title}'` });
        }
        if (!['Public', 'Private'].includes(course.visibility)) {
            return res.status(400).json({ message: `Invalid visibility for course '${course.title}'` });
        }
        if (
            course.grade !== undefined
            && course.grade !== null
            && course.grade !== ''
            && (
                !['number', 'string'].includes(typeof course.grade)
                || !Number.isInteger(Number(course.grade))
                || Number(course.grade) < 1
                || Number(course.grade) > 9
            )
        ) {
            return res.status(400).json({ message: `Grade for course '${course.title}' must be a whole number from 1 to 9` });
        }
        if (
            Object.prototype.hasOwnProperty.call(course, 'learningArea')
            && (typeof course.learningArea !== 'string' || course.learningArea.trim().length > 120)
        ) {
            return res.status(400).json({ message: `Learning area for course '${course.title}' must be 120 characters or fewer` });
        }
        if (Object.prototype.hasOwnProperty.call(course, 'curriculum')) {
            const metadata = course.curriculum;
            if (
                !metadata || typeof metadata !== 'object' || Array.isArray(metadata)
                || ['framework', 'authority', 'version', 'sourceReference', 'sourceUrl', 'license'].some(field => (
                    metadata[field] !== undefined
                    && (typeof metadata[field] !== 'string'
                        || metadata[field].length > ({ framework: 100, authority: 100, version: 100, sourceReference: 500, sourceUrl: 2048, license: 200 }[field])
                )))
                || (metadata.sourceUrl && !/^https?:\/\/\S+$/i.test(metadata.sourceUrl))
            ) {
                return res.status(400).json({ message: `Curriculum source metadata for course '${course.title}' is invalid` });
            }
        }
        if (Object.prototype.hasOwnProperty.call(course, 'isDemo') && typeof course.isDemo !== 'boolean') {
            return res.status(400).json({ message: `Demo status for course '${course.title}' must be true or false` });
        }
        if (
            Object.prototype.hasOwnProperty.call(course, 'classrooms')
            && (!Array.isArray(course.classrooms) || course.classrooms.length > 100
                || course.classrooms.some(id => !mongoose.isValidObjectId(id)))
        ) {
            return res.status(400).json({ message: `Classroom assignments for course '${course.title}' are invalid` });
        }
    }

    try {
        const catalogIds = [...new Set(inputs.map(input => `${req.user._id}:${input.id.trim()}`))];
        const classroomIds = [...new Set(inputs.flatMap(input => (
            Object.prototype.hasOwnProperty.call(input, 'classrooms') ? input.classrooms.map(String) : []
        )))];
        const classroomFilter = { _id: { $in: classroomIds } };
        if (req.user.role !== 'admin') classroomFilter.teachers = req.user._id;
        const assignedClassrooms = classroomIds.length ? await Classroom.find(classroomFilter) : [];
        const classroomsById = new Map(assignedClassrooms.map(classroom => [asObjectId(classroom._id), classroom]));
        const updatesByCatalogId = new Map();

        for (const input of inputs) {
            let placement = {};
            if (Object.prototype.hasOwnProperty.call(input, 'classrooms')) {
                const classroomIds = [...new Set(input.classrooms.map(String))];
                const classrooms = classroomIds.map(id => classroomsById.get(id)).filter(Boolean);
                if (classrooms.length !== classroomIds.length) {
                    return res.status(403).json({ message: `You can only assign course '${input.title}' to your classrooms` });
                }
                if (classrooms.some(classroom => (
                    (input.grade != null && input.grade !== '' && classroom.grade !== Number(input.grade))
                    || (input.learningArea && classroom.learningAreas.length && !classroom.learningAreas.includes(input.learningArea.trim()))
                    || classrooms[0] && (
                        !classroom.school.equals(classrooms[0].school)
                        || classroom.academicYear !== classrooms[0].academicYear
                    )
                ))) {
                    return res.status(400).json({ message: `Course '${input.title}' must match its assigned classes' school, year, grade, and learning area` });
                }
                placement = classrooms.length ? {
                    school: classrooms[0].school,
                    academicYear: classrooms[0].academicYear,
                    classrooms: classroomIds
                } : { school: null, academicYear: '', classrooms: [] };
            }
            const sourceId = input.id.trim();
            const title = input.title.trim();
            const catalogId = `${req.user._id}:${sourceId}`;
            const safeSourceId = makeSlug(sourceId);
            const slug = `${makeSlug(title)}-${req.user._id}-${safeSourceId}`;
            const status = input.status;
            const visibility = input.visibility;
            const update = {
                catalogId,
                sourceId,
                title,
                slug,
                description: typeof input.description === 'string' && input.description.trim()
                    ? input.description.trim()
                    : `${title} course`,
                instructor: req.user._id,
                category: input.category.trim(),
                ...(Object.prototype.hasOwnProperty.call(input, 'grade')
                    ? { grade: input.grade === '' || input.grade === null ? null : Number(input.grade) }
                    : {}),
                ...(Object.prototype.hasOwnProperty.call(input, 'learningArea')
                    ? { learningArea: typeof input.learningArea === 'string' ? input.learningArea.trim() : '' }
                    : {}),
                ...(Object.prototype.hasOwnProperty.call(input, 'curriculum')
                    ? { curriculum: input.curriculum }
                    : {}),
                ...(Object.prototype.hasOwnProperty.call(input, 'isDemo')
                    ? { isDemo: input.isDemo }
                    : {}),
                ...placement,
                price: Number.isFinite(Number(input.price)) ? Math.max(0, Number(input.price)) : 0,
                thumbnail: typeof input.thumbnail === 'string' ? input.thumbnail.trim() : '',
                isPublished: status === 'published' && visibility === 'Public',
                status,
                visibility,
                color: typeof input.color === 'string' ? input.color : 'violet',
                initials: typeof input.initials === 'string' ? input.initials : '',
                completion: Number.isFinite(Number(input.completion)) ? Math.min(100, Math.max(0, Number(input.completion))) : 0,
                lessons: Number.isFinite(Number(input.lessons)) ? Math.max(0, Number(input.lessons)) : 0,
                units: Array.isArray(input.units) ? normalizeCourseUnits(input.units) : []
            };
            const courseFilter = {
                instructor: req.user._id,
                $or: [{ catalogId }]
            };
            if (mongoose.isValidObjectId(sourceId)) courseFilter.$or.push({ _id: sourceId });
            if (mongoose.isValidObjectId(input.serverId)) courseFilter.$or.push({ _id: input.serverId });
            updatesByCatalogId.set(catalogId, { courseFilter, update, sourceId, serverId: input.serverId });
        }

        const existingIds = [...new Set(inputs.flatMap(input => [
            input.id.trim(),
            input.serverId
        ]).filter(id => mongoose.isValidObjectId(id)).map(String))];
        const existingFilter = {
            instructor: req.user._id,
            $or: [
                { catalogId: { $in: catalogIds } },
                ...(existingIds.length ? [{ _id: { $in: existingIds } }] : [])
            ]
        };
        const existingCourses = inputs.length ? await Course.find(existingFilter) : [];
        const existingByCatalogId = new Map(existingCourses.map(course => [course.catalogId, course]));
        const existingById = new Map(existingCourses.map(course => [asObjectId(course._id), course]));
        const pendingUpdates = [];

        for (const [catalogId, { courseFilter, update, sourceId, serverId }] of updatesByCatalogId) {
            const existing = existingByCatalogId.get(catalogId)
                || existingById.get(sourceId)
                || existingById.get(String(serverId || ''));
            if (existing && courseUpdateIsUnchanged(existing, update)) continue;
            pendingUpdates.push({ courseFilter, update });
        }

        for (let index = 0; index < pendingUpdates.length; index += 8) {
            const results = await Promise.allSettled(pendingUpdates.slice(index, index + 8).map(({ courseFilter, update }) => (
                Course.findOneAndUpdate(
                    courseFilter,
                    { $set: update },
                    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
                )
            )));
            const failedUpdate = results.find(result => result.status === 'rejected');
            if (failedUpdate) throw failedUpdate.reason;
        }

        const courses = await Course.find({ catalogId: { $in: catalogIds }, instructor: req.user._id });
        const learnerCounts = await getLearnerCounts(courses);
        return res.status(200).json({ courses: courses.map(course => serializeCourse(course, learnerCounts)) });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'A course with this title or catalog id already exists' });
        }
        console.error('Failed to synchronize instructor courses:', error);
        return res.status(500).json({ message: 'Failed to synchronize instructor courses' });
    }
});

router.put('/courses/:catalogId/classrooms', authorize('admin'), async (req, res) => {
    const classroomIds = req.body?.classrooms;
    if (
        !Array.isArray(classroomIds)
        || classroomIds.length > 100
        || classroomIds.some(id => !mongoose.isValidObjectId(id))
        || new Set(classroomIds.map(String)).size !== classroomIds.length
    ) {
        return res.status(400).json({ message: 'Provide a valid list of cohort classrooms' });
    }

    try {
        const course = await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        const classrooms = classroomIds.length
            ? await Classroom.find({ _id: { $in: classroomIds } })
            : [];
        if (classrooms.length !== classroomIds.length) {
            return res.status(404).json({ message: 'One or more cohort classrooms could not be found' });
        }

        const firstClassroom = classrooms[0];
        if (classrooms.some(classroom => (
            !classroom.school.equals(firstClassroom.school)
            || classroom.academicYear !== firstClassroom.academicYear
            || classroom.grade !== firstClassroom.grade
            || (course.grade != null && classroom.grade !== Number(course.grade))
            || (course.learningArea
                && classroom.learningAreas.length
                && !classroom.learningAreas.includes(course.learningArea))
        ))) {
            return res.status(400).json({
                message: 'Cohorts assigned to a course must share its school, academic year, grade, and learning area'
            });
        }

        course.classrooms = classrooms.map(classroom => classroom._id);
        course.school = firstClassroom?.school || null;
        course.academicYear = firstClassroom?.academicYear || '';
        if (firstClassroom && course.grade == null) course.grade = firstClassroom.grade;
        await course.save();
        const learnerCounts = await getLearnerCounts([course]);
        return res.status(200).json({ course: serializeCourse(course, learnerCounts) });
    } catch (error) {
        console.error('Failed to assign course cohorts:', error);
        return res.status(500).json({ message: 'Could not assign cohorts to this course' });
    }
});

router.get('/courses/public', authorize('student', 'instructor', 'admin'), async (req, res) => {
    const pagination = parsePagination(req.query);
    if (!pagination) return res.status(400).json({ message: 'Provide a valid page and limit (1–100)' });

    try {
        const filter = {
            isPublished: true,
            $and: [
                { $or: [{ visibility: 'Public' }, { visibility: { $exists: false } }] },
                ...(req.user.role === 'student' ? learnerCoursePlacementFilter(req.user).$and : [])
            ]
        };
        const [courses, total] = await Promise.all([
            Course.find(filter).sort({ title: 1 }).skip(pagination.skip).limit(pagination.limit),
            Course.countDocuments(filter)
        ]);
        const visibleCourses = req.user.role === 'student'
            ? courses.filter(course => learnerHasCoursePlacement(req.user, course))
            : courses;
        const learnerCounts = await getLearnerCounts(visibleCourses);
        return res.status(200).json({
            courses: visibleCourses.map(course => serializeCourse(course, learnerCounts, true)),
            pagination: getPaginationMetadata(pagination.page, pagination.limit, total)
        });
    } catch (error) {
        console.error('Failed to fetch published courses:', error);
        return res.status(500).json({ message: 'Failed to fetch published courses' });
    }
});

router.get('/enrollments', authorize('student'), async (req, res) => {
    const pagination = parsePagination(req.query);
    if (!pagination) return res.status(400).json({ message: 'Provide a valid page and limit (1–100)' });

    try {
        const enrollments = await Enrollment.find({ student: req.user._id })
            .populate('course')
            .sort({ enrolledAt: -1 });
        const validEnrollments = enrollments.filter(enrollment => (
            enrollment.course && learnerHasCoursePlacement(req.user, enrollment.course)
        ));
        const total = validEnrollments.length;
        const pageEnrollments = validEnrollments.slice(pagination.skip, pagination.skip + pagination.limit);
        const learnerCounts = await getLearnerCounts(pageEnrollments.map(enrollment => enrollment.course));
        return res.status(200).json({
            enrollments: pageEnrollments.map(enrollment => ({
                course: serializeCourse(enrollment.course, learnerCounts, true),
                progress: enrollment.progress,
                enrolledAt: enrollment.enrolledAt
            })),
            pagination: getPaginationMetadata(pagination.page, pagination.limit, total)
        });
    } catch (error) {
        console.error('Failed to fetch student enrollments:', error);
        return res.status(500).json({ message: 'Failed to fetch student enrollments' });
    }
});

router.get('/student/course-activity-summary', authorize('student'), async (req, res) => {
    const pagination = parsePagination(req.query);
    if (!pagination) return res.status(400).json({ message: 'Provide a valid page and limit (1–100)' });

    try {
        const enrollments = await Enrollment.find({ student: req.user._id })
            .populate({ path: 'course', select: 'catalogId title grade school academicYear classrooms' })
            .sort({ enrolledAt: -1 });
        const validEnrollments = enrollments.filter(enrollment => (
            enrollment.course && learnerHasCoursePlacement(req.user, enrollment.course)
        ));
        const courseIds = validEnrollments.map(enrollment => enrollment.course._id);
        const activityFilter = {
            course: { $in: courseIds },
            status: 'Published'
        };
        const [activities, total] = await Promise.all([
            CourseActivity.find(activityFilter)
                .sort({ createdAt: -1 })
                .skip(pagination.skip)
                .limit(pagination.limit),
            CourseActivity.countDocuments(activityFilter)
        ]);
        const activityIds = activities.map(activity => activity._id);
        const pageCourseIds = [...new Map(activities.map(activity => {
            const courseId = activity.course?._id || activity.course;
            return [asObjectId(courseId), courseId];
        })).values()];
        if (!activities.length) {
            return res.status(200).json({
                activities: [],
                pagination: getPaginationMetadata(pagination.page, pagination.limit, total)
            });
        }

        const [submissionCounts, quizAttemptStats, discussionCounts] = await Promise.all([
            Submission.aggregate([
                { $match: { course: { $in: pageCourseIds }, activity: { $in: activityIds }, student: req.user._id, isPreview: { $ne: true } } },
                { $group: { _id: '$activity', count: { $sum: 1 } } }
            ]),
            QuizAttempt.aggregate([
                { $match: { course: { $in: pageCourseIds }, activity: { $in: activityIds }, student: req.user._id, isPreview: { $ne: true } } },
                { $sort: { submittedAt: -1 } },
                { $group: {
                    _id: '$activity',
                    count: { $sum: 1 },
                    latestScore: { $first: '$score' },
                    latestAttemptNumber: { $first: '$attemptNumber' }
                } }
            ]),
            DiscussionPost.aggregate([
                { $match: {
                    course: { $in: pageCourseIds },
                    activity: { $in: activityIds },
                    isPreview: { $ne: true },
                    status: { $ne: 'hidden' }
                } },
                { $group: { _id: '$activity', count: { $sum: 1 } } }
            ])
        ]);
        const courseById = new Map(validEnrollments.map(({ course }) => [asObjectId(course._id), course]));
        const countsByActivity = records => new Map(records.map(record => [asObjectId(record._id), record]));
        const submissionsByActivity = countsByActivity(submissionCounts);
        const attemptsByActivity = countsByActivity(quizAttemptStats);
        const discussionsByActivity = countsByActivity(discussionCounts);

        return res.status(200).json({
            activities: activities.map(activity => {
                const activityId = asObjectId(activity._id);
                const enrollmentCourse = courseById.get(asObjectId(activity.course?._id || activity.course));
                const latestAttempt = attemptsByActivity.get(activityId);
                return {
                    catalogId: enrollmentCourse.catalogId || asObjectId(enrollmentCourse._id),
                    courseTitle: enrollmentCourse.title,
                    ...serializeCourseActivity(activity, false),
                    submissionCount: submissionsByActivity.get(activityId)?.count || 0,
                    quizAttemptCount: latestAttempt?.count || 0,
                    latestQuizScore: latestAttempt?.latestScore ?? null,
                    latestQuizAttemptNumber: latestAttempt?.latestAttemptNumber ?? null,
                    discussionPostCount: discussionsByActivity.get(activityId)?.count || 0
                };
            }),
            pagination: getPaginationMetadata(pagination.page, pagination.limit, total)
        });
    } catch (error) {
        console.error('Failed to fetch student course activity summary:', error);
        return res.status(500).json({ message: 'Failed to fetch student course activity summary' });
    }
});

router.post('/courses/:catalogId/enroll', authorize('student'), async (req, res) => {
    try {
        const identifiers = [{ catalogId: req.params.catalogId }];
        if (mongoose.isValidObjectId(req.params.catalogId)) identifiers.push({ _id: req.params.catalogId });
        const course = await Course.findOne({
            $and: [
                { $or: identifiers },
                { isPublished: true },
                { $or: [{ visibility: 'Public' }, { visibility: { $exists: false } }] }
            ]
        });
        if (!course) return res.status(404).json({ message: 'Published course not found' });
        if (!learnerHasCoursePlacement(req.user, course)) {
            return res.status(403).json({ message: 'This course is not assigned to your grade and school placement' });
        }

        const enrollment = await Enrollment.findOneAndUpdate(
            { student: req.user._id, course: course._id },
            { $setOnInsert: { student: req.user._id, course: course._id } },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        await User.updateOne({ _id: req.user._id }, { $addToSet: { enrolledCourses: course.title } });
        const learnerCounts = await getLearnerCounts([course]);
        return res.status(200).json({
            enrollment: {
                course: serializeCourse(course, learnerCounts, true),
                progress: enrollment.progress,
                enrolledAt: enrollment.enrolledAt
            }
        });
    } catch (error) {
        if (error.code === 11000) {
            try {
                const course = await findCourseByCatalogId(req.params.catalogId);
                const enrollment = course && await Enrollment.findOne({ student: req.user._id, course: course._id });
                if (course && enrollment) {
                    const learnerCounts = await getLearnerCounts([course]);
                    return res.status(200).json({
                        enrollment: {
                            course: serializeCourse(course, learnerCounts, true),
                            progress: enrollment.progress,
                            enrolledAt: enrollment.enrolledAt
                        }
                    });
                }
            } catch (lookupError) {
                console.error('Failed to retrieve existing course enrollment:', lookupError);
                return res.status(500).json({ message: 'Failed to enroll in course' });
            }
            return res.status(409).json({ message: 'Enrollment could not be completed' });
        }
        console.error('Failed to enroll student:', error);
        return res.status(500).json({ message: 'Failed to enroll in course' });
    }
});

router.delete('/courses/:catalogId/enroll', authorize('student'), async (req, res) => {
    try {
        const course = await findCourseByCatalogId(req.params.catalogId);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        await Enrollment.deleteOne({ student: req.user._id, course: course._id });
        await User.updateOne({ _id: req.user._id }, { $pull: { enrolledCourses: course.title } });
        return res.status(200).json({ message: 'Course enrollment removed' });
    } catch (error) {
        console.error('Failed to remove student enrollment:', error);
        return res.status(500).json({ message: 'Failed to remove course enrollment' });
    }
});

router.get('/courses/:catalogId/classlist', authorize('instructor', 'admin'), async (req, res) => {
    try {
        const course = await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        const assignedClassrooms = course.classrooms?.length
            ? req.user.role === 'admin'
                ? await Classroom.find({ _id: { $in: course.classrooms } }).select('learners')
                : await Classroom.find({ _id: { $in: course.classrooms }, teachers: req.user._id }).select('learners')
            : [];
        if (course.classrooms?.length && !assignedClassrooms.length) {
            return res.status(403).json({ message: 'You are not assigned to a class on this course' });
        }
        const assignedLearnerIds = course.classrooms?.length
            ? assignedClassrooms.flatMap(classroom => classroom.learners)
            : null;
        const enrollments = await Enrollment.find({
            course: course._id,
            ...(assignedLearnerIds ? { student: { $in: assignedLearnerIds } } : {})
        })
            .populate('student', 'name email profilePicture grade school academicYear classroom')
            .sort({ enrolledAt: 1 });
        return res.status(200).json({
            students: enrollments.filter(enrollment => enrollment.student).map(enrollment => ({
                id: asObjectId(enrollment.student._id),
                name: enrollment.student.name,
                email: enrollment.student.email,
                profilePicture: enrollment.student.profilePicture,
                grade: enrollment.student.grade ?? null,
                schoolId: enrollment.student.school ? asObjectId(enrollment.student.school) : null,
                academicYear: enrollment.student.academicYear || '',
                classroomId: enrollment.student.classroom ? asObjectId(enrollment.student.classroom) : null,
                progress: enrollment.progress,
                enrolledAt: enrollment.enrolledAt
            }))
        });
    } catch (error) {
        console.error('Failed to fetch course classlist:', error);
        return res.status(500).json({ message: 'Failed to fetch course classlist' });
    }
});

router.get('/courses/:catalogId/attendance', authorize('instructor', 'admin'), async (req, res) => {
    const from = parseDateOnly(req.query.from);
    const to = parseDateOnly(req.query.to);
    if (!from || !to || from > to) {
        return res.status(400).json({ message: 'Provide a valid attendance date range' });
    }
    const endOfDay = new Date(to);
    endOfDay.setUTCHours(23, 59, 59, 999);

    try {
        const course = await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        const records = await AttendanceRecord.find({
            course: course._id,
            date: { $gte: from, $lte: endOfDay }
        }).populate('student', 'email');
        const assignedLearnerIds = req.user.role === 'admin' ? null : await getInstructorCourseLearnerIds(course, req.user);
        if (course.classrooms?.length && !assignedLearnerIds?.length) {
            return res.status(403).json({ message: 'You are not assigned to a class on this course' });
        }
        return res.status(200).json({
            records: records.filter(record => record.student && (
                assignedLearnerIds === null || assignedLearnerIds.some(id => id.equals(record.student._id))
            )).map(record => ({
                studentId: asObjectId(record.student._id),
                email: record.student.email,
                date: record.date.toISOString().slice(0, 10),
                status: record.status
            }))
        });
    } catch (error) {
        console.error('Failed to fetch course attendance:', error);
        return res.status(500).json({ message: 'Failed to fetch course attendance' });
    }
});

router.put('/courses/:catalogId/attendance', authorize('instructor', 'admin'), async (req, res) => {
    const { studentId, status } = req.body || {};
    const date = parseDateOnly(req.body?.date);
    if (!mongoose.isValidObjectId(studentId) || !date || !['Present', 'Absent'].includes(status)) {
        return res.status(400).json({ message: 'Provide a valid student, date, and attendance status' });
    }

    try {
        const course = await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        const isEnrolled = await Enrollment.exists({ course: course._id, student: studentId });
        if (!isEnrolled) return res.status(404).json({ message: 'Student is not enrolled in this course' });
        if (req.user.role !== 'admin' && course.classrooms?.length) {
            const assignedLearnerIds = await getInstructorCourseLearnerIds(course, req.user);
            if (!assignedLearnerIds?.some(id => id.equals(studentId))) {
                return res.status(403).json({ message: 'You are not assigned to this learner’s class' });
            }
        }

        const record = await AttendanceRecord.findOneAndUpdate(
            { course: course._id, student: studentId, date },
            { $set: { status, recordedBy: req.user._id } },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        return res.status(200).json({
            record: { studentId: asObjectId(record.student), date: req.body.date, status: record.status }
        });
    } catch (error) {
        console.error('Failed to save course attendance:', error);
        return res.status(500).json({ message: 'Failed to save course attendance' });
    }
});

router.get('/courses/:catalogId/activities', authorize('student', 'instructor', 'admin'), async (req, res) => {
    try {
        const course = await findCourseByCatalogId(req.params.catalogId);
        if (!course) return res.status(404).json({ message: 'Course not found' });

        let activityFilter = { course: course._id };
        if (req.user.role === 'student') {
            const isEnrolled = await Enrollment.exists({ course: course._id, student: req.user._id });
            if (!isEnrolled) return res.status(403).json({ message: 'Enroll in this course to view its activities' });
            if (!learnerHasCoursePlacement(req.user, course)) {
                return res.status(403).json({ message: 'This course is not assigned to your grade and school placement' });
            }
            activityFilter.status = 'Published';
        } else if (req.user.role !== 'admin' && !course.instructor.equals(req.user._id)
            && !(course.classrooms?.length && await Classroom.exists({ _id: { $in: course.classrooms }, teachers: req.user._id }))) {
            return res.status(403).json({ message: 'You do not manage this course' });
        }

        const activities = await CourseActivity.find(activityFilter).sort({ createdAt: -1 });
        return res.status(200).json({
            activities: activities.map(activity => serializeCourseActivity(activity, req.user.role !== 'student'))
        });
    } catch (error) {
        console.error('Failed to fetch course activities:', error);
        return res.status(500).json({ message: 'Failed to fetch course activities' });
    }
});

router.put('/courses/:catalogId/activities', authorize('instructor', 'admin'), async (req, res) => {
    const inputs = req.body?.activities;
    if (!Array.isArray(inputs) || inputs.length > 200) {
        return res.status(400).json({ message: 'Provide up to 200 course activities to synchronize' });
    }
    for (const activity of inputs) {
        if (
            !activity
            || (typeof activity.id !== 'string' && typeof activity.id !== 'number')
            || !['Quiz', 'Assignment', 'Practical Task', 'Discussion'].includes(activity.type)
            || typeof activity.title !== 'string'
            || !activity.title.trim()
            || typeof activity.instructions !== 'string'
            || !activity.instructions.trim()
            || !['Draft', 'Published'].includes(activity.status)
        ) {
            return res.status(400).json({ message: 'Each activity requires a supported type, title, instructions, and status' });
        }
        if (activity.dueDate && !parseDateOnly(activity.dueDate)) {
            return res.status(400).json({ message: `Invalid due date for activity '${activity.title}'` });
        }
        if (activity.type === 'Quiz' && Object.prototype.hasOwnProperty.call(activity, 'quizQuestions')) {
            const parsedQuiz = parseQuizQuestions(activity.quizQuestions);
            if (parsedQuiz.error) return res.status(400).json({ message: parsedQuiz.error });
        }
        if (
            activity.type !== 'Quiz'
            && Array.isArray(activity.quizQuestions)
            && activity.quizQuestions.length > 0
        ) {
            return res.status(400).json({ message: 'Only quiz activities can include quiz questions' });
        }
        if (Object.prototype.hasOwnProperty.call(activity, 'rubricCriteria')) {
            const parsedRubric = parseRubricCriteria(activity.rubricCriteria);
            if (parsedRubric.error) return res.status(400).json({ message: parsedRubric.error });
        }
        if (
            Object.prototype.hasOwnProperty.call(activity, 'evidenceTypes')
            && (
                !Array.isArray(activity.evidenceTypes)
                || activity.evidenceTypes.length > 20
                || activity.evidenceTypes.some(type => !['written', 'quiz', 'practical', 'project', 'oral', 'audio', 'observation', 'reflection', 'portfolio', 'photo', 'video'].includes(type))
            )
        ) {
            return res.status(400).json({ message: `Evidence types for activity '${activity.title}' are invalid` });
        }
        if (
            Object.prototype.hasOwnProperty.call(activity, 'learningOutcomeIds')
            && (
                !Array.isArray(activity.learningOutcomeIds)
                || activity.learningOutcomeIds.length > 100
                || activity.learningOutcomeIds.some(id => typeof id !== 'string' || !id.trim() || id.trim().length > 100)
            )
        ) {
            return res.status(400).json({ message: `Learning outcome links for activity '${activity.title}' are invalid` });
        }
    }

    try {
        const course = await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        const instructorId = course.instructor;
        const validOutcomeIds = new Set((course.units || []).flatMap(unit => (
            (unit.specificLearningOutcomes || [])
                .filter(outcome => outcome.description?.trim())
                .map(outcome => outcome.id)
        )));
        for (const input of inputs) {
            if (
                Array.isArray(input.learningOutcomeIds)
                && input.learningOutcomeIds.some(id => !validOutcomeIds.has(id.trim()))
            ) {
                return res.status(400).json({ message: `Activity '${input.title}' links to a learning outcome outside this course` });
            }
        }

        for (const input of inputs) {
            const clientId = String(input.id);
            const existing = await CourseActivity.findOne({ course: course._id, instructor: instructorId, clientId });
            const publishedAt = input.status === 'Published' ? existing?.publishedAt || new Date() : null;
            const activityChanges = {
                type: input.type,
                title: input.title.trim(),
                instructions: input.instructions.trim(),
                dueDate: input.dueDate ? parseDateOnly(input.dueDate) : null,
                status: input.status,
                publishedAt
            };
            if (Object.prototype.hasOwnProperty.call(input, 'learningOutcomeIds')) {
                activityChanges.learningOutcomeIds = [...new Set(input.learningOutcomeIds.map(id => id.trim()))];
            }
            if (Object.prototype.hasOwnProperty.call(input, 'evidenceTypes')) {
                activityChanges.evidenceTypes = [...new Set(input.evidenceTypes)];
            }
            if (Object.prototype.hasOwnProperty.call(input, 'rubricCriteria')) {
                activityChanges.rubricCriteria = parseRubricCriteria(input.rubricCriteria).criteria;
            }
            if (input.type !== 'Quiz') {
                activityChanges.quizQuestions = [];
            } else if (Object.prototype.hasOwnProperty.call(input, 'quizQuestions')) {
                activityChanges.quizQuestions = parseQuizQuestions(input.quizQuestions).questions;
            }
            await CourseActivity.findOneAndUpdate(
                { course: course._id, instructor: instructorId, clientId },
                { $set: activityChanges },
                { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
            );
        }

        const activities = await CourseActivity.find({ course: course._id, instructor: instructorId }).sort({ createdAt: -1 });
        return res.status(200).json({
            activities: activities.map(activity => ({
                id: activity.clientId,
                serverId: asObjectId(activity._id),
                type: activity.type,
                title: activity.title,
                instructions: activity.instructions,
                dueDate: activity.dueDate ? activity.dueDate.toISOString().slice(0, 10) : '',
                status: activity.status,
                publishedAt: activity.publishedAt,
                learningOutcomeIds: activity.learningOutcomeIds || [],
                evidenceTypes: activity.evidenceTypes || [],
                quizQuestions: serializeQuizQuestions(activity.quizQuestions || [], true),
                rubricCriteria: serializeRubricCriteria(activity.rubricCriteria)
            }))
        });
    } catch (error) {
        console.error('Failed to synchronize course activities:', error);
        return res.status(500).json({ message: 'Failed to synchronize course activities' });
    }
});

router.get('/courses/:catalogId/activity-responses', authorize('student', 'instructor', 'admin'), async (req, res) => {
    const pagination = parsePagination(req.query);
    if (!pagination) return res.status(400).json({ message: 'Provide a valid page and limit (1–100)' });

    try {
        const course = req.user.role === 'student'
            ? await findCourseByCatalogId(req.params.catalogId)
            : await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });

        const isStudent = req.user.role === 'student';
        if (isStudent) {
            const isEnrolled = await Enrollment.exists({ course: course._id, student: req.user._id });
            if (!isEnrolled) return res.status(403).json({ message: 'Enroll in this course to view activity responses' });
            if (!learnerHasCoursePlacement(req.user, course)) {
                return res.status(403).json({ message: 'This course is not assigned to your grade and school placement' });
            }
        }
        const assignedLearnerIds = !isStudent && req.user.role !== 'admin'
            ? await getInstructorCourseLearnerIds(course, req.user)
            : null;
        if (assignedLearnerIds !== null && course.classrooms?.length && !assignedLearnerIds.length) {
            return res.status(403).json({ message: 'You are not assigned to a class on this course' });
        }

        const activityFilter = { course: course._id };
        if (isStudent) activityFilter.status = 'Published';
        const activities = await CourseActivity.find(activityFilter).select('_id');
        const activityIds = activities.map(activity => activity._id);
        const responseFilter = { course: course._id, isPreview: { $ne: true } };
        if (isStudent) responseFilter.student = req.user._id;
        else if (assignedLearnerIds !== null) responseFilter.student = { $in: assignedLearnerIds };
        const discussionFilter = {
            course: course._id,
            activity: { $in: activityIds },
            isPreview: { $ne: true },
            ...(isStudent ? { status: { $ne: 'hidden' } } : {})
        };
        if (!isStudent && assignedLearnerIds !== null) {
            discussionFilter.author = { $in: [...assignedLearnerIds, req.user._id] };
        }

        const [submissions, submissionCount, quizAttempts, quizAttemptCount, discussionPosts, discussionPostCount] = await Promise.all([
            Submission.find(responseFilter)
                .populate('activity', 'title type rubricCriteria')
                .populate('student', 'name email')
                .sort({ submittedAt: -1 })
                .skip(pagination.skip)
                .limit(pagination.limit),
            Submission.countDocuments(responseFilter),
            QuizAttempt.find(responseFilter)
                .populate('activity', 'title type learningOutcomeIds')
                .populate('student', 'name email')
                .sort({ submittedAt: -1 })
                .skip(pagination.skip)
                .limit(pagination.limit),
            QuizAttempt.countDocuments(responseFilter),
            DiscussionPost.find({
                ...discussionFilter
            })
                .populate('activity', 'title type')
                .populate('author', 'name email role')
                .sort({ createdAt: 1 })
                .skip(pagination.skip)
                .limit(pagination.limit),
            DiscussionPost.countDocuments(discussionFilter)
        ]);

        return res.status(200).json({
            submissions: submissions.map(serializeSubmission),
            quizAttempts: quizAttempts.map(serializeQuizAttempt),
            discussionPosts: discussionPosts.map(serializeDiscussionPost),
            pagination: {
                submissions: getPaginationMetadata(pagination.page, pagination.limit, submissionCount),
                quizAttempts: getPaginationMetadata(pagination.page, pagination.limit, quizAttemptCount),
                discussionPosts: getPaginationMetadata(pagination.page, pagination.limit, discussionPostCount)
            }
        });
    } catch (error) {
        console.error('Failed to fetch course activity responses:', error);
        return res.status(500).json({ message: 'Failed to fetch course activity responses' });
    }
});

router.post(
    '/courses/:catalogId/activities/:activityId/submissions',
    authorize('student'),
    loadPublishedActivityForStudent(['Assignment', 'Practical Task']),
    handleSubmissionUpload,
    async (req, res) => {
        const responseText = typeof req.body?.responseText === 'string' ? req.body.responseText.trim() : '';
        const evidenceType = typeof req.body?.evidenceType === 'string' ? req.body.evidenceType : (
            req.file?.mimetype.startsWith('audio/') ? 'audio' : req.file?.mimetype.startsWith('image/') ? 'photo' : 'written'
        );
        const evidenceTypes = ['written', 'quiz', 'practical', 'project', 'oral', 'audio', 'observation', 'reflection', 'portfolio', 'photo', 'video'];
        if (!evidenceTypes.includes(evidenceType) || (
            req.courseActivity.evidenceTypes?.length && !req.courseActivity.evidenceTypes.includes(evidenceType)
        )) {
            if (req.file) await fs.promises.unlink(req.file.path).catch(error => console.error('Could not remove rejected evidence upload:', error));
            return res.status(400).json({ message: 'Choose an evidence type supported by this activity' });
        }
        if (responseText.length > 20000) {
            if (req.file) await fs.promises.unlink(req.file.path).catch(error => console.error('Could not remove rejected assignment upload:', error));
            return res.status(400).json({ message: 'Assignment responses must be 20,000 characters or fewer' });
        }
        if (!responseText && !req.file) {
            return res.status(400).json({ message: 'Provide a written response or attach a file' });
        }
        const clientSubmissionId = typeof req.body?.clientSubmissionId === 'string'
            ? req.body.clientSubmissionId.trim()
            : randomUUID();
        if (!clientSubmissionId || clientSubmissionId.length > 100) {
            if (req.file) await fs.promises.unlink(req.file.path).catch(error => console.error('Could not remove rejected evidence upload:', error));
            return res.status(400).json({ message: 'Submission identifier is invalid' });
        }

        try {
            const submissionFilter = {
                student: req.user._id,
                activity: req.courseActivity._id,
                clientSubmissionId
            };
            let submission = await Submission.findOne(submissionFilter);
            let created = false;
            if (!submission) {
                try {
                    submission = await Submission.create({
                        ...submissionFilter,
                        course: req.activityCourse._id,
                        assignmentTitle: req.courseActivity.title,
                        responseText,
                        evidenceType,
                        rubricCriteria: serializeRubricCriteria(req.courseActivity.rubricCriteria),
                        file: req.file ? {
                            storageKey: req.file.filename,
                            originalName: path.basename(req.file.originalname).slice(0, 255),
                            mimeType: req.file.mimetype,
                            size: req.file.size
                        } : undefined,
                        status: 'submitted',
                        isPreview: false
                    });
                    created = true;
                } catch (error) {
                    if (error.code !== 11000) throw error;
                    submission = await Submission.findOne(submissionFilter);
                    if (!submission) throw error;
                }
            }
            if (!created && req.file) {
                await fs.promises.unlink(req.file.path).catch(error => console.error('Could not remove duplicate evidence upload:', error));
            }
            await submission.populate([
                { path: 'activity', select: 'title type rubricCriteria' },
                { path: 'student', select: 'name email' }
            ]);
            return res.status(created ? 201 : 200).json({ submission: serializeSubmission(submission) });
        } catch (error) {
            if (req.file) {
                await fs.promises.unlink(req.file.path).catch(cleanupError => {
                    console.error('Could not remove failed assignment upload:', cleanupError);
                });
            }
            console.error('Failed to save assignment submission:', error);
            return res.status(500).json({ message: 'Failed to save assignment submission' });
        }
    }
);

router.post(
    '/courses/:catalogId/activities/:activityId/quiz-attempts',
    authorize('student'),
    loadPublishedActivityForStudent('Quiz'),
    async (req, res) => {
        const questions = req.courseActivity.quizQuestions || [];
        if (!questions.length) {
            return res.status(409).json({ message: 'This quiz has no questions configured yet' });
        }

        const submittedAnswers = req.body?.answers;
        if (!Array.isArray(submittedAnswers) || submittedAnswers.length !== questions.length) {
            return res.status(400).json({ message: 'Answer every quiz question before submitting' });
        }

        const answerByQuestion = new Map();
        for (const answer of submittedAnswers) {
            if (
                !answer
                || !mongoose.isValidObjectId(answer.questionId)
                || !mongoose.isValidObjectId(answer.optionId)
                || answerByQuestion.has(String(answer.questionId))
            ) {
                return res.status(400).json({ message: 'Provide one valid answer for each quiz question' });
            }
            answerByQuestion.set(String(answer.questionId), String(answer.optionId));
        }

        let correctCount = 0;
        const answers = [];
        for (const question of questions) {
            const optionId = answerByQuestion.get(asObjectId(question._id));
            const option = question.options.find(item => asObjectId(item._id) === optionId);
            if (!option) return res.status(400).json({ message: 'Each selected answer must belong to its quiz question' });
            if (option.isCorrect) correctCount += 1;
            answers.push({ questionId: question._id, optionId: option._id });
        }

        try {
            const previousAttempt = await QuizAttempt.findOne({
                activity: req.courseActivity._id,
                student: req.user._id
            }).sort({ attemptNumber: -1 }).select('attemptNumber');
            const attemptNumber = (previousAttempt?.attemptNumber || 0) + 1;
            const attempt = await QuizAttempt.create({
                course: req.activityCourse._id,
                activity: req.courseActivity._id,
                student: req.user._id,
                answers,
                attemptNumber,
                score: Math.round((correctCount / questions.length) * 100),
                isPreview: false
            });
            return res.status(201).json({
                attempt: {
                    id: asObjectId(attempt._id),
                    activityId: asObjectId(req.courseActivity._id),
                    attemptNumber: attempt.attemptNumber,
                    score: attempt.score,
                    submittedAt: attempt.submittedAt
                }
            });
        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({ message: 'Another quiz attempt was submitted at the same time. Please try again.' });
            }
            console.error('Failed to save quiz attempt:', error);
            return res.status(500).json({ message: 'Failed to save quiz attempt' });
        }
    }
);

router.post('/courses/:catalogId/activities/:activityId/discussions', authorize('student', 'instructor', 'admin'), async (req, res) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const parentPostId = req.body?.parentPostId || null;
    if (!message || message.length > 10000) {
        return res.status(400).json({ message: 'Discussion posts must contain between 1 and 10,000 characters' });
    }

    try {
        const course = req.user.role === 'student'
            ? await findCourseByCatalogId(req.params.catalogId)
            : await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        if (req.user.role === 'student') {
            const isEnrolled = await Enrollment.exists({ course: course._id, student: req.user._id });
            if (!isEnrolled) return res.status(403).json({ message: 'Enroll in this course to post in its discussions' });
            if (!learnerHasCoursePlacement(req.user, course)) {
                return res.status(403).json({ message: 'This course is not assigned to your grade and school placement' });
            }
        }
        if (!mongoose.isValidObjectId(req.params.activityId)) {
            return res.status(404).json({ message: 'Discussion activity not found' });
        }
        const activity = await CourseActivity.findOne({
            _id: req.params.activityId,
            course: course._id,
            type: 'Discussion',
            status: 'Published'
        });
        if (!activity) return res.status(404).json({ message: 'Published discussion activity not found' });

        let parentPost = null;
        if (parentPostId) {
            if (!mongoose.isValidObjectId(parentPostId)) {
                return res.status(400).json({ message: 'Invalid discussion reply target' });
            }
            parentPost = await DiscussionPost.findOne({
                _id: parentPostId,
                course: course._id,
                activity: activity._id,
                status: { $ne: 'hidden' }
            });
            if (!parentPost) return res.status(404).json({ message: 'Discussion post to reply to was not found' });
        }

        const post = await DiscussionPost.create({
            course: course._id,
            activity: activity._id,
            author: req.user._id,
            parentPost: parentPost?._id || null,
            message,
            status: 'visible',
            isPreview: false
        });
        await post.populate([
            { path: 'activity', select: 'title type' },
            { path: 'author', select: 'name email role' }
        ]);
        return res.status(201).json({ discussionPost: serializeDiscussionPost(post) });
    } catch (error) {
        console.error('Failed to save discussion post:', error);
        return res.status(500).json({ message: 'Failed to save discussion post' });
    }
});

router.patch('/courses/:catalogId/discussions/:postId', authorize('instructor', 'admin'), async (req, res) => {
    const { status } = req.body || {};
    if (!['visible', 'hidden', 'resolved'].includes(status)) {
        return res.status(400).json({ message: 'Discussion status must be visible, hidden, or resolved' });
    }

    try {
        const course = await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        if (!mongoose.isValidObjectId(req.params.postId)) {
            return res.status(404).json({ message: 'Discussion post not found' });
        }
        let discussionFilter = { _id: req.params.postId, course: course._id, isPreview: { $ne: true } };
        if (req.user.role !== 'admin' && course.classrooms?.length) {
            const assignedLearnerIds = await getInstructorCourseLearnerIds(course, req.user);
            if (!assignedLearnerIds?.length) {
                return res.status(403).json({ message: 'You are not assigned to a class on this course' });
            }
            discussionFilter.author = { $in: [...assignedLearnerIds, req.user._id] };
        }
        const post = await DiscussionPost.findOneAndUpdate(
            discussionFilter,
            { $set: { status } },
            { new: true, runValidators: true }
        ).populate([
            { path: 'activity', select: 'title type' },
            { path: 'author', select: 'name email role' }
        ]);
        if (!post) return res.status(404).json({ message: 'Discussion post not found' });
        return res.status(200).json({ discussionPost: serializeDiscussionPost(post) });
    } catch (error) {
        console.error('Failed to moderate discussion post:', error);
        return res.status(500).json({ message: 'Failed to update discussion post' });
    }
});

router.patch('/courses/:catalogId/submissions/:submissionId', authorize('instructor', 'admin'), async (req, res) => {
    const { grade, feedback = '', status = 'graded', rubricScores = [] } = req.body || {};
    if (
        (grade !== undefined && grade !== null && (
            !Number.isFinite(grade) || grade < 0 || grade > 100
        ))
        || typeof feedback !== 'string'
        || feedback.length > 5000
        || !Array.isArray(rubricScores)
        || rubricScores.length > 20
    ) {
        return res.status(400).json({ message: 'Provide a score from 0 to 100 and feedback of 5,000 characters or fewer' });
    }
    if (rubricScores.some(score => (
        !score
        || typeof score.criterionId !== 'string'
        || !score.criterionId.trim()
        || (score.levelKey
            ? typeof score.levelKey !== 'string' || !score.levelKey.trim() || score.score !== undefined
            : !Number.isInteger(score.score) || score.score < 0)
    ))) {
        return res.status(400).json({ message: 'Provide a valid score or performance level for each rubric criterion' });
    }
    if (new Set(rubricScores.map(score => score.criterionId)).size !== rubricScores.length) {
        return res.status(400).json({ message: 'A rubric criterion can only be scored once' });
    }
    if (!['graded', 'revision_requested'].includes(status)) {
        return res.status(400).json({ message: 'Submission status must be graded or revision_requested' });
    }

    try {
        const course = await findOwnedCourse(req.params.catalogId, req.user);
        if (!course) return res.status(404).json({ message: 'Course not found' });
        if (!mongoose.isValidObjectId(req.params.submissionId)) {
            return res.status(404).json({ message: 'Submission not found' });
        }
        const existingSubmission = await Submission.findOne({
            _id: req.params.submissionId,
            course: course._id,
            isPreview: { $ne: true }
        });
        if (!existingSubmission) return res.status(404).json({ message: 'Submission not found' });
        if (req.user.role !== 'admin' && course.classrooms?.length) {
            const assignedLearnerIds = await getInstructorCourseLearnerIds(course, req.user);
            if (!assignedLearnerIds?.some(id => id.equals(existingSubmission.student))) {
                return res.status(403).json({ message: 'You are not assigned to this learner’s class' });
            }
        }
        const criteriaById = new Map((existingSubmission.rubricCriteria || []).map(criterion => [criterion.id, criterion]));
        if (rubricScores.some(score => {
            const criterion = criteriaById.get(score.criterionId);
            if (!criterion) return true;
            if (score.levelKey) {
                return !(criterion.performanceLevels || []).some(level => level.key === score.levelKey);
            }
            return score.score > criterion.maxScore;
        })) {
            return res.status(400).json({ message: 'Each rubric result must match a criterion score or configured performance level' });
        }
        const gradeUpdate = Number.isFinite(grade) ? { grade } : { $unset: { grade: 1 } };
        const submission = await Submission.findOneAndUpdate(
            { _id: req.params.submissionId, course: course._id, isPreview: { $ne: true } },
            Number.isFinite(grade) ? { $set: {
                grade,
                feedback: feedback.trim(),
                rubricScores,
                status,
                gradedBy: req.user._id,
                gradedAt: new Date()
            } } : {
                $set: {
                    feedback: feedback.trim(),
                    rubricScores,
                    status,
                    gradedBy: req.user._id,
                    gradedAt: new Date()
                },
                ...gradeUpdate
            },
            { new: true, runValidators: true }
        ).populate([
            { path: 'activity', select: 'title type rubricCriteria' },
            { path: 'student', select: 'name email' }
        ]);
        if (!submission) return res.status(404).json({ message: 'Submission not found' });
        return res.status(200).json({ submission: serializeSubmission(submission) });
    } catch (error) {
        console.error('Failed to grade assignment submission:', error);
        return res.status(500).json({ message: 'Failed to save assignment feedback' });
    }
});

router.get('/submissions/:submissionId/file', authorize('student', 'instructor', 'admin'), async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.submissionId)) {
            return res.status(404).json({ message: 'Submission file not found' });
        }
        const submission = await Submission.findById(req.params.submissionId);
        if (!submission?.file?.storageKey) return res.status(404).json({ message: 'Submission file not found' });

        if (req.user.role === 'student') {
            if (!submission.student.equals(req.user._id) || submission.isPreview) {
                return res.status(403).json({ message: 'You cannot access this submission file' });
            }
            const isEnrolled = await Enrollment.exists({ course: submission.course, student: req.user._id });
            if (!isEnrolled) return res.status(403).json({ message: 'Course enrollment is required to access this file' });
            const course = await Course.findById(submission.course);
            if (!course || !learnerHasCoursePlacement(req.user, course)) {
                return res.status(403).json({ message: 'This submission is not available in your current school placement' });
            }
        } else {
            const course = await findOwnedCourse(req.params.catalogId || String(submission.course), req.user);
            if (!course || !course._id.equals(submission.course) || submission.isPreview) {
                return res.status(403).json({ message: 'You cannot access this submission file' });
            }
        }

        const safeStorageKey = path.basename(submission.file.storageKey);
        if (safeStorageKey !== submission.file.storageKey) {
            return res.status(404).json({ message: 'Submission file not found' });
        }
        const filePath = path.join(submissionUploadDirectory, safeStorageKey);
        return res.download(filePath, submission.file.originalName, error => {
            if (error && !res.headersSent) {
                console.error('Failed to download assignment submission:', error);
                res.status(error.code === 'ENOENT' ? 404 : 500).json({
                    message: error.code === 'ENOENT' ? 'Submission file is no longer available' : 'Failed to download submission file'
                });
            }
        });
    } catch (error) {
        console.error('Failed to retrieve assignment submission file:', error);
        return res.status(500).json({ message: 'Failed to retrieve submission file' });
    }
});

module.exports = router;
