const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const mongoose = require('mongoose');
const express = require('express');

const routeFilename = path.resolve(__dirname, '../routes/learningRoutes.js');
const courseId = new mongoose.Types.ObjectId();
const instructorId = new mongoose.Types.ObjectId();
const assignedInstructorId = new mongoose.Types.ObjectId();
const assignedCourseOwnerId = new mongoose.Types.ObjectId();
const studentId = new mongoose.Types.ObjectId();
const classroomId = new mongoose.Types.ObjectId();
const schoolId = new mongoose.Types.ObjectId();
const linkedClassroom = {
    _id: classroomId,
    school: schoolId,
    academicYear: '2026',
    grade: 4,
    learningAreas: ['Learning Area']
};
const activityId = new mongoose.Types.ObjectId();
const assignmentActivityId = new mongoose.Types.ObjectId();
const practicalActivityId = new mongoose.Types.ObjectId();
const discussionActivityId = new mongoose.Types.ObjectId();
const questionId = new mongoose.Types.ObjectId();
const correctOptionId = new mongoose.Types.ObjectId();
const wrongOptionId = new mongoose.Types.ObjectId();
let isEnrolled = true;
let hasCourseActivity = false;
let hasAttendanceRecord = false;
const savedAttempts = [];
const savedSubmissions = [];
const savedPosts = [];
const savedCourseActivities = [];
const deletedCourseIds = [];
const syncedCourses = [];
let courseSyncWriteCount = 0;
const queryFor = records => {
    let skip = 0;
    let limit = Infinity;
    return {
        populate() { return this; },
        sort() { return this; },
        select() { return this; },
        skip(value) {
            skip = value;
            return this;
        },
        limit(value) {
            limit = value;
            return this;
        },
        then(resolve, reject) {
            return Promise.resolve(records.slice(skip, skip + limit)).then(resolve, reject);
        }
    };
};

const course = {
    _id: courseId,
    instructor: instructorId,
    catalogId: 'owner:owned-course',
    title: 'Owned instructor course',
    description: 'A course owned by the instructor',
    category: 'Learning Area',
    status: 'draft',
    classrooms: [],
    async save() { return this; },
    units: [{
        specificLearningOutcomes: [{
            id: 'outcome-conversation-1',
            description: 'Participate in a conversation'
        }]
    }]
};
const assignedCourse = {
    _id: new mongoose.Types.ObjectId(),
    instructor: assignedCourseOwnerId,
    catalogId: 'owner:assigned-course',
    title: 'Assigned classroom course',
    description: 'A course assigned to a co-teacher',
    category: 'Learning Area',
    classrooms: [classroomId],
    units: []
};
const gradeRestrictedCourse = {
    _id: new mongoose.Types.ObjectId(),
    instructor: instructorId,
    catalogId: 'owner:grade-four-course',
    title: 'Grade Four Course',
    description: 'A course restricted to Grade 4',
    category: 'Learning Area',
    grade: 4,
    school: schoolId,
    academicYear: '2026',
    classrooms: [classroomId],
    isPublished: true,
    visibility: 'Public',
    units: []
};
const activity = {
    _id: activityId,
    course: gradeRestrictedCourse._id,
    clientId: 'quiz-client-id',
    type: 'Quiz',
    title: 'Published quiz',
    instructions: 'Select the correct answer',
    learningOutcomeIds: ['outcome-conversation-1'],
    dueDate: null,
    status: 'Published',
    publishedAt: new Date(),
    quizQuestions: [{
        _id: questionId,
        prompt: 'Which option is correct?',
        options: [
            { _id: correctOptionId, text: 'Correct', isCorrect: true },
            { _id: wrongOptionId, text: 'Incorrect', isCorrect: false }
        ]
    }]
};
const assignmentActivity = {
    _id: assignmentActivityId,
    type: 'Assignment',
    title: 'Written response',
    status: 'Published',
    rubricCriteria: [{
        id: 'criterion-evidence',
        label: 'Use of evidence',
        description: 'Supports the response with evidence',
        maxScore: 4
    }]
};
const practicalActivity = {
    _id: practicalActivityId,
    type: 'Practical Task',
    title: 'Practical demonstration',
    status: 'Published'
};
const discussionActivity = {
    _id: discussionActivityId,
    type: 'Discussion',
    title: 'Course question',
    status: 'Published'
};

