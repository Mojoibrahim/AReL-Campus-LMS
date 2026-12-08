const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');

test('local accounts require a password', async () => {
    const user = new User({ email: 'learner@example.com', name: 'Learner' });

    await assert.rejects(user.validate(), error => Boolean(error.errors.password));
});

test('Google OAuth accounts can be created without a password', async () => {
    const user = new User({
        email: 'google@example.com',
        name: 'Google User',
        googleId: 'google-user-id'
    });

    await user.validate();
});

test('Facebook OAuth accounts can be created without a password', async () => {
    const user = new User({
        email: 'facebook@example.com',
        name: 'Facebook User',
        facebookId: 'facebook-user-id'
    });

    await user.validate();
});

test('student profile fields are stored on the user record', async () => {
    const user = new User({
        email: 'profile@example.com',
        name: 'Profile Learner',
        password: 'password123',
        dateOfBirth: '2004-07-27',
        gender: 'Prefer not to say',
        countryOfBirth: 'Sudan',
        camp: 'Kalobeyei Village 2',
        neighborhood: '2',
        household: '12'
    });

    await user.validate();
    assert.equal(user.camp, 'Kalobeyei Village 2');
    assert.equal(user.dateOfBirth.toISOString().slice(0, 10), '2004-07-27');
});

test('student accounts receive unique numeric AReL IDs', async () => {
    const first = new User({
        _id: new User.base.Types.ObjectId('000000000000000000000001'),
        email: 'first-learner@example.com',
        name: 'First Learner',
        password: 'password123'
    });
    const second = new User({
        _id: new User.base.Types.ObjectId('000000000000000000000002'),
        email: 'second-learner@example.com',
        name: 'Second Learner',
        password: 'password123'
    });

    await first.validate();
    await second.validate();

    assert.match(first.studentId, /^AReL-\d+$/);
    assert.match(second.studentId, /^AReL-\d+$/);
    assert.notEqual(first.studentId, second.studentId);
});

test('camp address numbers reject non-numeric values', async () => {
    const user = new User({
        email: 'invalid-address@example.com',
        name: 'Profile Learner',
        password: 'password123',
        camp: 'Kakuma 1',
        zone: 'A'
    });

    await assert.rejects(user.validate(), error => Boolean(error.errors.zone));
});

test('student profile rejects camp values outside the available options', async () => {
    const user = new User({
        email: 'invalid-camp@example.com',
        name: 'Profile Learner',
        password: 'password123',
        camp: 'Other'
    });

    await assert.rejects(user.validate(), error => Boolean(error.errors.camp));
});
