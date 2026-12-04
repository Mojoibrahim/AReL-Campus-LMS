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