const fakeModels = {
    '../models/Course': {
        countDocuments: async filter => filter.isPublished ? 1 : 2,
        findOne: async filter => filter.instructor && String(filter.instructor) !== String(course.instructor)
            ? null
            : course,
        findOneAndUpdate: async (filter, update) => {
            courseSyncWriteCount += 1;
            const existing = syncedCourses.find(item => filter.$or.some(condition => (
                condition.catalogId === item.catalogId
                || condition._id === item._id
                || condition._id === String(item._id)
            )));
            if (existing) {
                Object.assign(existing, update.$set);
                return existing;
            }
            const created = { ...update.$set, _id: new mongoose.Types.ObjectId() };
            syncedCourses.push(created);
            return created;
        },
        deleteOne: async filter => {
            deletedCourseIds.push(String(filter._id));
            return { deletedCount: 1 };
        },
        find: filter => {
            if (filter.isPublished) return queryFor([gradeRestrictedCourse]);
            if (filter.catalogId?.$in) {
                return queryFor(syncedCourses.filter(item => filter.catalogId.$in.includes(item.catalogId)));
            }
            if (filter.$or?.some(condition => condition.catalogId?.$in)) {
                const catalogIds = filter.$or.find(condition => condition.catalogId?.$in).catalogId.$in;
                return queryFor(syncedCourses.filter(item => catalogIds.includes(item.catalogId)));
            }
            return queryFor([course, assignedCourse].filter(item => (
                String(item.instructor) === String(filter.$or[0].instructor)
                || item.classrooms?.some(id => filter.$or[1].classrooms.$in.map(String).includes(String(id)))
            )));
        }
    },
    '../models/Enrollment': {
        exists: async () => isEnrolled,
        aggregate: async () => [],
        find: () => queryFor([{
            course: gradeRestrictedCourse,
            progress: 25,
            enrolledAt: new Date()
        }])
    },
    '../models/CourseActivity': {
        exists: async () => hasCourseActivity,
        countDocuments: async () => 1,
        aggregate: async () => [],
        find: () => queryFor([activity, ...savedCourseActivities]),
        findOne: async filter => {
            if (String(filter._id) === String(assignmentActivityId)) return assignmentActivity;
            if (String(filter._id) === String(practicalActivityId)) return practicalActivity;
            const requestedTypes = filter.type?.$in || [filter.type];
            if (requestedTypes.includes('Assignment')) return assignmentActivity;
            if (requestedTypes.includes('Practical Task')) return practicalActivity;
            if (requestedTypes.includes('Discussion')) return discussionActivity;
            return activity;
        },
        findOneAndUpdate: async (filter, update) => {
            const saved = { ...filter, ...update.$set, _id: new mongoose.Types.ObjectId() };
            savedCourseActivities.push(saved);
            return saved;
        }
    },
    '../models/Submission': {
        countDocuments: async () => 0,
        aggregate: async () => [],
        find: () => queryFor([]),
        findOne: async filter => savedSubmissions.find(submission => (
            String(submission._id) === String(filter._id)
            && String(submission.course) === String(filter.course)
            && !submission.isPreview
        )) || null,
        findOneAndUpdate: (filter, update) => {
            const submission = savedSubmissions.find(item => (
                String(item._id) === String(filter._id)
                && String(item.course) === String(filter.course)
                && !item.isPreview
            ));
            if (!submission) return { populate: async () => null };
            Object.assign(submission, update.$set);
            return { populate: async () => submission };
        },
        create: async values => {
            const submission = {
                ...values,
                _id: new mongoose.Types.ObjectId(),
                submittedAt: new Date(),
                populate: async function() {
                    this.activity = String(this.activity) === String(practicalActivityId)
                        ? { _id: practicalActivityId, title: practicalActivity.title, type: practicalActivity.type }
                        : { _id: assignmentActivityId, title: assignmentActivity.title, type: 'Assignment', rubricCriteria: assignmentActivity.rubricCriteria };
                    this.student = { _id: studentId, name: 'Test Student', email: 'student@example.test' };
                    return this;
                }
            };
            savedSubmissions.push(submission);
            return submission;
        }
    },
    '../models/QuizAttempt': {
        countDocuments: async () => 1,
        aggregate: async () => [{
            _id: activityId,
            count: 1,
            latestScore: 100,
            latestAttemptNumber: 1
        }],
        find: () => queryFor([{
            _id: new mongoose.Types.ObjectId(),
            course: gradeRestrictedCourse._id,
            activity: {
                _id: activityId,
                title: activity.title,
                learningOutcomeIds: activity.learningOutcomeIds
            },
            student: { _id: studentId, name: 'Test Student', email: 'student@example.test' },
            answers: [{ questionId, optionId: correctOptionId }],
            attemptNumber: 1,
            score: 100,
            submittedAt: new Date()
        }]),
        findOne: () => ({
            sort() { return this; },
            select: async () => null
        }),
        create: async values => {
            const attempt = { ...values, _id: new mongoose.Types.ObjectId(), submittedAt: new Date() };
            savedAttempts.push(attempt);
            return attempt;
        }
    },
    '../models/DiscussionPost': {
        countDocuments: async () => 0,
        aggregate: async () => [],
        find: () => queryFor([]),
        findOne: async filter => savedPosts.find(post => String(post._id) === String(filter._id) && post.status !== 'hidden') || null,
        create: async values => {
            const post = {
                ...values,
                _id: new mongoose.Types.ObjectId(),
                createdAt: new Date(),
                populate: async function() {
                    this.activity = { _id: discussionActivityId, title: discussionActivity.title, type: 'Discussion' };
                    this.author = { _id: studentId, name: 'Test Student', email: 'student@example.test', role: 'student' };
                    return this;
                }
            };
            savedPosts.push(post);
            return post;
        }
    },
    '../models/AttendanceRecord': { exists: async () => hasAttendanceRecord },
    '../models/Classroom': {
        find: filter => filter._id?.$in
            ? queryFor([linkedClassroom])
            : { distinct: async () => String(filter.teachers) === String(assignedInstructorId) ? [classroomId] : [] },
        exists: async () => true
    },
    '../models/User': {},
    '../middlewares/authMiddleware': {
        protect: (req, res, next) => {
            const isAssignedInstructor = req.headers['x-test-user'] === 'assigned';
            req.user = {
                _id: (req.headers['x-test-role'] || 'student') === 'instructor'
                    ? (isAssignedInstructor ? assignedInstructorId : instructorId)
                    : studentId,
                role: req.headers['x-test-role'] || 'student',
                grade: req.headers['x-test-grade'] ? Number(req.headers['x-test-grade']) : null,
                school: schoolId,
                academicYear: '2026',
                classroom: classroomId
            };
            next();
        },
        authorize: (...roles) => (req, res, next) => (
            roles.includes(req.user.role)
                ? next()
                : res.status(403).json({ message: 'Forbidden' })
        )
    }
};

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
    if (parent?.filename === routeFilename && Object.prototype.hasOwnProperty.call(fakeModels, request)) {
        return fakeModels[request];
    }
    return originalLoad.call(this, request, parent, isMain);
};
const learningRoutes = require('../routes/learningRoutes');
Module._load = originalLoad;

