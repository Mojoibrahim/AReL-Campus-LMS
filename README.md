# LMS
LMS

## CBC course metadata

Instructor courses can optionally be tagged with a Kenyan CBC grade (1-9) and learning area. Grades 1-3 are grouped as Lower Primary, Grades 4-6 as Upper Primary, and Grades 7-9 as Junior School in the instructor course settings. Units can record term, strand, sub-strand, specific learning outcomes, suggested learning experiences, and key inquiry questions. Quizzes, assignments, practical tasks, and discussions can link to those outcomes. Teachers can define rubric criteria for assignments and practical tasks; learners can submit a written reflection or supported file evidence and see saved scores and feedback. The student learning portfolio brings persisted assignment/practical submissions, quiz results, linked outcomes, rubric results, and teacher feedback together by course. These tags and mappings are optional so existing courses remain compatible. Curriculum wording is teacher-entered; the app does not yet include an authoritative KICD curriculum catalog.

## Backend authentication configuration

Set a dedicated, high-entropy `JWT_SECRET` of at least 32 bytes in `backend/.env` before starting the backend. The server refuses to start without it and does not use a built-in fallback. Use the same value across backend instances; changing it invalidates existing JWTs. You may generate a value with:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
