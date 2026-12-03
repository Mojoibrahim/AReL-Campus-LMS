import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import learningApi, {
  getAllActivityResponsePages,
  getAllPages,
} from '../../utils/learningApi';

const errorMessage = (error, fallback) => error.response?.data?.message || fallback;

const workspaceTabs = [
  'Overview & Analytics',
  'Roster & Enrollment',
  'Curriculum & Pacing',
  'Assessments & Gradebook',
  'Financials & Transactions',
  'Settings & Audit Log',
];

const attendancePeriods = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'termly', label: 'Termly' },
];

const dateOnly = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function getAttendanceRange(period, date = new Date()) {
  const from = new Date(date);
  from.setHours(0, 0, 0, 0);

  if (period === 'weekly') {
    const daysSinceMonday = (from.getDay() + 6) % 7;
    from.setDate(from.getDate() - daysSinceMonday);
  } else if (period === 'monthly') {
    from.setDate(1);
  } else {
    from.setMonth(Math.floor(from.getMonth() / 4) * 4, 1);
  }

  return { from: dateOnly(from), to: dateOnly(date) };
}

function downloadRoster(classroom, learners) {
  const rows = [
    ['Name', 'Email', 'Cohort', 'Stream', 'Academic year'],
    ...learners.map((learner) => [
      learner.name || '',
      learner.email || '',
      `Cohort ${classroom.grade}`,
      classroom.stream,
      classroom.academicYear,
    ]),
  ];
  const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `cohort-${classroom.grade}-${classroom.stream}-roster.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function SchoolPlacementPanel({ onClassroomCountChange }) {
  const [schools, setSchools] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [users, setUsers] = useState([]);
  const [courses, setCourses] = useState([]);
  const [coursesLoaded, setCoursesLoaded] = useState(false);
  const [academicYear, setAcademicYear] = useState('');
  const [streamDraft, setStreamDraft] = useState('');
  const [selectedGrade, setSelectedGrade] = useState(null);
  const [openStreamGrade, setOpenStreamGrade] = useState(null);
  const [activeTab, setActiveTab] = useState(workspaceTabs[0]);
  const [courseData, setCourseData] = useState([]);
  const [courseDataLoading, setCourseDataLoading] = useState(false);
  const [courseDataError, setCourseDataError] = useState('');
  const [attendancePeriod, setAttendancePeriod] = useState('weekly');
  const [attendanceData, setAttendanceData] = useState([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState('');
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterAtRiskOnly, setRosterAtRiskOnly] = useState(false);
  const [selectedLearnerProfile, setSelectedLearnerProfile] = useState(null);
  const [selectedLearnerIds, setSelectedLearnerIds] = useState([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState('');
  const [selectedClassTeacher, setSelectedClassTeacher] = useState('');
  const [selectedTeachers, setSelectedTeachers] = useState([]);
  const [selectedLearners, setSelectedLearners] = useState([]);
  const [message, setMessage] = useState('');
  const [errorMessageText, setErrorMessageText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const drawerRef = useRef(null);

  const refresh = useCallback(async () => {
    const [schoolResponse, nextClassrooms, userResponse, nextCourses] = await Promise.all([
      learningApi.get('/api/schools/schools'),
      getAllPages('/api/schools/classrooms', 'classrooms'),
      learningApi.get('/api/auth/admin/users'),
      getAllPages('/api/learning/courses/mine', 'courses'),
    ]);
    setSchools(schoolResponse.data.schools || []);
    setClassrooms(nextClassrooms);
    onClassroomCountChange?.(nextClassrooms.length);
    setUsers(userResponse.data || []);
    setCourses(nextCourses);
    setCoursesLoaded(true);
  }, [onClassroomCountChange]);

  useEffect(() => {
    let active = true;
    refresh().catch((error) => {
      console.error('Could not load school placement data.', error);
      if (active) setErrorMessageText(errorMessage(error, 'School placement data could not be loaded.'));
    });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    const classroom = classrooms.find((item) => item.id === selectedClassroomId);
    const teacherIds = classroom?.teacherIds || [];
    setSelectedClassTeacher(teacherIds[0] || '');
    setSelectedTeachers(teacherIds.slice(1));
    setSelectedLearners(classroom?.learnerIds || []);
  }, [classrooms, selectedClassroomId]);

  const school = schools[0] || null;
  const schoolYears = school?.academicYears;
  useEffect(() => {
    if (academicYear || !school) return;
    const defaultYear = schoolYears?.includes(school.activeAcademicYear)
      ? school.activeAcademicYear
      : schoolYears?.[0] || school.activeAcademicYear || '';
    if (defaultYear) {
      setAcademicYear(defaultYear);
    }
  }, [academicYear, school, schoolYears]);

  const createStream = async (event, grade) => {
    event.preventDefault();
    if (!school) return;
    setIsSaving(true);
    setMessage('');
    setErrorMessageText('');
    try {
      const { data } = await learningApi.post(`/api/schools/schools/${encodeURIComponent(school.id)}/classrooms`, {
        academicYear,
        grade,
        stream: streamDraft,
      });
      await refresh();
      setSelectedClassroomId(data.classroom.id);
      setStreamDraft('');
      setOpenStreamGrade(null);
      setMessage(`Stream added to Cohort ${grade}. Assign its teachers and learners below.`);
    } catch (error) {
      console.error('Could not add classroom stream.', error);
      setErrorMessageText(errorMessage(error, 'Stream could not be added.'));
    } finally {
      setIsSaving(false);
    }
  };

  const saveAssignments = async (event) => {
    event.preventDefault();
    if (!selectedClassroomId) return;
    setIsSaving(true);
    setMessage('');
    setErrorMessageText('');
    try {
      await learningApi.put(`/api/schools/classrooms/${encodeURIComponent(selectedClassroomId)}/assignments`, {
        teachers: [...new Set([selectedClassTeacher, ...selectedTeachers].filter(Boolean))],
        learners: selectedLearners,
      });
      await refresh();
      setMessage('Teacher and learner assignments saved.');
    } catch (error) {
      console.error('Could not save class assignments.', error);
      setErrorMessageText(errorMessage(error, 'Class assignments could not be saved.'));
    } finally {
      setIsSaving(false);
    }
  };

  const selectedClassroom = classrooms.find((classroom) => classroom.id === selectedClassroomId);
  const selectedClassroomSchool = schools.find((item) => item.id === selectedClassroom?.schoolId);
  const selectedGradeClassrooms = selectedGrade === null
    ? []
    : classrooms.filter((classroom) => classroom.grade === selectedGrade);
  const teachers = users.filter((user) => user.role === 'instructor');
  const learners = users.filter((user) => user.role === 'student');
  const selectedClassroomLearners = useMemo(
    () => (selectedClassroom?.learnerIds || [])
      .map((learnerId) => learners.find((learner) => learner._id === learnerId))
      .filter(Boolean),
    [learners, selectedClassroom],
  );
  const assignedCourses = useMemo(
    () => selectedClassroom
      ? courses.filter((course) => course.classrooms?.includes(selectedClassroom.id))
      : [],
    [courses, selectedClassroom],
  );
  const courseStudentProgress = useMemo(() => {
    const progressByStudent = new Map();
    courseData.forEach(({ students }) => {
      students.forEach((student) => {
        const values = progressByStudent.get(student.id) || [];
        values.push(student.progress);
        progressByStudent.set(student.id, values);
      });
    });
    return progressByStudent;
  }, [courseData]);
  const attendanceByStudent = useMemo(() => {
    const recordsByStudent = new Map();
    attendanceData.forEach((record) => {
      const records = recordsByStudent.get(record.studentId) || [];
      records.push(record);
      recordsByStudent.set(record.studentId, records);
    });
    recordsByStudent.forEach((records) => records.sort((left, right) => right.date.localeCompare(left.date)));
    return recordsByStudent;
  }, [attendanceData]);
  const rosterRows = useMemo(() => {
    const query = rosterSearch.trim().toLowerCase();
    return selectedClassroomLearners
      .filter((learner) => `${learner.name || ''} ${learner.email || ''}`.toLowerCase().includes(query))
      .map((learner) => {
        const progress = courseStudentProgress.get(learner._id) || [];
        const attendance = attendanceByStudent.get(learner._id) || [];
        const presentCount = attendance.filter((record) => record.status === 'Present').length;
        const absentCount = attendance.filter((record) => record.status === 'Absent').length;
        return {
          ...learner,
          progress: progress.length ? Math.round(progress.reduce((total, value) => total + value, 0) / progress.length) : null,
          attendance,
          presentCount,
          absentCount,
          attendanceRate: attendance.length ? Math.round((presentCount / attendance.length) * 100) : null,
        };
      });
  }, [attendanceByStudent, courseStudentProgress, rosterSearch, selectedClassroomLearners]);
  const gradedRecords = useMemo(() => courseData.flatMap(({ submissions, quizAttempts }) => [
    ...submissions.filter((submission) => Number.isFinite(submission.grade)).map((submission) => ({
      studentId: submission.student?.id,
      score: submission.grade,
    })),
    ...quizAttempts.map((attempt) => ({ studentId: attempt.student?.id, score: attempt.score })),
  ]), [courseData]);
  const averageGrade = gradedRecords.length
    ? Math.round(gradedRecords.reduce((total, record) => total + record.score, 0) / gradedRecords.length)
    : null;
  const atRiskLearners = selectedClassroomLearners.filter((learner) => {
    const learnerScores = gradedRecords.filter((record) => record.studentId === learner._id);
    return learnerScores.length > 0
      && learnerScores.reduce((total, record) => total + record.score, 0) / learnerScores.length < 60;
  });
  const visibleRosterRows = rosterAtRiskOnly
    ? rosterRows.filter((learner) => atRiskLearners.some((atRiskLearner) => atRiskLearner._id === learner._id))
    : rosterRows;
  const attendanceRecords = attendanceData;
  const attendanceRate = attendanceRecords.length
    ? Math.round((attendanceRecords.filter((record) => record.status === 'Present').length / attendanceRecords.length) * 100)
    : null;
  const averageProgressValues = courseData.flatMap(({ students }) => students.map((student) => student.progress));
  const averageProgress = averageProgressValues.length
    ? Math.round(averageProgressValues.reduce((total, value) => total + value, 0) / averageProgressValues.length)
    : null;
  const averageForStudent = (studentId) => {
    const scores = gradedRecords.filter((record) => record.studentId === studentId).map((record) => record.score);
    return scores.length ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length) : null;
  };
  const assignedTeachers = (selectedClassroom?.teacherIds || [])
    .map((teacherId) => teachers.find((teacher) => teacher._id === teacherId))
    .filter(Boolean);
  const sectionActivities = courseData.flatMap((record) => record.activities.map((activity) => ({
    ...activity,
    course: record.course,
    submissions: record.submissions.filter((submission) => submission.activityId === activity.serverId),
    quizAttempts: record.quizAttempts.filter((attempt) => attempt.activityId === activity.serverId),
  })));
  const sectionSubmissionCount = sectionActivities.reduce(
    (total, activity) => total + activity.submissions.length + activity.quizAttempts.length,
    0,
  );
  const ungradedSubmissionCount = sectionActivities.reduce(
    (total, activity) => total + activity.submissions.filter((submission) => submission.status !== 'graded').length,
    0,
  );

  useEffect(() => {
    if (!selectedLearnerProfile) return undefined;
    const previousFocus = document.activeElement;
    drawerRef.current?.querySelector('button')?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelectedLearnerProfile(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [selectedLearnerProfile]);

  useEffect(() => {
    if (!selectedClassroom || !coursesLoaded) {
      setCourseData([]);
      setCourseDataError('');
      setCourseDataLoading(false);
      return undefined;
    }

    if (!assignedCourses.length) {
      setCourseData([]);
      setCourseDataError('');
      setCourseDataLoading(false);
      return undefined;
    }

    let active = true;
    setCourseDataLoading(true);
    setCourseDataError('');

    Promise.all(assignedCourses.map(async (course) => {
      const base = `/api/learning/courses/${encodeURIComponent(course.catalogId)}`;
      const [classlistResponse, activityResponse, responseResponse] = await Promise.all([
        learningApi.get(`${base}/classlist`),
        learningApi.get(`${base}/activities`),
        getAllActivityResponsePages(`${base}/activity-responses`),
      ]);
      const students = (classlistResponse.data.students || [])
        .filter((student) => student.classroomId === selectedClassroom.id);
      const studentIds = new Set(students.map((student) => student.id));
      return {
        course,
        students,
        activities: activityResponse.data.activities || [],
        submissions: (responseResponse.submissions || []).filter((item) => studentIds.has(item.student?.id)),
        quizAttempts: (responseResponse.quizAttempts || []).filter((item) => studentIds.has(item.student?.id)),
      };
    }))
      .then((data) => {
        if (active) setCourseData(data);
      })
      .catch((error) => {
        console.error('Could not load section course data.', error);
        if (active) {
          setCourseDataError(errorMessage(error, 'Course or assessment data could not be loaded.'));
          setCourseData([]);
        }
      })
      .finally(() => {
        if (active) setCourseDataLoading(false);
      });

    return () => { active = false; };
  }, [assignedCourses, coursesLoaded, selectedClassroom]);

  useEffect(() => {
    if (!selectedClassroom || !coursesLoaded || !assignedCourses.length) {
      setAttendanceData([]);
      setAttendanceError('');
      setAttendanceLoading(false);
      return undefined;
    }

    let active = true;
    setAttendanceData([]);
    setAttendanceError('');
    setAttendanceLoading(true);
    const { from, to } = getAttendanceRange(attendancePeriod);
    const rosterIds = new Set(selectedClassroom.learnerIds || []);

    Promise.all(assignedCourses.map(async (course) => {
      const { data } = await learningApi.get(
        `/api/learning/courses/${encodeURIComponent(course.catalogId)}/attendance`,
        { params: { from, to } },
      );
      return (data.records || [])
        .filter((record) => rosterIds.has(record.studentId))
        .map((record) => ({ ...record, courseTitle: course.title }));
    }))
      .then((recordsByCourse) => {
        if (active) setAttendanceData(recordsByCourse.flat());
      })
      .catch((error) => {
        console.error('Could not load roster attendance.', error);
        if (active) setAttendanceError(errorMessage(error, 'Attendance records could not be loaded.'));
      })
      .finally(() => {
        if (active) setAttendanceLoading(false);
      });

    return () => { active = false; };
  }, [assignedCourses, attendancePeriod, coursesLoaded, selectedClassroom]);

  return (
    <section className="school-placement-panel" aria-labelledby="school-placement-heading">
      <div className="panel-heading management-heading">
        <div>
          <h3 id="school-placement-heading">Cohort &amp; stream management</h3>
          <p>Select a cohort to view and manage its streams. {classrooms.length} stream{classrooms.length === 1 ? '' : 's'} available.</p>
        </div>
      </div>
      {errorMessageText && <p className="form-feedback is-error" role="alert">{errorMessageText}</p>}
      {message && <p className="form-feedback" role="status">{message}</p>}
      {selectedGrade === null ? (
        <div className="grade-cards" aria-label="Cohorts">
          {Array.from({ length: 9 }, (_, index) => {
            const grade = index + 1;
            const streamCount = classrooms.filter((classroom) => classroom.grade === grade).length;
            return (
              <button
                className="grade-card grade-navigation-card"
                key={grade}
                type="button"
                aria-labelledby={`grade-heading-${grade}`}
                onClick={() => {
                  setSelectedGrade(grade);
                  setSelectedClassroomId('');
                  setOpenStreamGrade(null);
                }}
              >
                <div className="grade-card-heading">
                  <strong id={`grade-heading-${grade}`}>Cohort {grade}</strong>
                </div>
                <p>{streamCount} stream{streamCount === 1 ? '' : 's'}</p>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grade-management-view">
          <section className="grade-detail" aria-labelledby="selected-grade-heading">
            <div className="grade-detail-heading">
              <button
                className="back-to-grades-button"
                type="button"
                onClick={() => {
                  setSelectedGrade(null);
                  setSelectedClassroomId('');
                  setOpenStreamGrade(null);
                }}
              >
                Back to cohorts
              </button>
              <h4 id="selected-grade-heading">Cohort {selectedGrade}</h4>
              <button
                className="add-stream-button"
                type="button"
                onClick={() => {
                  setOpenStreamGrade((current) => current === selectedGrade ? null : selectedGrade);
                  setStreamDraft('');
                  setMessage('');
                  setErrorMessageText('');
                }}
                disabled={!school || isSaving}
              >
                Add Stream
              </button>
            </div>
            {selectedGradeClassrooms.length ? (
              <ul className="grade-stream-list">
                {selectedGradeClassrooms.map((classroom) => (
                  <li key={classroom.id}>
                    <button
                      className="grade-stream-select"
                      type="button"
                      aria-pressed={selectedClassroomId === classroom.id}
                      onClick={() => {
                        setSelectedClassroomId(classroom.id);
                        setActiveTab(workspaceTabs[0]);
                        setSelectedLearnerIds([]);
                        setSelectedLearnerProfile(null);
                        setRosterAtRiskOnly(false);
                      }}
                    >
                      <strong>{classroom.stream}</strong>
                      <span>{classroom.academicYear}</span>
                      <small>{classroom.learnerCount} learners</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="empty-grade-streams">No streams added yet.</p>}
            {openStreamGrade === selectedGrade && (
              <form className="grade-stream-form" onSubmit={(event) => createStream(event, selectedGrade)}>
                <label>
                  Academic year
                  {schoolYears?.length ? (
                    <select
                      value={academicYear}
                      onChange={(event) => setAcademicYear(event.target.value)}
                      required
                    >
                      <option value="">Select a year</option>
                      {schoolYears.map((year) => <option key={year}>{year}</option>)}
                    </select>
                  ) : (
                    <input
                      value={academicYear}
                      maxLength={30}
                      onChange={(event) => setAcademicYear(event.target.value)}
                      placeholder="e.g. 2026"
                      required
                    />
                  )}
                </label>
                <label>
                  Stream name
                  <input
                    value={streamDraft}
                    maxLength={60}
                    onChange={(event) => setStreamDraft(event.target.value)}
                    placeholder="e.g. Blue"
                    required
                  />
                </label>
                <div className="grade-stream-actions">
                  <button type="submit" disabled={isSaving || !school}>Create stream</button>
                  <button type="button" onClick={() => setOpenStreamGrade(null)} disabled={isSaving}>Cancel</button>
                </div>
              </form>
            )}
          </section>
          {selectedClassroom && (
            <div className="section-workspace">
              <header className="section-executive-header">
                <div className="section-title-block">
                  <span className="section-eyebrow">{selectedClassroom.schoolName} · {selectedClassroom.academicYear}</span>
                  <div className="section-title-line">
                    <h3>Cohort {selectedClassroom.grade} {selectedClassroom.stream}</h3>
                    <span className={`section-status-badge${selectedClassroomSchool?.activeAcademicYear === selectedClassroom.academicYear ? ' is-active' : ''}`}>
                      {selectedClassroomSchool?.activeAcademicYear === selectedClassroom.academicYear ? 'Active year' : 'Configured'}
                    </span>
                  </div>
                  <p>
                    {assignedCourses.length
                      ? assignedCourses.map((course) => course.title).join(' · ')
                      : 'No courses are assigned to this stream yet.'}
                  </p>
                </div>
                <div className="section-quick-actions">
                  <button type="button" onClick={() => setActiveTab('Settings & Audit Log')}>+ Enroll Student</button>
                  <button type="button" onClick={() => downloadRoster(selectedClassroom, selectedClassroomLearners)}>Export Roster (CSV)</button>
                  <button type="button" onClick={() => setActiveTab('Settings & Audit Log')}>Edit Section Settings</button>
                  {assignedTeachers.length > 0 && (
                    <a href={`mailto:${assignedTeachers.map((teacher) => teacher.email).filter(Boolean).join(',')}`}>
                      Message Instructor
                    </a>
                  )}
                </div>
                <div className="section-instructors">
                  <strong>Assigned instructors</strong>
                  {assignedTeachers.length ? assignedTeachers.map((teacher) => (
                    <a key={teacher._id} href={`mailto:${teacher.email}`}>{teacher.name} · {teacher.email}</a>
                  )) : <span>No instructors assigned</span>}
                </div>
              </header>

              <section className="section-kpi-strip" aria-label="Section health summary">
                <article className="section-kpi-card">
                  <span>Enrollment</span>
                  <strong>{selectedClassroomLearners.length} students</strong>
                  <small>Capacity and waitlist are not configured</small>
                </article>
                <article className="section-kpi-card">
                  <span>Payment clearance</span>
                  <strong>Not linked</strong>
                  <small>Payments are not associated with classroom rosters</small>
                </article>
                <article className="section-kpi-card">
                  <span>Average completion</span>
                  <strong>{courseDataLoading ? 'Loading…' : averageProgress === null ? '—' : `${averageProgress}%`}</strong>
                  <small>Across assigned course enrollments</small>
                </article>
                <article className="section-kpi-card">
                  <span>Average score</span>
                  <strong>{courseDataLoading ? 'Loading…' : averageGrade === null ? '—' : `${averageGrade}%`}</strong>
                  <button
                    className="section-kpi-link"
                    type="button"
                    onClick={() => {
                      setRosterAtRiskOnly(true);
                      setActiveTab('Roster & Enrollment');
                    }}
                    disabled={!gradedRecords.length || !atRiskLearners.length}
                  >
                    {atRiskLearners.length} student{atRiskLearners.length === 1 ? '' : 's'} below 60%
                  </button>
                </article>
                <article className="section-kpi-card">
                  <span>Attendance · {attendancePeriods.find((period) => period.value === attendancePeriod)?.label.toLowerCase()} to date</span>
                  <strong>{attendanceLoading ? 'Loading…' : attendanceRate === null ? '—' : `${attendanceRate}%`}</strong>
                  <small>{attendanceRecords.length ? `${attendanceRecords.length} recorded attendance entries` : 'No attendance records in this period'}</small>
                </article>
              </section>

              <nav className="section-tab-list" role="tablist" aria-label="Stream management">
                {workspaceTabs.map((tab, index) => (
                  <button
                    id={`section-tab-${index}`}
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab}
                    aria-controls="section-tab-panel"
                    tabIndex={activeTab === tab ? 0 : -1}
                    onClick={() => setActiveTab(tab)}
                    onKeyDown={(event) => {
                      const nextIndex = event.key === 'ArrowRight'
                        ? (index + 1) % workspaceTabs.length
                        : event.key === 'ArrowLeft'
                          ? (index + workspaceTabs.length - 1) % workspaceTabs.length
                          : event.key === 'Home'
                            ? 0
                            : event.key === 'End' ? workspaceTabs.length - 1 : -1;
                      if (nextIndex < 0) return;
                      event.preventDefault();
                      event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[nextIndex]?.focus();
                      setActiveTab(workspaceTabs[nextIndex]);
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </nav>

              <div
                id="section-tab-panel"
                className="section-tab-panel"
                role="tabpanel"
                tabIndex={0}
                aria-labelledby={`section-tab-${workspaceTabs.indexOf(activeTab)}`}
              >
                {courseDataError && <p className="form-feedback is-error" role="alert">{courseDataError}</p>}
                {activeTab === 'Overview & Analytics' && (
                  <div className="section-overview-grid">
                    <article className="section-content-card">
                      <div className="section-content-heading"><h4>Course completion</h4><span>By assigned course</span></div>
                      {courseDataLoading ? <p>Loading course progress…</p> : courseData.length ? (
                        <ul className="course-progress-list">
                          {courseData.map(({ course, students }) => {
                            const courseProgress = students.length
                              ? Math.round(students.reduce((total, student) => total + student.progress, 0) / students.length)
                              : null;
                            return (
                              <li key={course.catalogId}>
                                <span><strong>{course.title}</strong><small>{students.length} enrolled in this stream</small></span>
                                <div className="progress-track"><i style={{ width: `${courseProgress ?? 0}%` }} /></div>
                                <b>{courseProgress === null ? '—' : `${courseProgress}%`}</b>
                              </li>
                            );
                          })}
                        </ul>
                      ) : <p>No course progress is available for this stream.</p>}
                      <p className="section-data-note">Weekly login trends are unavailable because login activity is not recorded.</p>
                    </article>
                    <article className="section-content-card">
                      <div className="section-content-heading"><h4>At-risk alerts</h4><span>{atRiskLearners.length} flagged</span></div>
                      {atRiskLearners.length ? (
                        <ul className="alert-list">
                          {atRiskLearners.map((learner) => (
                            <li key={learner._id}><strong>{learner.name}</strong><span>Average recorded score: {averageForStudent(learner._id)}%</span></li>
                          ))}
                        </ul>
                      ) : <p>{gradedRecords.length ? 'No learners currently fall below the 60% score threshold.' : 'At-risk score alerts will appear after score data is available.'}</p>}
                      <p className="section-data-note">Instructor announcements are not available in the current data model.</p>
                    </article>
                  </div>
                )}
                {activeTab === 'Roster & Enrollment' && (
                  <article className="section-content-card">
                    <div className="section-content-heading roster-heading">
                      <div><h4>Roster &amp; enrollment</h4><span>{selectedClassroomLearners.length} assigned learners</span></div>
                      <label className="roster-search-label">
                        Search roster
                        <input value={rosterSearch} onChange={(event) => setRosterSearch(event.target.value)} placeholder="Name or email" />
                      </label>
                      <label className="attendance-period-control">
                        Attendance period
                        <select value={attendancePeriod} onChange={(event) => setAttendancePeriod(event.target.value)}>
                          {attendancePeriods.map((period) => <option key={period.value} value={period.value}>{period.label}</option>)}
                        </select>
                      </label>
                    </div>
                    <p className="section-data-note attendance-period-note">
                      Weekly and monthly show period-to-date. Termly follows the selected calendar term: Jan–Apr, May–Aug, or Sep–Dec.
                    </p>
                    {attendanceError && <p className="form-feedback is-error" role="alert">{attendanceError}</p>}
                    <div className="roster-bulk-actions">
                      <label><input
                        type="checkbox"
                        checked={visibleRosterRows.length > 0 && visibleRosterRows.every((learner) => selectedLearnerIds.includes(learner._id))}
                        onChange={(event) => setSelectedLearnerIds((current) => event.target.checked
                          ? [...new Set([...current, ...visibleRosterRows.map((learner) => learner._id)])]
                          : current.filter((id) => !visibleRosterRows.some((learner) => learner._id === id)))}
                      /> Select visible learners</label>
                      {rosterAtRiskOnly && <button type="button" onClick={() => setRosterAtRiskOnly(false)}>Clear at-risk filter</button>}
                      <a
                        className={`section-action-link${selectedLearnerIds.length ? '' : ' is-disabled'}`}
                        href={selectedLearnerIds.length
                          ? `mailto:${selectedClassroomLearners.filter((learner) => selectedLearnerIds.includes(learner._id)).map((learner) => learner.email).filter(Boolean).join(',')}`
                          : undefined}
                        aria-disabled={!selectedLearnerIds.length}
                      >
                        Email selected ({selectedLearnerIds.length})
                      </a>
                      <button type="button" onClick={() => setActiveTab('Settings & Audit Log')}>Manage enrollment</button>
                    </div>
                    <div className="section-table-wrap">
                      <table className="section-roster-table">
                        <thead><tr><th>STUDENT</th><th>ENROLLED</th><th>ATTENDANCE</th><th>PAYMENT</th><th>PROGRESS</th><th>COHORT</th><th>LAST ACTIVE</th></tr></thead>
                        <tbody>
                          {visibleRosterRows.map((learner) => {
                            const courseDates = courseData.flatMap(({ students }) => students
                              .filter((student) => student.id === learner._id && student.enrolledAt)
                              .map((student) => new Date(student.enrolledAt)));
                            const enrollmentDate = courseDates.length
                              ? new Date(Math.min(...courseDates.map((date) => date.getTime()))).toLocaleDateString()
                              : learner.enrollmentDate ? new Date(learner.enrollmentDate).toLocaleDateString() : 'Not recorded';
                            return (
                              <tr key={learner._id}>
                                <td>
                                  <label className="roster-student-cell">
                                    <input
                                      type="checkbox"
                                      checked={selectedLearnerIds.includes(learner._id)}
                                      onChange={(event) => setSelectedLearnerIds((current) => event.target.checked
                                        ? [...new Set([...current, learner._id])]
                                        : current.filter((id) => id !== learner._id))}
                                      aria-label={`Select ${learner.name} for email`}
                                    />
                                    <button type="button" onClick={() => setSelectedLearnerProfile(learner)}>
                                      <strong>{learner.name || 'Name not provided'}</strong>
                                      <small>{[learner.email, learner.phoneNumber].filter(Boolean).join(' · ')}</small>
                                    </button>
                                  </label>
                                </td>
                                <td>{enrollmentDate}</td>
                                <td>
                                  {attendanceLoading ? <span>Loading…</span> : learner.attendance.length ? (
                                    <details className="student-attendance-details">
                                      <summary>
                                        {learner.presentCount} present · {learner.absentCount} absent
                                        {learner.attendanceRate !== null && <small>{learner.attendanceRate}%</small>}
                                      </summary>
                                      <ul>
                                        {learner.attendance.map((record) => (
                                          <li key={`${record.courseTitle}-${record.date}-${record.status}`}>
                                            <time dateTime={record.date}>{new Date(`${record.date}T00:00:00`).toLocaleDateString()}</time>
                                            <small>{record.courseTitle}</small>
                                            <span className={`attendance-status attendance-${record.status.toLowerCase()}`}>{record.status}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </details>
                                  ) : 'No records'}
                                </td>
                                <td><span className="data-unavailable-badge">Not linked</span></td>
                                <td>{learner.progress === null ? '—' : `${learner.progress}%`}</td>
                                <td>Cohort {selectedClassroom.grade}</td>
                                <td>Not tracked</td>
                              </tr>
                            );
                          })}
                          {!visibleRosterRows.length && <tr><td colSpan="7" className="section-empty-cell">No learners match this roster filter.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                    <p className="section-data-note">Suspension and certificate actions are not enabled for this roster. Payment and last-active data are not currently linked to student records.</p>
                  </article>
                )}
                {activeTab === 'Curriculum & Pacing' && (
                  <article className="section-content-card">
                    <div className="section-content-heading"><h4>Curriculum &amp; pacing</h4><span>Read-only course structure</span></div>
                    {assignedCourses.length ? assignedCourses.map((course) => (
                      <section className="curriculum-course" key={course.catalogId}>
                        <h5>{course.title}</h5>
                        {(course.units || []).length ? course.units.map((unit, unitIndex) => (
                          <details key={`${course.catalogId}-${unit.title}-${unitIndex}`}>
                            <summary>{unit.title} · {unit.modules?.length || 0} modules</summary>
                            <ul>
                              {(unit.modules || []).map((module, moduleIndex) => (
                                <li key={`${module.title}-${moduleIndex}`}>
                                  <strong>{module.title}</strong>
                                  {module.topics?.length > 0 && <span>{module.topics.map((topic) => typeof topic === 'string' ? topic : topic.title).join(' · ')}</span>}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )) : <p>No modules have been configured for this course.</p>}
                      </section>
                    )) : <p>No courses are assigned to this stream.</p>}
                    <p className="section-data-note">Scheduled release dates and administrator lock/unlock overrides are not configured.</p>
                  </article>
                )}
                {activeTab === 'Assessments & Gradebook' && (
                  <div className="section-overview-grid">
                    <article className="section-content-card">
                      <div className="section-content-heading"><h4>Assessment backlog</h4><span>{ungradedSubmissionCount} ungraded · {sectionSubmissionCount} total submissions</span></div>
                      {sectionActivities.length ? (
                        <div className="section-table-wrap">
                          <table className="section-roster-table">
                            <thead><tr><th>ASSESSMENT</th><th>COURSE</th><th>TYPE</th><th>STATUS</th><th>SUBMISSIONS</th><th>UNGRADED</th></tr></thead>
                            <tbody>
                              {sectionActivities.map((activity) => (
                                <tr key={`${activity.course.catalogId}-${activity.serverId}`}>
                                  <td>{activity.title}</td>
                                  <td>{activity.course.title}</td>
                                  <td>{activity.type}</td>
                                  <td>{activity.status}</td>
                                  <td>{activity.submissions.length + activity.quizAttempts.length}</td>
                                  <td>{activity.submissions.filter((submission) => submission.status !== 'graded').length}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : <p>No assessment activity is available for the assigned courses.</p>}
                    </article>
                    <article className="section-content-card">
                      <div className="section-content-heading"><h4>Gradebook snapshot</h4><span>Scored submissions and quiz attempts</span></div>
                      <ul className="gradebook-summary-list">
                        {selectedClassroomLearners.map((learner) => (
                          <li key={learner._id}><span>{learner.name}</span><strong>{averageForStudent(learner._id) === null ? 'Not graded' : `${averageForStudent(learner._id)}%`}</strong></li>
                        ))}
                        {!selectedClassroomLearners.length && <li>No learners assigned.</li>}
                      </ul>
                      <p className="section-data-note">Grade overrides and deadline extensions are not available in current admin controls.</p>
                    </article>
                  </div>
                )}
                {activeTab === 'Financials & Transactions' && (
                  <article className="section-content-card">
                    <div className="section-content-heading"><h4>Financials &amp; transactions</h4><span>Not yet associated with this stream</span></div>
                    <p>Transaction records currently do not reference a student or classroom. No section revenue or clearance totals are shown until payments can be safely matched to roster records.</p>
                  </article>
                )}
                {activeTab === 'Settings & Audit Log' && (
                  <div className="section-overview-grid">
                    <article className="section-content-card">
                      <div className="section-content-heading"><h4>Section settings</h4><span>Current placement details</span></div>
                      <dl className="section-settings-list">
                        <div><dt>School</dt><dd>{selectedClassroom.schoolName || 'Not recorded'}</dd></div>
                        <div><dt>Cohort and stream</dt><dd>Cohort {selectedClassroom.grade} {selectedClassroom.stream}</dd></div>
                        <div><dt>Academic year</dt><dd>{selectedClassroom.academicYear}</dd></div>
                        <div><dt>Learning areas</dt><dd>{selectedClassroom.learningAreas?.join(', ') || 'Not configured'}</dd></div>
                        <div><dt>Capacity / enrollment rules</dt><dd>Not configured</dd></div>
                      </dl>
                      <p className="section-data-note">Date range, enrollment policy, and impersonation controls are not supported by the current section settings.</p>
                    </article>
                    <article className="section-content-card">
                      <div className="section-content-heading"><h4>Instructor &amp; roster assignments</h4><span>Update saved placements</span></div>
                      <form className="school-placement-form school-assignment-form" onSubmit={saveAssignments}>
                        <label>Class teacher
                          <select value={selectedClassTeacher} onChange={(event) => {
                            const nextClassTeacher = event.target.value;
                            setSelectedTeachers((current) => [...new Set([...current, selectedClassTeacher].filter((id) => id && id !== nextClassTeacher))]);
                            setSelectedClassTeacher(nextClassTeacher);
                          }} required>
                            <option value="">Select a class teacher</option>
                            {teachers.map((teacher) => <option key={teacher._id} value={teacher._id}>{teacher.name} · {teacher.email}</option>)}
                          </select>
                        </label>
                        <label>Teaching assistants / other instructors
                          <select multiple value={selectedTeachers} onChange={(event) => setSelectedTeachers([...event.target.selectedOptions].map((option) => option.value))}>
                            {teachers.filter((teacher) => teacher._id !== selectedClassTeacher).map((teacher) => <option key={teacher._id} value={teacher._id}>{teacher.name} · {teacher.email}</option>)}
                          </select>
                        </label>
                        <label>Students in Cohort {selectedClassroom.grade}
                          <select multiple value={selectedLearners} onChange={(event) => setSelectedLearners([...event.target.selectedOptions].map((option) => option.value))}>
                            {learners.filter((learner) => learner.grade == null || learner.grade === selectedClassroom.grade || selectedLearners.includes(learner._id))
                              .map((learner) => <option key={learner._id} value={learner._id}>{learner.name} · {learner.email}</option>)}
                          </select>
                        </label>
                        <button type="submit" disabled={isSaving || !selectedClassroom}>Save assignments</button>
                        <p className="policy-note">A learner can only be assigned to one current class. Assignment changes update their school, cohort, and academic year.</p>
                      </form>
                    </article>
                    <article className="section-content-card">
                      <div className="section-content-heading"><h4>Audit log</h4><span>Not available</span></div>
                      <p>Classroom assignment changes are not currently recorded in a chronological audit log.</p>
                    </article>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedLearnerProfile && (
        <div className="student-drawer-backdrop" onClick={() => setSelectedLearnerProfile(null)}>
          <aside
            className="student-profile-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-drawer-heading"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="drawer-close-button" type="button" onClick={() => setSelectedLearnerProfile(null)} aria-label="Close student profile">×</button>
            <span className="section-eyebrow">Student profile · Cohort {selectedClassroom?.grade} {selectedClassroom?.stream}</span>
            <h3 id="student-drawer-heading">{selectedLearnerProfile.name || 'Name not provided'}</h3>
            <a href={`mailto:${selectedLearnerProfile.email}`}>{selectedLearnerProfile.email}</a>
            <dl className="section-settings-list">
              <div><dt>Phone</dt><dd>{selectedLearnerProfile.phoneNumber || 'Not recorded'}</dd></div>
              <div><dt>Academic year</dt><dd>{selectedClassroom?.academicYear || 'Not recorded'}</dd></div>
              <div><dt>Payment history</dt><dd>Not linked to this student</dd></div>
              <div><dt>Last active</dt><dd>Not tracked</dd></div>
            </dl>
            <h4>Attendance · {attendancePeriods.find((period) => period.value === attendancePeriod)?.label.toLowerCase()}</h4>
            {attendanceLoading ? <p>Loading attendance records…</p> : (attendanceByStudent.get(selectedLearnerProfile._id) || []).length ? (
              <ul className="drawer-attendance-list">
                {(attendanceByStudent.get(selectedLearnerProfile._id) || []).map((record) => (
                  <li key={`${record.courseTitle}-${record.date}-${record.status}`}>
                    <time dateTime={record.date}>{new Date(`${record.date}T00:00:00`).toLocaleDateString()}</time>
                    <small>{record.courseTitle}</small>
                    <span className={`attendance-status attendance-${record.status.toLowerCase()}`}>{record.status}</span>
                  </li>
                ))}
              </ul>
            ) : <p>{attendanceError || 'No attendance records for this period.'}</p>}
            <h4>Course progress</h4>
            {assignedCourses.length ? assignedCourses.map((course) => {
              const courseRecord = courseData.find((record) => record.course.catalogId === course.catalogId);
              const studentProgress = courseRecord?.students.find((student) => student.id === selectedLearnerProfile._id)?.progress;
              return <p key={course.catalogId}>{course.title}: {studentProgress == null ? 'Not enrolled' : `${studentProgress}% complete`}</p>;
            }) : <p>No courses are assigned to this stream.</p>}
            <h4>Recorded average score</h4>
            <p>{averageForStudent(selectedLearnerProfile._id) === null ? 'No graded work' : `${averageForStudent(selectedLearnerProfile._id)}%`}</p>
          </aside>
        </div>
      )}
    </section>
  );
}