test('admins can link existing cohort classrooms to a course', async t => {
    const previousClassrooms = course.classrooms;
    const previousSchool = course.school;
    const previousAcademicYear = course.academicYear;
    const previousGrade = course.grade;
    t.after(() => {
        course.classrooms = previousClassrooms;
        course.school = previousSchool;
        course.academicYear = previousAcademicYear;
        course.grade = previousGrade;
    });

    const app = express();
    app.use(express.json());
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const response = await fetch(
        `http://127.0.0.1:${server.address().port}/api/learning/courses/${encodeURIComponent(course.catalogId)}/classrooms`,
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-role': 'admin' },
            body: JSON.stringify({ classrooms: [String(classroomId)] })
        }
    );

    assert.equal(response.status, 200);
    assert.deepEqual(course.classrooms.map(String), [String(classroomId)]);
    const { course: updatedCourse } = await response.json();
    assert.equal(updatedCourse.school, String(schoolId));
    assert.equal(updatedCourse.academicYear, '2026');
    assert.equal(updatedCourse.grade, 4);
});

test('instructors can see courses assigned to their classrooms without managing another instructor’s course', async (t) => {
    const app = express();
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/learning/courses/mine`, {
        headers: { 'x-test-role': 'instructor', 'x-test-user': 'assigned' }
    });
    assert.equal(response.status, 200);
    const { courses } = await response.json();
    assert.equal(courses.length, 1);
    assert.equal(courses.find(item => item.catalogId === assignedCourse.catalogId).isManagedByMe, false);

    const ownerResponse = await fetch(`http://127.0.0.1:${server.address().port}/api/learning/courses/mine`, {
        headers: { 'x-test-role': 'instructor' }
    });
    const ownerCourses = (await ownerResponse.json()).courses;
    assert.equal(ownerCourses.length, 1);
    assert.equal(ownerCourses[0].isManagedByMe, true);
});

