# LMS
LMS

## CBC course metadata

Instructor courses can be tagged with a grade (1-9), learning area, term, strand, sub-strand, specific learning outcomes, suggested learning experiences, and key inquiry questions. Curriculum metadata can record the framework, authority, version, source reference or URL, and license. These fields are teacher-entered references, not verification that a course is KICD-approved. The repository does not include an authoritative KICD curriculum catalog or approved learning materials; schools must verify sources and licensing before publishing content.

Learning outcomes can describe expected assessment evidence. Activities support quizzes, assignments, discussions, and practical work, with outcome links and teacher-defined rubrics. Submissions may include written responses or file evidence. Quiz scores, rubric descriptors, learner reflections, and teacher feedback are retained with their assessment responses; the app does not treat a percentage as the sole measure of learning. Schools may configure their own competency descriptors.

The student Submissions page retrieves published activities and their submission, quiz-attempt, and discussion counts through `GET /api/learning/student/course-activity-summary`.

Course lists, enrollments, classrooms, activity-response lists, and the student activity summary support `page` and `limit` query parameters. Responses include pagination metadata; page size defaults to 50 and is capped at 100. Browsable student and instructor lists expose “Load more” controls, while dashboards that need complete datasets fetch the API pages as needed.

### School placement and access

Administrators can create schools and academic years, create grade/stream classrooms, assign instructors and learners, and configure school competency descriptors in the School Placement section. The authenticated API is mounted at `/api/schools`:

- `GET/POST /api/schools/schools` lists and creates schools.
- `GET /api/schools/classrooms` lists only the signed-in instructor's or learner's assigned classrooms (administrators can list all).
- `POST /api/schools/schools/:schoolId/classrooms` creates a classroom with its grade, year, learning areas, teachers, and learners.
- `PUT /api/schools/classrooms/:classroomId/assignments` updates teacher and learner assignments.
- `PUT /api/schools/schools/:schoolId/competency-levels` configures up to ten school performance descriptors.

Course discovery, enrollment, activity access, class lists, attendance, and teacher response views are constrained by available grade, school, year, classroom, or teacher assignment data. Legacy courses without placement metadata remain available according to their existing visibility and enrollment rules. If placement has not been configured for a school, grade-specific catalog filtering is necessarily limited.

### Offline learning

The app shell and static resources are cached by the service worker. A signed-in learner can explicitly save a published course's outline and text lessons to this browser and queue assignment/practical submissions, including supported file evidence, in IndexedDB. Queued work synchronizes when connectivity returns; sync status and errors are shown in the student dashboard. The queue is idempotent on retry.

Offline support is intentionally limited: API-backed activities, quizzes, discussions, video streaming, and new enrollment still require a connection. Cached lesson text and queued work are stored on the device, not encrypted by this app; use care on shared devices and clear browser data when appropriate. This is not a substitute for testing on target low-cost phones and browsers.

### Learner onboarding and sample courses

Registration requests only the account details currently needed and recommends teacher- or caregiver-assisted setup for younger learners. Administrators can place learners into classrooms after onboarding. There is not yet a separate guardian account or communication portal. Date of birth, gender, and residence are no longer requested or returned by the learner profile API; existing legacy database values are not automatically purged and should be handled under the school's retention policy. Sample courses are marked as demo content and labeled in learner-facing views; replace them with school-verified, appropriately licensed material before production use.

## Backend authentication configuration

Set a dedicated, high-entropy `JWT_SECRET` of at least 32 bytes in `backend/.env` before starting the backend. The server refuses to start without it and does not use a built-in fallback. Use the same value across backend instances; changing it invalidates existing JWTs. You may generate a value with:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Docker deployment

The backend image runs the production Node.js server, and the frontend image builds and serves static assets with Nginx. Start both services with `docker compose up --build`. The frontend API URL defaults to `http://localhost:5000`; set `VITE_BACKEND_URL` before building for deployments where the browser reaches the backend at a different public URL. Configure `FRONTEND_URL` and `BACKEND_URL` in `backend/.env` to match the deployed origins and OAuth callback URLs.

Classroom assignment updates use MongoDB transactions. The configured MongoDB deployment must support transactions (for example, MongoDB Atlas or a replica set).

The backend starts accepting requests only after MongoDB connects and the legacy course-topic migration completes. `GET /health/live` reports process liveness, while `GET /health/ready` returns `503` until MongoDB is ready or while shutdown is in progress. `SIGINT` and `SIGTERM` initiate graceful HTTP and MongoDB shutdown; lingering HTTP connections are force-closed after ten seconds.

## Continuous integration

GitHub Actions runs the backend test suite, frontend lint and production build, and Docker Compose configuration validation on pushes and pull requests.
