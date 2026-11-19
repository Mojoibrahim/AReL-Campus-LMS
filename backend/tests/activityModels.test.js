const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Course = require('../models/Course');
const CourseActivity = require('../models/CourseActivity');
const Submission = require('../models/Submission');
const QuizAttempt = require('../models/QuizAttempt');
const DiscussionPost = require('../models/DiscussionPost');

const objectId = () => new mongoose.Types.ObjectId();

test('courses accept CBC grade and learning-area metadata while keeping it optional', async () => {
    const course = new Course({
        title: 'Grade 2 English',
        slug: 'grade-2-english',
        description: 'CBC-aligned course',
        instructor: objectId(),
        category: 'Languages',
        grade: 2,
        learningArea: 'English'
    });
    await course.validate();

    course.grade = 10;
    await assert.rejects(course.validate(), error => Boolean(error.errors.grade));

    course.grade = 2.5;
    await assert.rejects(course.validate(), error => Boolean(error.errors.grade));

    course.grade = undefined;
    course.learningArea = undefined;
    await course.validate();
});

test('course units validate CBC term, strands, learning outcomes, experiences, and inquiry questions', async () => {
    const course = new Course({
        title: 'Grade 2 English',
        slug: 'grade-2-english-unit',
        description: 'CBC-aligned course',
        instructor: objectId(),
        category: 'Languages',
        grade: 2,
        learningArea: 'English',
        units: [{
            title: 'Oral language',
            term: 1,
            strand: 'Listening and speaking',
            subStrand: 'Conversation',
            specificLearningOutcomes: [{ id: 'outcome-conversation-1', description: 'Participate in a conversation' }],
            suggestedLearningExperiences: ['Role-play a short conversation'],
            keyInquiryQuestions: ['How do we take turns when speaking?']
        }]
    });
    await course.validate();

    course.units[0].term = 4;
    await assert.rejects(course.validate(), error => Boolean(error.errors['units.0.term']));
});

test('quiz activities validate questions and exactly one correct option', async () => {
    const activity = new CourseActivity({
        course: objectId(),
        instructor: objectId(),
        clientId: 'quiz-1',
        type: 'Quiz',
        title: 'Course quiz',
        instructions: 'Answer the question',
        learningOutcomeIds: ['outcome-conversation-1'],
        quizQuestions: [{
            prompt: 'Which answer is correct?',
            options: [
                { text: 'Correct answer', isCorrect: true },
                { text: 'Incorrect answer', isCorrect: false }
            ]
        }]
    });
    await activity.validate();
    assert.deepEqual(activity.learningOutcomeIds, ['outcome-conversation-1']);

    activity.quizQuestions[0].options[0].isCorrect = false;
    await assert.rejects(activity.validate(), error => Boolean(error.errors['quizQuestions.0.options']));
});

test('practical tasks support configurable rubric criteria', async () => {
    const activity = new CourseActivity({
        course: objectId(),
        instructor: objectId(),
        clientId: 'practical-task-1',
        type: 'Practical Task',
        title: 'Build a model',
        instructions: 'Submit a photo and reflection',
        rubricCriteria: [{
            id: 'criterion-evidence',
            label: 'Use of evidence',
            description: 'Shows the completed model and explains how it works',
            maxScore: 4
        }]
    });
    await activity.validate();

    const submission = new Submission({
        course: activity.course,
        activity: objectId(),
        student: objectId(),
        assignmentTitle: 'Build a model',
        rubricCriteria: activity.rubricCriteria,
        rubricScores: [{ criterionId: 'criterion-evidence', score: 3 }]
    });
    await submission.validate();
});

test('assignment submissions support text-only responses linked to an activity', async () => {
    const submission = new Submission({
        course: objectId(),
        activity: objectId(),
        student: objectId(),
        assignmentTitle: 'Written reflection',
        responseText: 'My response'
    });
    await submission.validate();
});

test('quiz attempts require a valid score, attempt number, and answers', async () => {
    const attempt = new QuizAttempt({
        course: objectId(),
        activity: objectId(),
        student: objectId(),
        answers: [{ questionId: objectId(), optionId: objectId() }],
        attemptNumber: 1,
        score: 75
    });
    await attempt.validate();

    attempt.score = 101;
    await assert.rejects(attempt.validate(), error => Boolean(error.errors.score));
});

test('discussion replies can reference a parent post', async () => {
    const post = new DiscussionPost({
        course: objectId(),
        activity: objectId(),
        author: objectId(),
        parentPost: objectId(),
        message: 'Here is my reply'
    });
    await post.validate();
});