test('course synchronization skips unchanged records on repeated catalog saves', async (t) => {
    syncedCourses.length = 0;
    courseSyncWriteCount = 0;
    const app = express();
    app.use(express.json());
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const endpoint = `http://127.0.0.1:${server.address().port}/api/learning/courses/catalog`;
    const payload = {
        courses: [{
            id: 'course-sync-test',
            title: 'Course sync test',
            category: 'Learning Area',
            status: 'draft',
            visibility: 'Private',
            units: []
        }]
    };
    const save = () => fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'instructor' },
        body: JSON.stringify(payload)
    });

    const firstResponse = await save();
    assert.equal(firstResponse.status, 200);
    assert.equal(courseSyncWriteCount, 1);
    const secondResponse = await save();
    assert.equal(secondResponse.status, 200);
    assert.equal(courseSyncWriteCount, 1);
    payload.courses[0].title = 'Updated course sync test';
    const changedResponse = await save();
    assert.equal(changedResponse.status, 200);
    assert.equal(courseSyncWriteCount, 2);
});

test('student course discovery filters courses outside the learner grade', async (t) => {
    const app = express();
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const endpoint = `http://127.0.0.1:${server.address().port}/api/learning/courses/public`;
    const lowerGradeResponse = await fetch(endpoint, { headers: { 'x-test-grade': '3' } });
    assert.equal(lowerGradeResponse.status, 200);
    assert.deepEqual((await lowerGradeResponse.json()).courses, []);

    const matchingGradeResponse = await fetch(endpoint, { headers: { 'x-test-grade': '4' } });
    assert.equal(matchingGradeResponse.status, 200);
    const { courses } = await matchingGradeResponse.json();
    assert.deepEqual(courses.map(item => item.catalogId), [gradeRestrictedCourse.catalogId]);

    const secondPageResponse = await fetch(`${endpoint}?page=2&limit=1`, { headers: { 'x-test-grade': '4' } });
    assert.equal(secondPageResponse.status, 200);
    const secondPage = await secondPageResponse.json();
    assert.deepEqual(secondPage.courses, []);
    assert.equal(secondPage.pagination.page, 2);
    assert.equal(secondPage.pagination.hasNextPage, false);

    const invalidPageResponse = await fetch(`${endpoint}?page=1&limit=101`, { headers: { 'x-test-grade': '4' } });
    assert.equal(invalidPageResponse.status, 400);
});

test('student course activity summary batches enrolled-course activities and responses', async (t) => {
    const app = express();
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/learning/student/course-activity-summary?page=1&limit=20`, {
        headers: { 'x-test-grade': '4' }
    });
    assert.equal(response.status, 200);
    const { activities, pagination } = await response.json();
    assert.equal(activities.length, 1);
    assert.equal(activities[0].catalogId, gradeRestrictedCourse.catalogId);
    assert.equal(activities[0].quizQuestions[0].options[0].isCorrect, undefined);
    assert.equal(activities[0].quizAttemptCount, 1);
    assert.equal(activities[0].latestQuizScore, 100);
    assert.equal(activities[0].submissionCount, 0);
    assert.equal(activities[0].discussionPostCount, 0);
    assert.deepEqual(pagination, { page: 1, limit: 20, total: 1, totalPages: 1, hasNextPage: false });
});

test('student activity routes hide quiz keys, grade attempts server-side, and require enrollment', async (t) => {
    const app = express();
    app.use(express.json());
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const baseUrl = `http://127.0.0.1:${server.address().port}/api/learning`;
    const activitiesResponse = await fetch(`${baseUrl}/courses/catalog-1/activities`);
    assert.equal(activitiesResponse.status, 200);
    const { activities } = await activitiesResponse.json();
    assert.equal(activities[0].quizQuestions[0].options[0].isCorrect, undefined);
    assert.deepEqual(activities[0].learningOutcomeIds, ['outcome-conversation-1']);

    const attemptResponse = await fetch(`${baseUrl}/courses/catalog-1/activities/${activityId}/quiz-attempts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            answers: [{ questionId: String(questionId), optionId: String(correctOptionId) }],
            score: 0
        })
    });
    assert.equal(attemptResponse.status, 201);
    const { attempt } = await attemptResponse.json();
    assert.equal(attempt.score, 100);
    assert.equal(savedAttempts[0].student.toString(), String(studentId));
    assert.equal(savedAttempts[0].score, 100);

    isEnrolled = false;
    const deniedResponse = await fetch(`${baseUrl}/courses/catalog-1/activities/${activityId}/quiz-attempts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            answers: [{ questionId: String(questionId), optionId: String(correctOptionId) }]
        })
    });
    assert.equal(deniedResponse.status, 403);
    assert.equal(savedAttempts.length, 1);
});

