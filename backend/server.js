const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const User = require('./models/User');
const { OpenAI } = require('openai'); // Added for OpenRouter
require('dotenv').config();
const { isReady, shutdownServer } = require('./Utils/serverLifecycle');

// Import your M-Pesa routes
const mpesaRoutes = require('./routes/mpesaRoutes'); 
const authRoutes = require('./routes/authRoutes');
const learningRoutes = require('./routes/learningRoutes');
const schoolRoutes = require('./routes/schoolRoutes');

const app = express();
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === 'production';
const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
const frontendOrigin = new URL(frontendUrl).origin;
const backendUrl = (process.env.BACKEND_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
let httpServer;
let shuttingDown = false;
let shutdownPromise;

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 bytes to sign and verify authentication tokens');
}

// Middleware
app.use(cors({ origin: frontendOrigin, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.set('trust proxy', isProduction ? 1 : false);

const sessionSecret = process.env.SESSION_SECRET || jwtSecret;

app.use(session({
    secret: sessionSecret || 'local-development-session-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: isProduction ? 'none' : 'lax',
        secure: isProduction,
        maxAge: 24 * 60 * 60 * 1000
    }
}));
app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => {
    User.findById(id).then(user => done(null, user)).catch(done);
});

if (googleClientId && googleClientSecret) {
    passport.use(new GoogleStrategy({
        clientID: googleClientId,
        clientSecret: googleClientSecret,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || `${backendUrl}/auth/google/callback`
    }, async (accessToken, refreshToken, profile, done) => {
        try {
            const email = profile.emails?.[0]?.value?.toLowerCase();
            if (!email || profile._json.email_verified !== true) {
                return done(null, false, { message: 'Google did not provide a verified email address' });
            }

            let user = await User.findOne({ googleId: profile.id });
            if (!user) {
                user = await User.findOne({ email });
                if (user && user.googleId && user.googleId !== profile.id) {
                    return done(null, false, { message: 'This email is already linked to another Google account' });
                }
            }

            if (!user) {
                user = new User({
                    googleId: profile.id,
                    email,
                    name: profile.displayName || 'New User',
                    profilePicture: profile.photos?.[0]?.value || '',
                    isVerified: true
                });
            } else {
                user.googleId = profile.id;
                user.isVerified = true;
                if (!user.profilePicture && profile.photos?.[0]?.value) {
                    user.profilePicture = profile.photos[0].value;
                }
            }

            await user.save();
            return done(null, user);
        } catch (error) {
            return done(error);
        }
    }));
}

// Dynamically import the ES Module for local embeddings
let generateEmbedding;
import('@xenova/transformers')
    .then(({ pipeline }) => pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2'))
    .then(embedding => {
        generateEmbedding = embedding;
        console.log('AI Embedding Model loaded.');
    })
    .catch(error => {
        console.error('AI Embedding Model could not be loaded:', error);
    });

// Initialize OpenRouter
const openrouter = new OpenAI({
    apiKey: process.env.OPENROUTER_API_KEY,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
        'HTTP-Referer': 'http://localhost:5000',
        'X-OpenRouter-Title': 'MERN RAG Chatbot'
    }
});

// Register the M-Pesa API routes
app.use('/api/mpesa', mpesaRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/learning', learningRoutes);
app.use('/api/schools', schoolRoutes);

app.get('/health/live', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.get('/health/ready', (req, res) => {
    const ready = isReady(mongoose.connection, shuttingDown);
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready' });
});

app.get('/auth/google', (req, res, next) => {
    if (!googleClientId || !googleClientSecret) {
        return res.status(503).send('Google sign-in is not configured on the server.');
    }
    return passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

app.get('/auth/google/callback', (req, res, next) => {
    if (!googleClientId || !googleClientSecret) {
        return res.status(503).send('Google sign-in is not configured on the server.');
    }
    return passport.authenticate('google', {
        failureRedirect: `${frontendOrigin}/auth/callback`
    })(req, res, next);
}, (req, res) => {
    res.redirect(`${frontendOrigin}/auth/callback`);
});

// AI RAG Chatbot Route
app.post('/api/chat', async (req, res) => {
    try {
        const { question } = req.body;
        if (!generateEmbedding) return res.status(503).json({ error: "AI model is still loading" });

        // 1. Embed the user's question
        const queryOutput = await generateEmbedding(question, { pooling: 'mean', normalize: true });
        const queryVector = Array.from(queryOutput.data);

        // 2. Perform Vector Search in MongoDB Atlas
        // mongoose.connection.db provides access to the raw MongoDB driver for aggregations
        const searchResults = await mongoose.connection.db.collection('documents').aggregate([
            {
                $vectorSearch: {
                    index: "vector_index", // Must match your Atlas Search Index name
                    path: "embedding",
                    queryVector: queryVector,
                    numCandidates: 10,
                    limit: 5
                }
            },
            { $project: { text: 1, _id: 0, score: { $meta: "vectorSearchScore" } } }
        ]).toArray();

        // 3. Construct the vector context payload
        const vectorContext = searchResults.map(doc => doc.text).join('\n\n');

        // 4. Use only knowledge-base content in the model context.
        const finalContext = `Knowledge Base:\n${vectorContext}`;

        // 5. Generate Answer via OpenRouter
        const completion = await openrouter.chat.completions.create({
            model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.1-8b-instruct',
            messages: [
                { 
                    role: 'system', 
                    content: `You are a helpful assistant. Use the following context to answer the user's question. If the answer is not in the context, say you don't know.\n\nContext:\n${finalContext}` 
                },
                { role: 'user', content: question }
            ]
        });

        res.json({ answer: completion.choices[0].message.content });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Something went wrong with the AI chat." });
    }
});

// Test Route
app.get('/', (req, res) => {
    res.send('M-Pesa and AI Backend is running');
});

// Database startup
const migrateLegacyCourseTopics = async () => {
    const courses = mongoose.connection.db.collection('Courses');
    const cursor = courses.find({ units: { $type: 'array' } }, { projection: { units: 1 } });
    let migratedCount = 0;
    const isNormalizedTopic = topic => (
        topic
        && typeof topic === 'object'
        && !Array.isArray(topic)
        && typeof topic.title === 'string'
        && topic.title.trim()
        && ['lesson', 'reading', 'video', 'audio', 'activity', 'download'].includes(topic.type)
        && typeof topic.content === 'string'
        && typeof topic.contentUrl === 'string'
        && typeof topic.language === 'string'
        && (topic.estimatedMinutes === null || Number.isInteger(topic.estimatedMinutes))
        && typeof topic.downloadable === 'boolean'
    );
    for await (const course of cursor) {
        const needsMigration = (course.units || []).some(unit => (
            !Array.isArray(unit.modules)
            || unit.modules.some(module => (
                !Array.isArray(module.topics)
                || module.topics.some(topic => !isNormalizedTopic(topic))
            ))
        ));
        if (!needsMigration) continue;

        const units = (course.units || []).map(unit => ({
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
        await courses.updateOne({ _id: course._id }, { $set: { units } });
        migratedCount += 1;
    }
    if (migratedCount) console.log(`Normalized course topics for ${migratedCount} existing courses`);
};

const startServer = async () => {
    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI must be configured before starting the backend');
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB Connected to learning-management-system database');
    await migrateLegacyCourseTopics();

    httpServer = await new Promise((resolve, reject) => {
        const server = app.listen(PORT);
        const handleError = error => {
            server.off('listening', handleListening);
            reject(error);
        };
        const handleListening = () => {
            server.off('error', handleError);
            resolve(server);
        };
        server.once('error', handleError);
        server.once('listening', handleListening);
    });
    console.log(`Server running on port ${PORT}`);
};

const shutdown = signal => {
    if (shutdownPromise) return shutdownPromise;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down HTTP and MongoDB connections`);
    shutdownPromise = shutdownServer(httpServer, () => mongoose.disconnect())
        .then(() => console.log('Backend shutdown complete'))
        .catch(error => {
            console.error('Backend shutdown failed:', error);
            process.exitCode = 1;
        });
    return shutdownPromise;
};

if (require.main === module) {
    startServer()
        .then(() => {
            process.once('SIGINT', () => shutdown('SIGINT'));
            process.once('SIGTERM', () => shutdown('SIGTERM'));
        })
        .catch(async error => {
            console.error('Backend startup failed:', error);
            try {
                await mongoose.disconnect();
            } catch (disconnectError) {
                console.error('Failed to disconnect MongoDB after startup failure:', disconnectError);
            }
            process.exitCode = 1;
        });
}