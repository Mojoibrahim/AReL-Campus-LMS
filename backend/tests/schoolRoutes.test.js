const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const mongoose = require('mongoose');
const express = require('express');

const routeFilename = path.resolve(__dirname, '../routes/schoolRoutes.js');
const classroomId = new mongoose.Types.ObjectId();
const previousClassroomId = new mongoose.Types.ObjectId();
const schoolId = new mongoose.Types.ObjectId();
const teacherId = new mongoose.Types.ObjectId();
const learnerId = new mongoose.Types.ObjectId();
const writes = [];
let learnerUpdates = 0;
let transactionAborted = false;
let transactionCommitted = false;
let sessionEnded = false;
let failOnSecondLearnerUpdate = true;

const transactionSession = {
    async withTransaction(callback) {
        try {
            await callback(this);
            transactionCommitted = true;
        } catch (error) {
            transactionAborted = true;
            throw error;
        }
    },
    async endSession() {
        sessionEnded = true;
    }
};

mongoose.startSession = async () => transactionSession;

const classroom = {
    _id: classroomId,
    school: schoolId,
    academicYear: '2026',
    grade: 4,
    stream: 'A',
    teachers: [],
    learners: [],
    async save({ session }) {
        writes.push({ name: 'save-classroom', session });
    },
    async populate() {
        this.school = { _id: schoolId, name: 'Test school', competencyLevels: [] };
        return this;
    }
};

const query = value => ({
    populate() {
        return this;
    },
    sort() {
        return this;
    },
    skip() {
        return this;
    },
    limit() {
        return this;
    },
    select() {
        return this;
    },
    session(session) {
        assert.equal(session, transactionSession);
        return this;
    },
    then(resolve, reject) {
        return Promise.resolve(value).then(resolve, reject);
    }
});

const fakeModels = {
    '../models/School': {},
    '../models/Classroom': {
        countDocuments: async () => 1,
        findById: () => query(classroom),
        find: filter => query(Object.keys(filter).length ? [{ _id: previousClassroomId }] : [classroom]),
        updateMany: async (_filter, _update, options) => {
            writes.push({ name: 'detach-previous-class', session: options.session });
        }
    },
    '../models/User': {
        find: filter => query(filter.role === 'instructor' ? [{ _id: teacherId }] : [{ _id: learnerId }]),
        updateMany: async (_filter, _update, options) => {
            learnerUpdates += 1;
            writes.push({ name: `update-learners-${learnerUpdates}`, session: options.session });
            if (failOnSecondLearnerUpdate && learnerUpdates === 2) {
                throw new Error('Simulated learner update failure');
            }
        }
    },
    '../middlewares/authMiddleware': {
        protect: (req, _res, next) => {
            req.user = { _id: teacherId, role: 'admin' };
            next();
        },
        authorize: () => (_req, _res, next) => {
            next();
        }
    }
};

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
    if (parent?.filename === routeFilename && Object.prototype.hasOwnProperty.call(fakeModels, request)) {
        return fakeModels[request];
    }
    return originalLoad.call(this, request, parent, isMain);
};
const schoolRoutes = require('../routes/schoolRoutes');
Module._load = originalLoad;

test('classroom lists return page metadata and reject invalid pagination', async t => {
    const app = express();
    app.use('/api/schools', schoolRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    classroom.school = { _id: schoolId, name: 'Test school', competencyLevels: [] };
    const endpoint = `http://127.0.0.1:${server.address().port}/api/schools/classrooms`;
    const response = await fetch(`${endpoint}?page=1&limit=1`);
    assert.equal(response.status, 200);
    const { classrooms, pagination } = await response.json();
    assert.equal(classrooms.length, 1);
    assert.deepEqual(pagination, { page: 1, limit: 1, total: 1, totalPages: 1, hasNextPage: false });

    const invalidResponse = await fetch(`${endpoint}?page=0&limit=1`);
    assert.equal(invalidResponse.status, 400);
});

test('cohort creation rejects invalid or reversed date ranges', async t => {
    const app = express();
    app.use(express.json());
    app.use('/api/schools', schoolRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const endpoint = `http://127.0.0.1:${server.address().port}/api/schools/schools/${schoolId}/classrooms`;
    const create = dates => fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            academicYear: '2026',
            grade: 4,
            stream: 'B',
            ...dates
        })
    });

    assert.equal((await create({ startDate: '2026-02-30' })).status, 400);
    assert.equal((await create({ startDate: '2026-08-01', endDate: '2026-07-31' })).status, 400);
});

test('classroom assignment writes share a transaction and abort together on failure', async t => {
    const app = express();
    app.use(express.json());
    app.use('/api/schools', schoolRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
    }));

    const request = () => fetch(`http://127.0.0.1:${server.address().port}/api/schools/classrooms/${classroomId}/assignments`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teachers: [String(teacherId)], learners: [String(learnerId)] })
    });

    const originalConsoleError = console.error;
    console.error = () => {};
    let response;
    try {
        response = await request();
    } finally {
        console.error = originalConsoleError;
    }

    assert.equal(response.status, 500);
    assert.equal(transactionAborted, true);
    assert.equal(transactionCommitted, false);
    assert.equal(sessionEnded, true);
    assert.deepEqual(writes.map(write => write.name), [
        'detach-previous-class',
        'update-learners-1',
        'update-learners-2'
    ]);
    assert.ok(writes.every(write => write.session === transactionSession));

    writes.length = 0;
    learnerUpdates = 0;
    transactionAborted = false;
    transactionCommitted = false;
    sessionEnded = false;
    failOnSecondLearnerUpdate = false;

    response = await request();

    assert.equal(response.status, 200);
    assert.equal(transactionCommitted, true);
    assert.equal(transactionAborted, false);
    assert.equal(sessionEnded, true);
    assert.deepEqual(writes.map(write => write.name), [
        'detach-previous-class',
        'update-learners-1',
        'update-learners-2',
        'save-classroom'
    ]);
    assert.ok(writes.every(write => write.session === transactionSession));
    const { classroom: updatedClassroom } = await response.json();
    assert.deepEqual(updatedClassroom.teacherIds, [String(teacherId)]);
    assert.deepEqual(updatedClassroom.learnerIds, [String(learnerId)]);
});