test('instructors can link activities to course outcomes and unknown links are rejected', async (t) => {
    savedCourseActivities.length = 0;
    const app = express();
    app.use(express.json());
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const endpoint = `http://127.0.0.1:${server.address().port}/api/learning/courses/catalog-1/activities`;
    const payload = {
        activities: [{
            id: 'assignment-with-outcome',
            type: 'Assignment',
            title: 'Conversation practice',
            instructions: 'Submit a short role-play',
            status: 'Draft',
            learningOutcomeIds: ['outcome-conversation-1'],
            rubricCriteria: [{
                id: 'criterion-evidence',
                label: 'Use of evidence',
                description: 'Uses evidence in the response',
                maxScore: 4
            }]
        }]
    };
    const invalidResponse = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'instructor' },
        body: JSON.stringify({
            activities: [{ ...payload.activities[0], learningOutcomeIds: ['unknown-outcome'] }]
        })
    });
    assert.equal(invalidResponse.status, 400);
    assert.equal(savedCourseActivities.length, 0);

    const invalidRubricResponse = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'instructor' },
        body: JSON.stringify({
            activities: [{
                ...payload.activities[0],
                rubricCriteria: [{ ...payload.activities[0].rubricCriteria[0], maxScore: 11 }]
            }]
        })
    });
    assert.equal(invalidRubricResponse.status, 400);
    assert.equal(savedCourseActivities.length, 0);

    const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'instructor' },
        body: JSON.stringify(payload)
    });
    assert.equal(response.status, 200);
    assert.deepEqual(savedCourseActivities[0].learningOutcomeIds, ['outcome-conversation-1']);
    assert.deepEqual(savedCourseActivities[0].rubricCriteria, payload.activities[0].rubricCriteria);
    const { activities } = await response.json();
    assert.deepEqual(activities.find(item => item.id === payload.activities[0].id).rubricCriteria, payload.activities[0].rubricCriteria);
});

