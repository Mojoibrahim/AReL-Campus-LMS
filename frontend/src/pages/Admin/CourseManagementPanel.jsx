import { useEffect, useMemo, useState } from 'react';
import learningApi, { getAllPages, getLearningApiError } from '../../utils/learningApi';

const today = () => new Date().toISOString().slice(0, 10);

function CourseManagementPanel() {
  const [courses, setCourses] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [schools, setSchools] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedClassroomId, setSelectedClassroomId] = useState('');
  const [instructorDraft, setInstructorDraft] = useState([]);
  const [courseDraft, setCourseDraft] = useState({ title: '', category: '', description: '' });
  const [cohortDraft, setCohortDraft] = useState({
    academicYear: '',
    grade: '',
    startDate: '',
    endDate: '',
    instructorId: '',
  });
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [showCohortForm, setShowCohortForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = async () => {
    const [nextCourses, classroomList, schoolResponse, userResponse] = await Promise.all([
      getAllPages('/api/learning/courses/mine', 'courses'),
      getAllPages('/api/schools/classrooms', 'classrooms'),
      learningApi.get('/api/schools/schools'),
      learningApi.get('/api/auth/admin/users'),
    ]);
    setCourses(nextCourses);
    setClassrooms(classroomList);
    setSchools(schoolResponse.data.schools || []);
    setUsers(userResponse.data || []);
  };

  useEffect(() => {
    let active = true;
    loadData()
      .catch((loadError) => {
        console.error('Could not load course management data.', loadError);
        if (active) setError(getLearningApiError(loadError, 'Course management data could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const selectedCourse = courses.find((course) => course.catalogId === selectedCourseId);
  const selectedClassroom = classrooms.find((classroom) => classroom.id === selectedClassroomId);
  useEffect(() => {
    setInstructorDraft(selectedClassroom?.teacherIds || []);
  }, [selectedClassroom]);
  const instructors = useMemo(
    () => users.filter((user) => user.role === 'instructor').sort((left, right) => (
      (left.name || '').localeCompare(right.name || '')
    )),
    [users],
  );
  const courseCohorts = useMemo(() => {
    if (!selectedCourse) return [];
    const cohortIds = new Set(selectedCourse.classrooms || []);
    return classrooms.filter((classroom) => cohortIds.has(classroom.id));
  }, [classrooms, selectedCourse]);
  const courseBasePath = selectedCourse
    ? `/api/learning/courses/${encodeURIComponent(selectedCourse.catalogId)}`
    : '';
  const [cohortData, setCohortData] = useState({ students: [], attendance: [] });
  const [cohortLoading, setCohortLoading] = useState(false);

  useEffect(() => {
    if (!selectedCourse || !selectedClassroom) {
      setCohortData({ students: [], attendance: [] });
      return undefined;
    }

    let active = true;
    setCohortLoading(true);
    setError('');
    const dateTo = selectedClassroom.endDate && selectedClassroom.endDate < today()
      ? selectedClassroom.endDate
      : today();
    const dateFrom = selectedClassroom.startDate && selectedClassroom.startDate <= dateTo
      ? selectedClassroom.startDate
      : '2000-01-01';
    Promise.all([
      learningApi.get(`${courseBasePath}/classlist`),
      learningApi.get(`${courseBasePath}/attendance`, {
        params: { from: dateFrom, to: dateTo },
      }),
    ])
      .then(([classlistResponse, attendanceResponse]) => {
        if (!active) return;
        const classroomLearnerIds = new Set(selectedClassroom.learnerIds || []);
        setCohortData({
          students: (classlistResponse.data.students || [])
            .filter((student) => classroomLearnerIds.has(student.id)),
          attendance: (attendanceResponse.data.records || [])
            .filter((record) => classroomLearnerIds.has(record.studentId)),
        });
      })
      .catch((loadError) => {
        console.error('Could not load cohort progression and attendance.', loadError);
        if (active) setError(getLearningApiError(loadError, 'Cohort progression or attendance could not be loaded.'));
      })
      .finally(() => {
        if (active) setCohortLoading(false);
      });

    return () => { active = false; };
  }, [courseBasePath, selectedClassroom, selectedCourse]);

  const selectedLearners = useMemo(() => {
    if (!selectedClassroom) return [];
    const enrollmentById = new Map(cohortData.students.map((student) => [student.id, student]));
    return (selectedClassroom.learnerIds || [])
      .map((id) => {
        const learner = users.find((user) => user._id === id);
        const enrollment = enrollmentById.get(id);
        const records = cohortData.attendance
          .filter((record) => record.studentId === id)
          .sort((left, right) => right.date.localeCompare(left.date));
        const present = records.filter((record) => record.status === 'Present').length;
        return {
          id,
          name: learner?.name || enrollment?.name || 'Student',
          email: learner?.email || enrollment?.email || '',
          progress: enrollment?.progress ?? null,
          attendanceRate: records.length ? Math.round((present / records.length) * 100) : null,
          attendance: records,
        };
      });
  }, [cohortData, selectedClassroom, users]);

  const courseProgress = cohortData.students.length
    ? Math.round(cohortData.students.reduce((total, student) => total + student.progress, 0) / cohortData.students.length)
    : null;
  const createCourse = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { data } = await learningApi.put('/api/learning/courses/catalog', {
        courses: [{
          id: `admin-course-${Date.now()}`,
          title: courseDraft.title.trim(),
          description: courseDraft.description.trim(),
          category: courseDraft.category.trim(),
          status: 'draft',
          visibility: 'Private',
          classrooms: [],
        }],
      });
      await loadData();
      const created = data.courses?.[0];
      if (created) setSelectedCourseId(created.catalogId);
      setCourseDraft({ title: '', category: '', description: '' });
      setShowCourseForm(false);
      setNotice('Course added.');
    } catch (saveError) {
      console.error('Could not add course.', saveError);
      setError(getLearningApiError(saveError, 'Course could not be added.'));
    } finally {
      setSaving(false);
    }
  };

  const createCohort = async (event) => {
    event.preventDefault();
    if (!selectedCourse) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const school = schools.find((item) => item.name === 'AReL Campus') || schools[0];
      if (!school) throw new Error('AReL Campus is not configured.');
      const { data } = await learningApi.post(
        `/api/schools/schools/${encodeURIComponent(school.id)}/classrooms`,
        {
          academicYear: cohortDraft.academicYear,
          grade: Number(cohortDraft.grade),
          learningAreas: selectedCourse.learningArea ? [selectedCourse.learningArea] : [],
          teachers: cohortDraft.instructorId ? [cohortDraft.instructorId] : [],
          learners: [],
          startDate: cohortDraft.startDate || null,
          endDate: cohortDraft.endDate || null,
        },
      );
      if (data.reused && cohortDraft.instructorId) {
        await learningApi.put(
          `/api/schools/classrooms/${encodeURIComponent(data.classroom.id)}/assignments`,
          {
            teachers: [...new Set([...(data.classroom.teacherIds || []), cohortDraft.instructorId])],
            learners: data.classroom.learnerIds || [],
          },
        );
      }
      await learningApi.put(`${courseBasePath}/classrooms`, {
        classrooms: [...new Set([...(selectedCourse.classrooms || []), data.classroom.id])],
      });
      await loadData();
      setSelectedClassroomId(data.classroom.id);
      setShowCohortForm(false);
      setCohortDraft((current) => ({ ...current, startDate: '', endDate: '' }));
      setNotice('Cohort added to this course.');
    } catch (saveError) {
      console.error('Could not add cohort.', saveError);
      setError(getLearningApiError(saveError, 'Cohort could not be added.'));
    } finally {
      setSaving(false);
    }
  };

  const saveInstructors = async () => {
    if (!selectedClassroom) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await learningApi.put(
        `/api/schools/classrooms/${encodeURIComponent(selectedClassroom.id)}/assignments`,
        {
          teachers: instructorDraft,
          learners: selectedClassroom.learnerIds || [],
        },
      );
      await loadData();
      setNotice('Cohort instructors updated.');
    } catch (saveError) {
      console.error('Could not update cohort instructor.', saveError);
      setError(getLearningApiError(saveError, 'Cohort instructor could not be updated.'));
    } finally {
      setSaving(false);
    }
  };

  const deleteCohort = async () => {
    if (!selectedClassroom) return;
    if (!window.confirm(`Delete Cohort ${selectedClassroom.grade}? This also removes its course and student placements.`)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await learningApi.delete(`/api/schools/classrooms/${encodeURIComponent(selectedClassroom.id)}`);
      await loadData();
      setSelectedClassroomId('');
      setNotice(`Cohort ${selectedClassroom.grade} deleted.`);
    } catch (deleteError) {
      console.error('Could not delete cohort.', deleteError);
      setError(getLearningApiError(deleteError, 'Cohort could not be deleted.'));
    } finally {
      setSaving(false);
    }
  };

  const selectCourse = (course) => {
    setSelectedCourseId(course.catalogId);
    setSelectedClassroomId('');
    setShowCohortForm(false);
    setError('');
    setNotice('');
  };

  if (loading) return <p className="course-management-message">Loading courses…</p>;

  return (
    <section className="course-management" aria-label="Course and cohort management">
      {error && <p className="course-management-feedback is-error" role="alert">{error}</p>}
      {notice && <p className="course-management-feedback" role="status">{notice}</p>}
      {!selectedCourse ? (
        <>
          <div className="course-management-heading">
            <div>
              <h2>Courses</h2>
              <p>Choose a course to manage its cohorts and learners.</p>
            </div>
            <button type="button" className="course-management-primary" onClick={() => setShowCourseForm((visible) => !visible)}>
              + Add course
            </button>
          </div>
          {showCourseForm && (
            <form className="course-management-form course-create-form" onSubmit={createCourse}>
              <label>Course name<input maxLength={100} required value={courseDraft.title} onChange={(event) => setCourseDraft({ ...courseDraft, title: event.target.value })} /></label>
              <label>Category<input maxLength={100} required value={courseDraft.category} onChange={(event) => setCourseDraft({ ...courseDraft, category: event.target.value })} /></label>
              <label className="course-form-wide">Description<textarea maxLength={2000} rows="2" value={courseDraft.description} onChange={(event) => setCourseDraft({ ...courseDraft, description: event.target.value })} /></label>
              <div className="course-form-actions"><button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save course'}</button><button type="button" onClick={() => setShowCourseForm(false)}>Cancel</button></div>
            </form>
          )}
          {courses.length ? (
            <div className="course-management-grid">
              {courses.map((course) => (
                <button className="course-management-card" type="button" key={course.catalogId} onClick={() => selectCourse(course)}>
                  <span className={`academy-course-mark mark-${course.color || 'blue'}`}>{course.initials || course.title.slice(0, 2).toUpperCase()}</span>
                  <strong>{course.title}</strong>
                  <span>{courseCohortCount(course, classrooms)} cohort{courseCohortCount(course, classrooms) === 1 ? '' : 's'} · {course.learners || 0} learners</span>
                  <small>{course.status || 'draft'}</small>
                </button>
              ))}
            </div>
          ) : <p className="course-management-message">No courses are available yet. Add a course to get started.</p>}
        </>
      ) : (
        <>
          <div className="course-management-heading">
            <div>
              <button type="button" className="course-management-back" onClick={() => { setSelectedCourseId(''); setSelectedClassroomId(''); }}>
                ‹ All courses
              </button>
              <h2>{selectedCourse.title}</h2>
              <p>{selectedCourse.description || selectedCourse.category}</p>
            </div>
            {!selectedClassroom && (
              <button
                type="button"
                className="course-management-primary"
                onClick={() => {
                  if (!showCohortForm) {
                    setCohortDraft({
                      academicYear: selectedCourse.academicYear || '',
                      grade: selectedCourse.grade ?? '',
                      startDate: '',
                      endDate: '',
                      instructorId: '',
                    });
                  }
                  setShowCohortForm((visible) => !visible);
                }}
                disabled={!schools.length}
              >
                + Add cohort
              </button>
            )}
          </div>
          {!selectedClassroom && (
            <>
              {showCohortForm && (
                <form className="course-management-form course-cohort-form" onSubmit={createCohort}>
                  <label>Academic year
                    {(schools.find((school) => school.name === 'AReL Campus')?.academicYears || schools[0]?.academicYears || []).length ? (
                      <select required value={cohortDraft.academicYear} onChange={(event) => setCohortDraft({ ...cohortDraft, academicYear: event.target.value })}>
                        <option value="">Select a year</option>
                        {(schools.find((school) => school.name === 'AReL Campus')?.academicYears || schools[0]?.academicYears || []).map((year) => <option key={year}>{year}</option>)}
                      </select>
                    ) : (
                      <input maxLength={30} required placeholder="e.g. 2026" value={cohortDraft.academicYear} onChange={(event) => setCohortDraft({ ...cohortDraft, academicYear: event.target.value })} />
                    )}
                  </label>
                  <label>Cohort<input type="number" min={1} max={9} required value={cohortDraft.grade} onChange={(event) => setCohortDraft({ ...cohortDraft, grade: event.target.value })} /></label>
                  <label>Start date<input type="date" value={cohortDraft.startDate} onChange={(event) => setCohortDraft({ ...cohortDraft, startDate: event.target.value })} /></label>
                  <label>End date<input type="date" min={cohortDraft.startDate || undefined} value={cohortDraft.endDate} onChange={(event) => setCohortDraft({ ...cohortDraft, endDate: event.target.value })} /></label>
                  <label className="course-form-wide">Assigned instructor
                    <select value={cohortDraft.instructorId} onChange={(event) => setCohortDraft({ ...cohortDraft, instructorId: event.target.value })}>
                      <option value="">Assign later</option>
                      {instructors.map((instructor) => <option key={instructor._id} value={instructor._id}>{instructor.name} · {instructor.email}</option>)}
                    </select>
                  </label>
                  <div className="course-form-actions"><button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create cohort'}</button><button type="button" onClick={() => setShowCohortForm(false)}>Cancel</button></div>
                </form>
              )}
              {courseCohorts.length ? (
                <div className="course-cohort-list">
                  {courseCohorts.map((classroom) => (
                    <button className="course-cohort-card" type="button" key={classroom.id} onClick={() => setSelectedClassroomId(classroom.id)}>
                      <strong>Cohort {classroom.grade}</strong>
                      <span>{classroom.schoolName} · {classroom.academicYear}</span>
                      <small>{classroom.learnerCount} students</small>
                    </button>
                  ))}
                </div>
              ) : <p className="course-management-message">No cohorts are linked to this course yet.</p>}
            </>
          )}
          {selectedClassroom && (
            <div className="course-cohort-detail">
              <div className="course-cohort-detail-heading">
                <div>
                  <button type="button" className="course-management-back" onClick={() => { setSelectedClassroomId(''); setError(''); }}>
                    ‹ Back to cohorts
                  </button>
                  <h3>Cohort {selectedClassroom.grade}</h3>
                  <p>{selectedClassroom.schoolName} · {selectedClassroom.academicYear}</p>
                </div>
                <div className="course-instructor-control">
                  <fieldset className="course-instructor-options" disabled={saving}>
                    <legend>Assigned instructors</legend>
                    {instructors.map((instructor) => (
                      <label key={instructor._id}>
                        <input
                          type="checkbox"
                          checked={instructorDraft.includes(instructor._id)}
                          onChange={(event) => setInstructorDraft((current) => (
                            event.target.checked
                              ? [...new Set([...current, instructor._id])]
                              : current.filter((id) => id !== instructor._id)
                          ))}
                        />
                        {instructor.name}
                      </label>
                    ))}
                  </fieldset>
                  <button type="button" onClick={saveInstructors} disabled={saving}>
                    Save instructors
                  </button>
                </div>
                <button type="button" className="course-management-danger" onClick={deleteCohort} disabled={saving}>
                  Delete cohort
                </button>
              </div>
              <div className="course-cohort-summary">
                <article><span>Course progression</span><strong>{cohortLoading ? 'Loading…' : courseProgress === null ? '—' : `${courseProgress}%`}</strong></article>
                <article><span>Students</span><strong>{selectedClassroom.learnerCount}</strong></article>
                <article><span>Start date</span><strong>{selectedClassroom.startDate ? new Date(`${selectedClassroom.startDate}T00:00:00`).toLocaleDateString() : 'Not set'}</strong></article>
                <article><span>End date</span><strong>{selectedClassroom.endDate ? new Date(`${selectedClassroom.endDate}T00:00:00`).toLocaleDateString() : 'Not set'}</strong></article>
              </div>
              <div className="course-cohort-table-wrap">
                <table className="course-cohort-table">
                  <thead><tr><th>Student</th><th>Academic progression</th><th>Attendance</th><th>Attendance records</th></tr></thead>
                  <tbody>
                    {selectedLearners.map((student) => (
                      <tr key={student.id}>
                        <td><strong>{student.name}</strong><small>{student.email}</small></td>
                        <td>{cohortLoading ? 'Loading…' : student.progress === null ? 'No enrollment' : `${student.progress}%`}</td>
                        <td>{student.attendanceRate === null ? 'No records' : `${student.attendanceRate}%`}</td>
                        <td>
                          {student.attendance.length ? (
                            <details>
                              <summary>{student.attendance.length} records</summary>
                              <ul>{student.attendance.map((record) => <li key={`${record.date}-${record.status}`}>{record.date} · {record.status}</li>)}</ul>
                            </details>
                          ) : 'No records'}
                        </td>
                      </tr>
                    ))}
                    {!cohortLoading && !selectedLearners.length && <tr><td colSpan="4">No students are assigned to this cohort yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function courseCohortCount(course, classrooms) {
  const cohortIds = new Set(course.classrooms || []);
  return classrooms.filter((classroom) => cohortIds.has(classroom.id)).length;
}

export default CourseManagementPanel;
