const isReady = (connection, shuttingDown) => !shuttingDown && connection.readyState === 1;

const closeServer = (server, timeoutMs = 10000) => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
        if (typeof server.closeAllConnections === 'function') {
            server.closeAllConnections();
        }
    }, timeoutMs);
    timeout.unref();

    try {
        server.close(error => {
            clearTimeout(timeout);
            if (error) reject(error);
            else resolve();
        });
    } catch (error) {
        clearTimeout(timeout);
        reject(error);
    }
});

const shutdownServer = async (server, disconnect, timeoutMs) => {
    let closeError;
    if (server?.listening) {
        try {
            await closeServer(server, timeoutMs);
        } catch (error) {
            closeError = error;
        }
    }

    try {
        await disconnect();
    } catch (disconnectError) {
        if (closeError) {
            throw new AggregateError([closeError, disconnectError], 'HTTP and database shutdown both failed');
        }
        throw disconnectError;
    }

    if (closeError) throw closeError;
};

module.exports = { isReady, shutdownServer };