test('students can persist assignment responses and discussion questions and replies', async (t) => {
    isEnrolled = true;
    savedSubmissions.length = 0;
    savedPosts.length = 0;
    const app = express();
    app.use(express.json());
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const baseUrl = `http://127.0.0.1:${server.address().port}/api/learning/courses/catalog-1/activities`;
    const submissionResponse = await fetch(`${baseUrl}/${assignmentActivityId}/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responseText: 'My saved assignment response' })
    });
    assert.equal(submissionResponse.status, 201);
    assert.equal(savedSubmissions[0].student._id.toString(), String(studentId));
    assert.equal(savedSubmissions[0].responseText, 'My saved assignment response');
    assert.equal(savedSubmissions[0].rubricCriteria[0].id, 'criterion-evidence');

    const questionResponse = await fetch(`${baseUrl}/${discussionActivityId}/discussions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'How should I approach this topic?' })
    });
    assert.equal(questionResponse.status, 201);
    const { discussionPost: question } = await questionResponse.json();
    assert.equal(question.parentPostId, null);
    assert.equal(savedPosts[0].author._id.toString(), String(studentId));

    const replyResponse = await fetch(`${baseUrl}/${discussionActivityId}/discussions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Here is a helpful answer.', parentPostId: question.id })
    });
    assert.equal(replyResponse.status, 201);
    const { discussionPost: reply } = await replyResponse.json();
    assert.equal(reply.parentPostId, question.id);
    assert.equal(savedPosts.length, 2);

    const practicalResponse = await fetch(`${baseUrl}/${practicalActivityId}/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responseText: 'I built and tested the model.' })
    });
    assert.equal(practicalResponse.status, 201);
    assert.equal(savedSubmissions[1].activity._id.toString(), String(practicalActivityId));

    const gradingEndpoint = `${baseUrl.replace('/activities', '')}/submissions/${savedSubmissions[0]._id}`;
    const gradeResponse = await fetch(gradingEndpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'instructor' },
        body: JSON.stringify({
            grade: 75,
            feedback: 'You supported your response with useful evidence.',
            rubricScores: [{ criterionId: 'criterion-evidence', score: 3 }]
        })
    });
    assert.equal(gradeResponse.status, 200);
    const { submission: gradedSubmission } = await gradeResponse.json();
    assert.equal(gradedSubmission.grade, 75);
    assert.deepEqual(gradedSubmission.rubricScores, [{ criterionId: 'criterion-evidence', score: 3 }]);

    const invalidGradeResponse = await fetch(gradingEndpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'instructor' },
        body: JSON.stringify({
            grade: 75,
            rubricScores: [{ criterionId: 'criterion-evidence', score: 5 }]
        })
    });
    assert.equal(invalidGradeResponse.status, 400);

    isEnrolled = false;
    const deniedResponse = await fetch(`${baseUrl}/${discussionActivityId}/discussions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'This should not be saved.' })
    });
    assert.equal(deniedResponse.status, 403);
    assert.equal(savedPosts.length, 2);
});

test('student activity responses include quiz learning outcome links', async (t) => {
    isEnrolled = true;
    const app = express();
    app.use(express.json());
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/learning/courses/catalog-1/activity-responses`);
    assert.equal(response.status, 200);
    const { quizAttempts, pagination } = await response.json();
    assert.deepEqual(quizAttempts[0].learningOutcomeIds, ['outcome-conversation-1']);
    assert.deepEqual(pagination.quizAttempts, {
        page: 1,
        limit: 50,
        total: 1,
        totalPages: 1,
        hasNextPage: false
    });
});

test('instructors can delete their own draft courses without linked learner data', async (t) => {
    const previousEnrollment = isEnrolled;
    const previousStatus = course.status;
    const previousDeleteCount = deletedCourseIds.length;
    isEnrolled = false;
    course.status = 'draft';

    const app = express();
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => {
        isEnrolled = previousEnrollment;
        course.status = previousStatus;
        return new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
    });

    const endpoint = `http://127.0.0.1:${server.address().port}/api/learning/courses/${encodeURIComponent(course.catalogId)}`;
    const response = await fetch(endpoint, { method: 'DELETE', headers: { 'x-test-role': 'instructor' } });
    assert.equal(response.status, 200);
    assert.equal(deletedCourseIds.length, previousDeleteCount + 1);
    assert.equal(deletedCourseIds.at(-1), String(course._id));

    const otherOwnerResponse = await fetch(endpoint, {
        method: 'DELETE',
        headers: { 'x-test-role': 'instructor', 'x-test-user': 'assigned' }
    });
    assert.equal(otherOwnerResponse.status, 404);
});

test('course deletion rejects published courses and drafts with activity data', async (t) => {
    const previousEnrollment = isEnrolled;
    const previousActivity = hasCourseActivity;
    const previousStatus = course.status;
    const previousDeleteCount = deletedCourseIds.length;
    isEnrolled = false;

    const app = express();
    app.use('/api/learning', learningRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => {
        isEnrolled = previousEnrollment;
        hasCourseActivity = previousActivity;
        course.status = previousStatus;
        return new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
    });

    const endpoint = `http://127.0.0.1:${server.address().port}/api/learning/courses/${encodeURIComponent(course.catalogId)}`;
    course.status = 'published';
    const publishedResponse = await fetch(endpoint, { method: 'DELETE', headers: { 'x-test-role': 'instructor' } });
    assert.equal(publishedResponse.status, 409);

    course.status = 'draft';
    hasCourseActivity = true;
    const linkedResponse = await fetch(endpoint, { method: 'DELETE', headers: { 'x-test-role': 'instructor' } });
    assert.equal(linkedResponse.status, 409);
    assert.equal(deletedCourseIds.length, previousDeleteCount);
});
