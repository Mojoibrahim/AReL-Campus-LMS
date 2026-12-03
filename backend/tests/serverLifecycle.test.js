const test = require('node:test');
const assert = require('node:assert/strict');
const { isReady, shutdownServer } = require('../Utils/serverLifecycle');

test('readiness requires a connected database and no shutdown in progress', () => {
    assert.equal(isReady({ readyState: 1 }, false), true);
    assert.equal(isReady({ readyState: 0 }, false), false);
    assert.equal(isReady({ readyState: 1 }, true), false);
});

test('shutdown closes the HTTP server before disconnecting the database', async () => {
    const events = [];
    const server = {
        listening: true,
        close(callback) {
            events.push('close');
            callback();
        }
    };

    await shutdownServer(server, async () => events.push('disconnect'), 5);
    assert.deepEqual(events, ['close', 'disconnect']);
});

test('shutdown still disconnects the database if closing HTTP fails', async () => {
    const closeError = new Error('HTTP close failed');
    let disconnected = false;
    const server = {
        listening: true,
        close(callback) {
            callback(closeError);
        }
    };

    await assert.rejects(
        shutdownServer(server, async () => { disconnected = true; }, 5),
        error => error === closeError
    );
    assert.equal(disconnected, true);
});
