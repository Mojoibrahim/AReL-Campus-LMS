import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import FloatingChatBot from '../../components/FloatingChatBot';
import ClassSessionCalendar, { classSessionStorageKey } from '../../components/ClassSessionCalendar';
import ProfileEditor from '../../components/ProfileEditor';
import { academyCourses, courseCatalogStorageKey, isAcademyCourse, normalizeCourseHierarchy, readStoredArray, writeStoredArray } from '../../utils/courseCatalog';
import learningApi, {
  getAllPages,
  getLearningApiError,
} from '../../utils/learningApi';
import './InstructorDashboard.css';

const initialCourses = [];

const initialSubmissions = [
  { id: 1, learner: 'Joyce Muthoni', initials: 'JM', courseId: 'full-stack-development', cohort: 'Cohort A', assignment: 'Build a responsive portfolio', submitted: '12 min ago', submittedAt: new Date(Date.now() - 12 * 60 * 1000), status: 'Needs review', onTime: true, color: 'peach' },
  { id: 2, learner: 'Daniel Omondi', initials: 'DO', courseId: 'ai-engineering', cohort: 'Cohort B', assignment: 'Prototype an AI assistant', submitted: '38 min ago', submittedAt: new Date(Date.now() - 38 * 60 * 1000), status: 'Needs review', onTime: false, color: 'blue' },
  { id: 3, learner: 'Alice Wambui', initials: 'AW', courseId: 'data-analysis', cohort: 'Cohort A', assignment: 'Explore a public dataset', submitted: '1 hr ago', submittedAt: new Date(Date.now() - 60 * 60 * 1000), status: 'Reviewed', onTime: true, color: 'green' },
  { id: 4, learner: 'Brian Kamau', initials: 'BK', courseId: 'cyber-security', cohort: 'Cohort B', assignment: 'Review account security settings', submitted: 'Yesterday', submittedAt: new Date(Date.now() - 24 * 60 * 60 * 1000), status: 'Needs review', onTime: false, color: 'purple' },
];

const learners = [
  { name: 'Joyce Muthoni', email: 'joyce.muthoni@example.com', cohort: 'Cohort A', initials: 'JM', courseId: 'full-stack-development', course: 'Full-stack Development', progress: 92, activity: 'Today', activityDays: 0, videoCompletion: 96, discussions: 4, failedQuizAttempts: 0, overdueAssignments: 0, moduleProgress: [100, 84, 92, 91], color: 'peach' },
  { name: 'Daniel Omondi', email: 'daniel.omondi@example.com', cohort: 'Cohort B', initials: 'DO', courseId: 'ai-engineering', course: 'AI Engineering', progress: 68, activity: 'Today', activityDays: 0, videoCompletion: 72, discussions: 2, failedQuizAttempts: 1, overdueAssignments: 0, moduleProgress: [100, 78, 64, 30], color: 'blue' },
  { name: 'Alice Wambui', email: 'alice.wambui@example.com', cohort: 'Cohort A', initials: 'AW', courseId: 'data-analysis', course: 'Data Analysis', progress: 54, activity: 'Yesterday', activityDays: 1, videoCompletion: 49, discussions: 1, failedQuizAttempts: 0, overdueAssignments: 1, moduleProgress: [100, 65, 40, 11], color: 'green' },
  { name: 'Brian Kamau', email: 'brian.kamau@example.com', cohort: 'Cohort B', initials: 'BK', courseId: 'cyber-security', course: 'Cyber Security', progress: 31, activity: '8 days ago', activityDays: 8, videoCompletion: 28, discussions: 0, failedQuizAttempts: 2, overdueAssignments: 2, moduleProgress: [80, 35, 0, 0], color: 'purple' },
  { name: 'Amina Hassan', email: 'amina.hassan@example.com', cohort: 'Cohort A', initials: 'AH', courseId: 'data-annotation', course: 'Data Annotation', progress: 76, activity: 'Yesterday', activityDays: 1, videoCompletion: 81, discussions: 3, failedQuizAttempts: 0, overdueAssignments: 0, moduleProgress: [100, 70, 65, 50], color: 'blue' },
  { name: 'Peter Mwangi', email: 'peter.mwangi@example.com', cohort: 'Cohort B', initials: 'PM', courseId: 'machine-learning', course: 'Machine Learning', progress: 61, activity: '2 days ago', activityDays: 2, videoCompletion: 58, discussions: 1, failedQuizAttempts: 1, overdueAssignments: 0, moduleProgress: [90, 60, 42, 30], color: 'green' },
  { name: 'Faith Njeri', email: 'faith.njeri@example.com', cohort: 'Cohort B', initials: 'FN', courseId: 'ai-engineering', course: 'AI Engineering', progress: 83, activity: 'Today', activityDays: 0, videoCompletion: 88, discussions: 5, failedQuizAttempts: 0, overdueAssignments: 0, moduleProgress: [100, 92, 80, 60], color: 'peach' },
  { name: 'Kevin Otieno', email: 'kevin.otieno@example.com', cohort: 'Cohort A', initials: 'KO', courseId: 'full-stack-development', course: 'Full-stack Development', progress: 42, activity: '3 days ago', activityDays: 3, videoCompletion: 40, discussions: 1, failedQuizAttempts: 1, overdueAssignments: 1, moduleProgress: [100, 55, 20, 0], color: 'purple' },
];

const getUpcomingDate = (days, hour) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
};

const sessions = [
  { date: getUpcomingDate(0, 14), title: 'Full-stack Development: live Q&A', courseId: 'full-stack-development', color: 'violet' },
  { date: getUpcomingDate(2, 10), title: 'AI Engineering: project clinic', courseId: 'ai-engineering', color: 'blue' },
  { date: getUpcomingDate(5, 13), title: 'Data Analysis: group discussion', courseId: 'data-analysis', color: 'amber' },
];

const pastSessions = [
  { date: getUpcomingDate(-3, 14), title: 'Data Annotation: learner clinic', courseId: 'data-annotation', recording: 'Recording unavailable' },
  { date: getUpcomingDate(-7, 10), title: 'Cyber Security: project review', courseId: 'cyber-security', recording: 'Recording unavailable' },
];

const initialDiscussions = [
  { id: 1, course: 'Full-stack Development', author: 'Joyce Muthoni', message: 'Could you explain another way to structure this component?', status: 'Open', flagged: false, cohort: 'Cohort A' },
  { id: 2, course: 'Cyber Security', author: 'Daniel Omondi', message: 'I shared my security checklist in the class discussion.', status: 'Pending approval', flagged: true, cohort: 'Cohort B' },
];

const sampleRevenue = [
  { course: 'Mathematics', revenue: 84200, coupons: 14, refunds: 2, renewals: 8 },
  { course: 'Science & Technology', revenue: 61900, coupons: 9, refunds: 1, renewals: 5 },
  { course: 'Social Studies', revenue: 47300, coupons: 6, refunds: 3, renewals: 4 },
];

const sampleTransactions = [
  { id: 'TX-2408', date: 'Oct 28', description: 'Mathematics enrollment', amount: 12500, status: 'Settled' },
  { id: 'TX-2407', date: 'Oct 24', description: 'Science & Technology subscription renewal', amount: 8400, status: 'Settled' },
  { id: 'TX-2406', date: 'Oct 21', description: 'Social Studies course refund', amount: -3200, status: 'Sample refund' },
];

const learnerActivity = [
  { learner: 'Joyce Muthoni', activity: 'Completed a Full-stack Development activity', time: 'Today · 9:42 AM', kind: 'Activity' },
  { learner: 'Daniel Omondi', activity: 'Posted a question in course Q&A', time: 'Today · 8:16 AM', kind: 'Discussion' },
  { learner: 'Alice Wambui', activity: 'Signed in and resumed module 2', time: 'Yesterday · 4:30 PM', kind: 'Login' },
  { learner: 'Brian Kamau', activity: 'Last recorded course activity', time: '8 days ago', kind: 'Login' },
];

const sampleQuizAnalytics = [
  { question: 'Recognizing a secure password', correct: 78, difficulty: 'Moderate' },
  { question: 'Choosing the safest sharing method', correct: 52, difficulty: 'Challenging' },
  { question: 'Identifying a phishing message', correct: 91, difficulty: 'Easy' },
];

const readStoredObject = (key) => {
  try {
    const storedValue = localStorage.getItem(key);
    if (!storedValue) return {};
    const parsedValue = JSON.parse(storedValue);
    return parsedValue && typeof parsedValue === 'object' && !Array.isArray(parsedValue)
      ? parsedValue
      : {};
  } catch (error) {
    console.error(`Could not read ${key} from browser storage.`, error);
    return {};
  }
};

const createBlankQuizQuestion = () => {
  const id = `question-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    prompt: '',
    options: ['A', 'B', 'C', 'D'].map((letter, index) => ({
      id: `${id}-${letter}`,
      text: '',
      isCorrect: index === 0,
    })),
  };
};

const createLearningOutcome = () => ({
  id: `outcome-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  description: '',
  assessmentEvidence: [],
});

const evidenceTypeOptions = [
  ['written', 'Written response'],
  ['quiz', 'Quiz'],
  ['practical', 'Practical task'],
  ['project', 'Project'],
  ['oral', 'Oral explanation'],
  ['audio', 'Audio recording'],
  ['observation', 'Teacher observation'],
  ['reflection', 'Learner reflection'],
  ['portfolio', 'Portfolio'],
  ['photo', 'Photo evidence'],
  ['video', 'Video evidence'],
];

const createBlankRubricCriterion = () => ({
  id: `criterion-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  label: '',
  description: '',
  maxScore: 4,
  performanceLevels: [],
});

const createBlankPerformanceLevel = () => ({
  key: `level-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  label: '',
  description: '',
});

const getStudentPreviewStorageKeys = (instructorId, courseId) => {
  const scope = `${encodeURIComponent(String(instructorId))}_${encodeURIComponent(String(courseId))}`;
  return {
    active: `tusometec_student_preview_active_${scope}`,
    data: `tusometec_student_preview_data_${scope}`,
  };
};

const navigation = [
  { label: 'Overview', icon: 'grid', target: 'overview' },
  { label: 'My courses', icon: 'book', target: 'my-courses' },
  { label: 'Assignments', icon: 'clipboard', target: 'assignments', count: '3' },
  { label: 'Learners', icon: 'users', target: 'learners' },
  { label: 'Class schedule', icon: 'calendar', target: 'schedule' },
  { label: 'Settings', icon: 'spark', target: 'instructor-settings' },
];

const quickTools = [
  { label: 'Upload content', target: 'content-library' },
  { label: 'Build assessment', target: 'assessment-builder' },
  { label: 'Grade work', target: 'grading-hub' },
  { label: 'Attendance & progress', target: 'progress-attendance' },
  { label: 'Live classes & discussions', target: 'live-discussions' },
  { label: 'Revenue & payouts', target: 'financial-overview' },
  { label: 'Instructor settings', target: 'instructor-settings' },
];

const courseActivitiesStorageKey = 'tusometec_instructor_course_activities';
const courseAttendanceStorageKey = 'tusometec_instructor_course_attendance';
const learnerCohortsStorageKey = 'tusometec_instructor_learner_cohorts';

const formatAttendanceDate = (date) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

const getAttendanceDates = (dateValue, period) => {
  const selectedDate = new Date(`${dateValue || formatAttendanceDate(new Date())}T12:00:00`);
  if (Number.isNaN(selectedDate.getTime())) return [];
  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();
  if (period === 'month') {
    return Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index) => new Date(year, month, index + 1));
  }
  const weekStart = new Date(year, month, selectedDate.getDate());
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    return date;
  });
};

function Icon({ name, size = 19 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z" /><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20" /></>,
    clipboard: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V2h6v2M9 11h6M9 15h6" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    arrowUp: <><path d="M7 17 17 7M7 7h10v10" /></>,
    play: <path d="m9 6 10 6-10 6z" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z" /><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4 20-7z" /><path d="M22 2 11 13" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
  };

  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

function CurriculumStringList({ title, items, onChange, placeholder }) {
  const values = Array.isArray(items) ? items : [];
  return (
    <fieldset className="course-curriculum-list-editor">
      <legend>{title}</legend>
      {values.map((value, index) => (
        <div className="course-curriculum-list-row" key={`${title}-${index}`}>
          <input
            aria-label={`${title} ${index + 1}`}
            value={value}
            onChange={(event) => onChange(values.map((item, itemIndex) => (
              itemIndex === index ? event.target.value : item
            )))}
            placeholder={placeholder}
          />
          <button type="button" className="text-link" onClick={() => onChange(values.filter((_, itemIndex) => itemIndex !== index))}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" className="text-link" onClick={() => onChange([...values, ''])}>
        Add {title.toLowerCase()}
      </button>
    </fieldset>
  );
}

function LearningOutcomePicker({ outcomes, selectedIds, onChange, label }) {
  const selected = Array.isArray(selectedIds) ? selectedIds : [];
  return (
    <fieldset className="course-learning-outcome-picker">
      <legend>{label}</legend>
      {outcomes.length ? outcomes.map((outcome) => (
        <label key={outcome.id}>
          <input
            type="checkbox"
            checked={selected.includes(outcome.id)}
            onChange={(event) => onChange(event.target.checked
              ? [...selected, outcome.id]
              : selected.filter((id) => id !== outcome.id))}
          />
          <span>{outcome.label}</span>
        </label>
      )) : <p className="course-workspace-empty">Add a specific learning outcome in the Curriculum tab to link it here.</p>}
    </fieldset>
  );
}

function RubricCriteriaEditor({ criteria, onChange, performanceLevels = [], disabled = false }) {
  const rubricCriteria = Array.isArray(criteria) ? criteria : [];
  return (
    <fieldset className="course-rubric-editor">
      <legend>Assessment rubric (optional)</legend>
      {rubricCriteria.map((criterion, index) => (
        <div className="course-rubric-criterion" key={criterion.id}>
          <label>Criterion
            <input
              maxLength={120}
              value={criterion.label}
              disabled={disabled}
              onChange={(event) => onChange(rubricCriteria.map((item, itemIndex) => (
                itemIndex === index ? { ...item, label: event.target.value } : item
              )))}
              placeholder="e.g. Applies the skill accurately"
            />
          </label>
          <label>What to look for
            <input
              maxLength={1000}
              value={criterion.description || ''}
              disabled={disabled}
              onChange={(event) => onChange(rubricCriteria.map((item, itemIndex) => (
                itemIndex === index ? { ...item, description: event.target.value } : item
              )))}
              placeholder="Describe observable evidence"
            />
          </label>
          <label>Maximum points
            <input
              type="number"
              min="1"
              max="10"
              step="1"
              value={criterion.maxScore}
              disabled={disabled}
              onChange={(event) => onChange(rubricCriteria.map((item, itemIndex) => (
                itemIndex === index ? { ...item, maxScore: Number(event.target.value) } : item
              )))}
            />
          </label>
          <div className="course-rubric-performance-levels">
            <strong>Competency descriptors (optional)</strong>
            {performanceLevels.length > 0 && !disabled && (
              <button type="button" className="text-link" onClick={() => onChange(rubricCriteria.map((item, itemIndex) => (
                itemIndex === index
                  ? { ...item, performanceLevels: performanceLevels.map((level) => ({ ...level })) }
                  : item
              )))}>Use school descriptors</button>
            )}
            {(criterion.performanceLevels || []).map((level, levelIndex) => (
              <div className="course-rubric-performance-level" key={level.key}>
                <input
                  aria-label={`Descriptor ${levelIndex + 1} name for ${criterion.label || 'criterion'}`}
                  value={level.label}
                  disabled={disabled}
                  placeholder="e.g. Beginning"
                  onChange={(event) => onChange(rubricCriteria.map((item, itemIndex) => (
                    itemIndex === index
                      ? { ...item, performanceLevels: item.performanceLevels.map((entry, entryIndex) => (
                        entryIndex === levelIndex ? { ...entry, label: event.target.value } : entry
                      )) }
                      : item
                  )))}
                />
                <input
                  aria-label={`Descriptor ${levelIndex + 1} explanation for ${criterion.label || 'criterion'}`}
                  value={level.description}
                  disabled={disabled}
                  placeholder="Describe observable performance"
                  onChange={(event) => onChange(rubricCriteria.map((item, itemIndex) => (
                    itemIndex === index
                      ? { ...item, performanceLevels: item.performanceLevels.map((entry, entryIndex) => (
                        entryIndex === levelIndex ? { ...entry, description: event.target.value } : entry
                      )) }
                      : item
                  )))}
                />
                {!disabled && <button type="button" className="text-link" onClick={() => onChange(rubricCriteria.map((item, itemIndex) => (
                  itemIndex === index
                    ? { ...item, performanceLevels: item.performanceLevels.filter((_, entryIndex) => entryIndex !== levelIndex) }
                    : item
                )))}>Remove level</button>}
              </div>
            ))}
            {!disabled && (criterion.performanceLevels || []).length < 10 && (
              <button type="button" className="text-link" onClick={() => onChange(rubricCriteria.map((item, itemIndex) => (
                itemIndex === index
                  ? { ...item, performanceLevels: [...(item.performanceLevels || []), createBlankPerformanceLevel()] }
                  : item
              )))}>Add competency descriptor</button>
            )}
          </div>
          {!disabled && (
            <button type="button" className="text-link" onClick={() => onChange(rubricCriteria.filter((_, itemIndex) => itemIndex !== index))}>
              Remove criterion
            </button>
          )}
        </div>
      ))}
      {!disabled && rubricCriteria.length < 20 && (
        <button type="button" className="text-link" onClick={() => onChange([...rubricCriteria, createBlankRubricCriterion()])}>
          Add rubric criterion
        </button>
      )}
      {!rubricCriteria.length && <p className="course-workspace-empty">Use overall feedback only, or add criteria to guide assessment.</p>}
    </fieldset>
  );
}

function CourseCurriculumEditor({ course, classrooms = [], classroomError = '', updateCourse, addModule, addUnit, addTopic, removeOutcomeLinks }) {
  const updateUnit = (unitIndex, changes) => updateCourse(course.id, {
    units: course.units.map((unit, index) => index === unitIndex ? { ...unit, ...changes } : unit),
  });
  const updateOutcome = (unitIndex, outcomeIndex, changes) => updateUnit(unitIndex, {
    specificLearningOutcomes: course.units[unitIndex].specificLearningOutcomes.map((outcome, index) => (
      index === outcomeIndex ? { ...outcome, ...changes } : outcome
    )),
  });
  const updateModule = (unitIndex, moduleIndex, changes) => updateUnit(unitIndex, {
    modules: course.units[unitIndex].modules.map((module, index) => (
      index === moduleIndex ? { ...module, ...changes } : module
    )),
  });
  const priorModules = (unitIndex, moduleIndex) => [
    ...course.units.slice(0, unitIndex).flatMap((unit) => unit.modules),
    ...course.units[unitIndex].modules.slice(0, moduleIndex),
  ];
  const selectedClassrooms = Array.isArray(course.classrooms) ? course.classrooms : [];
  const availableClassrooms = classrooms.filter((classroom) => (
    selectedClassrooms.includes(classroom.id)
    || (course.grade == null || classroom.grade === Number(course.grade))
      && (!course.learningArea || !classroom.learningAreas?.length || classroom.learningAreas.includes(course.learningArea))
  ));

  return (
    <div className="course-curriculum-editor">
      <strong>Curriculum source and version</strong>
      <div className="course-curriculum-metadata">
        {[
          ['authority', 'Curriculum authority'],
          ['version', 'Design version'],
          ['sourceReference', 'Source reference'],
          ['sourceUrl', 'Source URL'],
          ['license', 'Material license'],
        ].map(([field, label]) => (
          <label key={field}>{label}
            <input
              maxLength={field === 'sourceReference' ? 500 : field === 'sourceUrl' ? 2048 : field === 'license' ? 200 : 100}
              type={field === 'sourceUrl' ? 'url' : 'text'}
              value={course.curriculum?.[field] || ''}
              onChange={(event) => updateCourse(course.id, {
                curriculum: { ...(course.curriculum || {}), [field]: event.target.value },
              })}
            />
          </label>
        ))}
      </div>
      <label className="course-demo-toggle">
        <input
          type="checkbox"
          checked={Boolean(course.isDemo)}
          onChange={(event) => updateCourse(course.id, { isDemo: event.target.checked })}
        />
        Mark this course as demo content (not approved curriculum material)
      </label>
      <label>Assigned school classes
        <select
          multiple
          value={selectedClassrooms}
          onChange={(event) => updateCourse(course.id, {
            classrooms: [...event.target.selectedOptions].map((option) => option.value),
          })}
        >
          {availableClassrooms.map((classroom) => (
            <option key={classroom.id} value={classroom.id}>
              {classroom.schoolName} · Cohort {classroom.grade} {classroom.stream} · {classroom.academicYear}
            </option>
          ))}
        </select>
      </label>
      {!classrooms.length && <p className="course-workspace-empty">School staff must create and assign classes before this course can be limited to a school class.</p>}
      {classroomError && <p className="course-storage-error" role="alert">{classroomError}</p>}
      <strong>Units, modules &amp; structured topics</strong>
      {(course.units || []).map((unit, unitIndex) => (
        <section className="course-curriculum-unit" key={`${unit.title}-${unitIndex}`}>
          <label className="course-unit-title">
            <span>Unit {unitIndex + 1}</span>
            <input
              aria-label={`Unit ${unitIndex + 1} title for ${course.title}`}
              value={unit.title}
              onChange={(event) => updateUnit(unitIndex, { title: event.target.value })}
            />
          </label>
          <div className="course-curriculum-metadata">
            <label>Term
              <select
                aria-label={`Term for unit ${unitIndex + 1} of ${course.title}`}
                value={unit.term ?? ''}
                onChange={(event) => updateUnit(unitIndex, { term: event.target.value ? Number(event.target.value) : null })}
              >
                <option value="">Not specified</option>
                <option value="1">Term 1</option>
                <option value="2">Term 2</option>
                <option value="3">Term 3</option>
              </select>
            </label>
            <label>Strand
              <input
                aria-label={`Strand for unit ${unitIndex + 1} of ${course.title}`}
                maxLength={200}
                value={unit.strand || ''}
                onChange={(event) => updateUnit(unitIndex, { strand: event.target.value })}
              />
            </label>
            <label>Sub-strand
              <input
                aria-label={`Sub-strand for unit ${unitIndex + 1} of ${course.title}`}
                maxLength={200}
                value={unit.subStrand || ''}
                onChange={(event) => updateUnit(unitIndex, { subStrand: event.target.value })}
              />
            </label>
          </div>
          <fieldset className="course-learning-outcomes-editor">
            <legend>Specific learning outcomes</legend>
            {(unit.specificLearningOutcomes || []).map((outcome, outcomeIndex) => (
              <div className="course-learning-outcome-row" key={outcome.id}>
                <input
                  aria-label={`Learning outcome ${outcomeIndex + 1} in unit ${unitIndex + 1}`}
                  maxLength={1000}
                  value={outcome.description}
                  onChange={(event) => updateOutcome(unitIndex, outcomeIndex, { description: event.target.value })}
                  placeholder="Describe what the learner should know or be able to do"
                />
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    updateUnit(unitIndex, {
                      specificLearningOutcomes: unit.specificLearningOutcomes.filter((item) => item.id !== outcome.id),
                    });
                    removeOutcomeLinks(course.id, outcome.id);
                  }}
                >
                  Remove
                </button>
                <label className="course-outcome-evidence">Assessment evidence for this outcome
                  <select
                    multiple
                    value={(outcome.assessmentEvidence || []).map((item) => item.type)}
                    onChange={(event) => {
                      const selectedTypes = [...event.target.selectedOptions].map((option) => option.value);
                      updateOutcome(unitIndex, outcomeIndex, {
                        assessmentEvidence: selectedTypes.map((type) => ({
                          id: `${outcome.id}-${type}`,
                          type,
                          description: evidenceTypeOptions.find(([value]) => value === type)?.[1] || type,
                        })),
                      });
                    }}
                  >
                    {evidenceTypeOptions.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                  </select>
                </label>
              </div>
            ))}
            <button type="button" className="text-link" onClick={() => updateUnit(unitIndex, {
              specificLearningOutcomes: [...unit.specificLearningOutcomes, createLearningOutcome()],
            })}>Add learning outcome</button>
          </fieldset>
          <CurriculumStringList
            title="Suggested learning experiences"
            items={unit.suggestedLearningExperiences}
            onChange={(suggestedLearningExperiences) => updateUnit(unitIndex, { suggestedLearningExperiences })}
            placeholder="Describe a learner activity"
          />
          <CurriculumStringList
            title="Key inquiry questions"
            items={unit.keyInquiryQuestions}
            onChange={(keyInquiryQuestions) => updateUnit(unitIndex, { keyInquiryQuestions })}
            placeholder="Add an inquiry question"
          />
          <div className="course-unit-modules">
            {unit.modules.map((module, moduleIndex) => (
              <section className="course-unit-module" key={`${module.title}-${moduleIndex}`}>
                <label className="course-unit-title">
                  <span>Module {unitIndex + 1}.{moduleIndex + 1}</span>
                  <input
                    aria-label={`Module ${moduleIndex + 1} title in unit ${unitIndex + 1} for ${course.title}`}
                    value={module.title}
                    onChange={(event) => updateModule(unitIndex, moduleIndex, { title: event.target.value })}
                  />
                </label>
                <label className="course-module-prerequisite">Unlock after
                  <select
                    value={module.prerequisite}
                    onChange={(event) => updateModule(unitIndex, moduleIndex, { prerequisite: event.target.value })}
                  >
                    <option>None</option>
                    {priorModules(unitIndex, moduleIndex).map((priorModule, index) => (
                      <option key={`${priorModule.title}-${index}`}>{priorModule.title}</option>
                    ))}
                  </select>
                </label>
                <div className="course-topic-list">
                  {module.topics.map((topic, topicIndex) => {
                    const topicTitle = typeof topic === 'string'
                      ? topic
                      : topic?.title || topic?.name || 'Untitled topic';
                    return (
                      <label className="course-topic-row" key={`${topicIndex}`}>
                        <span>Topic {unitIndex + 1}.{moduleIndex + 1}.{topicIndex + 1}</span>
                        <input
                          aria-label={`Topic ${topicIndex + 1} in module ${moduleIndex + 1}, unit ${unitIndex + 1} for ${course.title}`}
                          value={topicTitle}
                          onChange={(event) => updateModule(unitIndex, moduleIndex, {
                            topics: module.topics.map((item, index) => (
                              index === topicIndex
                                ? item && typeof item === 'object'
                                  ? { ...item, title: event.target.value }
                                      : { ...item, title: event.target.value }
                                : item
                            )),
                          })}
                        />
                      </label>
                    );
                  })}
                  <form className="course-add-topic" onSubmit={(event) => addTopic(event, course.id, unitIndex, moduleIndex)}>
                    <input
                      name="topicTitle"
                      aria-label={`Add topic to module ${moduleIndex + 1} in unit ${unitIndex + 1} of ${course.title}`}
                      placeholder="New topic"
                      required
                    />
                    <button type="submit" className="submission-action">Add topic</button>
                  </form>
                </div>
              </section>
            ))}
            {unit.modules.length === 0 && <p className="course-workspace-empty">Add a module to this unit before creating topics.</p>}
            <form className="course-add-module" onSubmit={(event) => addModule(event, course.id, unitIndex)}>
              <input
                name="moduleTitle"
                aria-label={`Add module to unit ${unitIndex + 1} of ${course.title}`}
                placeholder="New module"
                required
              />
              <button type="submit" className="submission-action">Add module to unit</button>
            </form>
          </div>
        </section>
      ))}
      {!course.units?.length && <p className="course-workspace-empty">Create a unit before adding modules or topics.</p>}
      <form className="course-add-unit" onSubmit={(event) => addUnit(event, course.id)}>
        <input name="unitTitle" aria-label={`Add unit to ${course.title}`} placeholder="New unit title" required />
        <button type="submit" className="submission-action">Add unit</button>
      </form>
    </div>
  );
}

function InstructorDashboard() {
  const navigate = useNavigate();
  const { grade: cohortParam } = useParams();
  const [activeNav, setActiveNav] = useState('Overview');
  const [activeSection, setActiveSection] = useState('overview');
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [activeCourseTab, setActiveCourseTab] = useState('overview');
  const [selectedLearnerCourseId, setSelectedLearnerCourseId] = useState(null);
  const [selectedLearnerCohort, setSelectedLearnerCohort] = useState(null);
  const [learnerTab, setLearnerTab] = useState('students');
  const [learnerCohortsByCourse, setLearnerCohortsByCourse] = useState(() => {
    const storedCohorts = readStoredObject(learnerCohortsStorageKey);
    return Object.entries(storedCohorts).reduce((cohortsByCourse, [courseId, cohorts]) => {
      cohortsByCourse[courseId] = Array.isArray(cohorts)
        ? cohorts.filter((cohort) => typeof cohort === 'string' && cohort.trim())
        : [];
      return cohortsByCourse;
    }, {});
  });
  const [learnerCohortSaveError, setLearnerCohortSaveError] = useState('');
  const [search, setSearch] = useState('');
  const [courses, setCourses] = useState(() => readStoredArray(courseCatalogStorageKey, initialCourses)
    .filter(isAcademyCourse)
    .map(normalizeCourseHierarchy));
  const [courseSaveError, setCourseSaveError] = useState('');
  const [courseServerError, setCourseServerError] = useState('');
  const [courseCatalogSyncReady, setCourseCatalogSyncReady] = useState(false);
  const [assignedClassrooms, setAssignedClassrooms] = useState([]);
  const [classroomLoadError, setClassroomLoadError] = useState('');
  const [courseRosters, setCourseRosters] = useState({});
  const [courseRosterLoaded, setCourseRosterLoaded] = useState({});
  const [courseRosterError, setCourseRosterError] = useState('');
  const [courseStatusFilter, setCourseStatusFilter] = useState('all');
  const [coursePage, setCoursePage] = useState(1);
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseCategory, setNewCourseCategory] = useState('');
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [submissionCourseFilter, setSubmissionCourseFilter] = useState('all');
  const [submissionCohortFilter, setSubmissionCohortFilter] = useState('all');
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState('all');
  const [submissionTimingFilter, setSubmissionTimingFilter] = useState('all');
  const [submissionDateFilter, setSubmissionDateFilter] = useState('');
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [contentItems, setContentItems] = useState([]);
  const [contentCourse, setContentCourse] = useState(courses[0]?.id || '');
  const [contentKind, setContentKind] = useState('Lesson notes');
  const [contentMessage, setContentMessage] = useState('');
  const [assessments, setAssessments] = useState([]);
  const [assessmentTitle, setAssessmentTitle] = useState('');
  const [assessmentCourse, setAssessmentCourse] = useState(courses[0]?.id || '');
  const [assessmentType, setAssessmentType] = useState('Auto-graded quiz');
  const [assessmentTimeLimit, setAssessmentTimeLimit] = useState(30);
  const [assessmentMessage, setAssessmentMessage] = useState('');
  const [attendance, setAttendance] = useState(() => learners.map((learner) => ({ email: learner.email, status: 'Present' })));
  const [courseAttendance, setCourseAttendance] = useState(() => readStoredObject(courseAttendanceStorageKey));
  const [courseAttendanceSaveError, setCourseAttendanceSaveError] = useState('');
  const [courseAttendanceServerError, setCourseAttendanceServerError] = useState('');
  const [attendancePeriod, setAttendancePeriod] = useState('week');
  const [attendanceDate, setAttendanceDate] = useState(() => formatAttendanceDate(new Date()));
  const [learnerAttendanceDate, setLearnerAttendanceDate] = useState(() => formatAttendanceDate(new Date()));
  const [courseActivities, setCourseActivities] = useState(() => readStoredObject(courseActivitiesStorageKey));
  const [courseActivitySaveError, setCourseActivitySaveError] = useState('');
  const [courseActivityServerError, setCourseActivityServerError] = useState('');
  const [courseActivityResponses, setCourseActivityResponses] = useState({});
  const [courseActivityResponsesPagination, setCourseActivityResponsesPagination] = useState({});
  const [courseActivityResponsesLoaded, setCourseActivityResponsesLoaded] = useState({});
  const [loadingMoreCourseResponses, setLoadingMoreCourseResponses] = useState({});
  const [courseActivityResponsesError, setCourseActivityResponsesError] = useState('');
  const [discussionReplyMessage, setDiscussionReplyMessage] = useState({});
  const [studentPreviewActive, setStudentPreviewActive] = useState(false);
  const [studentPreviewCourseId, setStudentPreviewCourseId] = useState(null);
  const [studentPreviewData, setStudentPreviewData] = useState({});
  const [studentPreviewError, setStudentPreviewError] = useState('');
  const [activityType, setActivityType] = useState('Quiz');
  const [activityTitle, setActivityTitle] = useState('');
  const [activityInstructions, setActivityInstructions] = useState('');
  const [activityDueDate, setActivityDueDate] = useState('');
  const [activityOutcomeIds, setActivityOutcomeIds] = useState([]);
  const [activityEvidenceTypes, setActivityEvidenceTypes] = useState([]);
  const [activityRubricCriteria, setActivityRubricCriteria] = useState([]);
  const [activityQuizQuestions, setActivityQuizQuestions] = useState(() => [createBlankQuizQuestion()]);
  const [activityMessage, setActivityMessage] = useState('');
  const [liveSessions, setLiveSessions] = useState(() => readStoredArray(classSessionStorageKey)
    .filter((session) => session && typeof session === 'object'));
  const [sessionStorageError, setSessionStorageError] = useState('');
  useEffect(() => {
    try {
      writeStoredArray(classSessionStorageKey, liveSessions);
      setSessionStorageError('');
    } catch (error) {
      console.error('Could not save instructor class sessions.', error);
      setSessionStorageError('Class sessions could not be saved in this browser.');
    }
  }, [liveSessions]);
  useEffect(() => {
    const handleSessionStorage = (event) => {
      if (event.key === classSessionStorageKey) {
        setLiveSessions(readStoredArray(classSessionStorageKey)
          .filter((session) => session && typeof session === 'object'));
      }
    };
    window.addEventListener('storage', handleSessionStorage);
    return () => window.removeEventListener('storage', handleSessionStorage);
  }, []);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionCourse, setSessionCourse] = useState(courses[0]?.id || '');
  const [sessionTime, setSessionTime] = useState('');
  const [sessionLink, setSessionLink] = useState('');
  const [sessionPlatform, setSessionPlatform] = useState('Zoom');
  const [sessionMessage, setSessionMessage] = useState('');
  const [discussions, setDiscussions] = useState(initialDiscussions);
  const [discussionFilter, setDiscussionFilter] = useState('all');
  const [expandedAnalytics, setExpandedAnalytics] = useState(true);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [announcementCourse, setAnnouncementCourse] = useState('all');
  const [announcementCohort, setAnnouncementCohort] = useState('all');
  const [announcementChannels, setAnnouncementChannels] = useState(['system']);
  const [announcementSchedule, setAnnouncementSchedule] = useState('');
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [announcements, setAnnouncements] = useState([
    { id: 1, title: 'Welcome to the new learning term!', time: 'Sample · Posted Oct 10', audience: 'All learners', status: 'Sent' },
    { id: 2, title: 'Remember to submit your weekly reflection.', time: 'Sample · Posted Oct 8', audience: 'All learners', status: 'Sent' },
  ]);
  const [profileSettings, setProfileSettings] = useState(() => {
    const settings = readStoredObject('instructor_dashboard_settings');
    const preferences = settings.notificationPreferences && typeof settings.notificationPreferences === 'object'
      ? settings.notificationPreferences
      : {};
    return {
      bio: typeof settings.bio === 'string' ? settings.bio : '',
      brandColor: typeof settings.brandColor === 'string' && /^#[\da-f]{6}$/i.test(settings.brandColor)
        ? settings.brandColor
        : '#087f7a',
      notificationPreferences: {
        grading: typeof preferences.grading === 'boolean' ? preferences.grading : true,
        discussions: typeof preferences.discussions === 'boolean' ? preferences.discussions : true,
        sessions: typeof preferences.sessions === 'boolean' ? preferences.sessions : false,
      },
    };
  });
  const [instructorBio, setInstructorBio] = useState(profileSettings.bio || '');
  const [brandColor, setBrandColor] = useState(profileSettings.brandColor || '#087f7a');
  const [notificationPreferences, setNotificationPreferences] = useState(profileSettings.notificationPreferences || { grading: true, discussions: true, sessions: false });
  const [settingsMessage, setSettingsMessage] = useState('');
  const [financeMessage, setFinanceMessage] = useState('');
  const [user, setUser] = useState(() => readStoredObject('user_data'));
  const firstName = user.name?.trim().split(/\s+/)[0] || 'Instructor';
  const currentDate = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
  const pendingCount = submissions.filter((submission) => submission.status === 'Needs review').length;
  const openDiscussionCount = discussions.filter((discussion) => discussion.status !== 'Resolved').length;
  const activeCourses = courses.filter((course) => course.status === 'published');
  const activeEnrollmentCount = activeCourses.reduce((total, course) => total + course.learners, 0);
  const averageCompletion = activeCourses.length
    ? Math.round(activeCourses.reduce((total, course) => total + course.completion, 0) / activeCourses.length)
    : 0;
  const courseTitle = (courseId) => courses.find((course) => course.id === courseId)?.title || 'Assigned course';
  const upcomingSessions = [
    ...sessions.map((session) => ({ ...session, title: session.title, course: courseTitle(session.courseId) })),
    ...liveSessions
      .filter((session) => new Date(session.time) >= new Date())
      .map((session) => ({ ...session, date: new Date(session.time), course: courseTitle(session.courseId) })),
  ].sort((first, second) => first.date - second.date);
  const calendarSessions = [
    ...sessions.map((session, index) => ({
      ...session,
      id: `upcoming-${index}`,
      course: courseTitle(session.courseId),
    })),
    ...pastSessions.map((session, index) => ({
      ...session,
      id: `past-${index}`,
      course: courseTitle(session.courseId),
    })),
    ...liveSessions.map((session) => ({
      ...session,
      date: new Date(session.time),
      course: courseTitle(session.courseId),
    })),
  ].filter((session) => !Number.isNaN(session.date.getTime()));
  const nextSession = upcomingSessions[0];
  const flaggedLearners = learners.filter((learner) => (
    learner.activityDays >= 7
    || learner.failedQuizAttempts > 0
    || learner.overdueAssignments > 0
    || learner.progress < 40
  ));
  const learnerCohorts = [...new Set(learners.map((learner) => learner.cohort))];
  const selectedCohort = learnerCohorts.find((cohort) => cohort.toLowerCase().replace(/\s+/g, '-') === cohortParam) || null;
  const learnerCourses = useMemo(() => {
    const availableCourses = new Map(courses.filter((course) => course.id).map((course) => [course.id, course]));
    learners.forEach((learner) => {
      if (!availableCourses.has(learner.courseId)) {
        availableCourses.set(learner.courseId, { id: learner.courseId, title: learner.course });
      }
    });
    return [...availableCourses.values()].map((course) => ({
      ...course,
      learnerCount: course.catalogId && courseRosterLoaded[course.catalogId]
        ? (courseRosters[course.catalogId] || []).length
        : learners.filter((learner) => learner.courseId === course.id).length,
    }));
  }, [courseRosterLoaded, courseRosters, courses]);
  const selectedLearnerCourse = learnerCourses.find((course) => course.id === selectedLearnerCourseId) || null;
  const selectedLearnerCourseCohorts = selectedLearnerCourse
    ? [...new Set([
      ...learners.filter((learner) => learner.courseId === selectedLearnerCourse.id).map((learner) => learner.cohort),
      ...(learnerCohortsByCourse[selectedLearnerCourse.id] || []),
    ])].filter(Boolean).concat(
      learners.some((learner) => learner.courseId === selectedLearnerCourse.id)
        || (learnerCohortsByCourse[selectedLearnerCourse.id] || []).length
        ? []
        : ['Cohort A'],
    )
    : [];
  const selectedLearnerRoster = selectedLearnerCourse
    ? (
      selectedLearnerCourse.catalogId && courseRosterLoaded[selectedLearnerCourse.catalogId]
        ? courseRosters[selectedLearnerCourse.catalogId] || []
        : learners.filter((learner) => learner.courseId === selectedLearnerCourse.id)
    ).map((learner) => ({
      ...learner,
      course: learner.course || selectedLearnerCourse.title,
      courseId: selectedLearnerCourse.id,
      cohort: learner.cohort || selectedLearnerCourseCohorts[0] || 'Cohort A',
    }))
    : [];
  const selectedLearnerCohortStudents = selectedLearnerRoster.filter((learner) => learner.cohort === selectedLearnerCohort);
  const selectedLearnerAtRisk = selectedLearnerCohortStudents.filter((learner) => (
    learner.activityDays >= 7
    || learner.failedQuizAttempts > 0
    || learner.overdueAssignments > 0
    || learner.progress < 40
  ));
  const selectedLearnerActivities = learnerActivity.filter((item) => (
    selectedLearnerCohortStudents.some((learner) => learner.name === item.learner)
  ));
  const selectedCourse = courses.find((course) => course.id === selectedCourseId) || null;
  const instructorPreviewId = user._id || user.id || user.email || 'instructor';
  const studentPreviewStorageKeys = selectedCourse
    ? getStudentPreviewStorageKeys(instructorPreviewId, selectedCourse.id)
    : null;
  const isStudentPreviewActive = Boolean(
    selectedCourse && studentPreviewCourseId === selectedCourse.id && studentPreviewActive,
  );
  const selectedCourseResponses = selectedCourse?.catalogId
    ? courseActivityResponses[selectedCourse.catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] }
    : null;
  const selectedCourseResponsePagination = selectedCourse?.catalogId
    ? courseActivityResponsesPagination[selectedCourse.catalogId]
    : null;
  const hasMoreCourseResponses = selectedCourseResponsePagination
    ? Object.values(selectedCourseResponsePagination).some((item) => item.hasNextPage)
    : false;
  const hasServerRoster = selectedCourse?.catalogId && courseRosterLoaded[selectedCourse.catalogId];
  const selectedCourseLearners = selectedCourse
    ? hasServerRoster
      ? courseRosters[selectedCourse.catalogId] || []
      : learners.filter((learner) => learner.courseId === selectedCourse.id)
    : [];
  const selectedCourseSubmissions = selectedCourse
    ? selectedCourseResponses
      ? selectedCourseResponses.submissions.map((submission) => ({
        id: submission.id,
        serverId: submission.id,
        activityId: submission.activityId,
        courseId: selectedCourse.id,
        course: selectedCourse.title,
        learner: submission.student?.name || 'Learner',
        initials: (submission.student?.name || 'L').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
        assignment: submission.activityTitle,
        submitted: new Date(submission.submittedAt).toLocaleString(),
        submittedAt: new Date(submission.submittedAt),
        status: submission.status === 'graded' ? 'Reviewed' : submission.status === 'revision_requested' ? 'Revision requested' : 'Needs review',
        score: submission.grade,
        feedback: submission.feedback,
        responseText: submission.responseText,
        rubricCriteria: submission.rubricCriteria || [],
        rubricScores: submission.rubricScores || [],
        file: submission.file,
        cohort: 'Course participant',
        onTime: true,
        color: 'blue',
      }))
      : submissions.filter((submission) => submission.courseId === selectedCourse.id)
    : [];
  const selectedCourseSubmissionsToGrade = selectedCourseSubmissions.filter((submission) => submission.status !== 'Reviewed');
  const selectedCourseDiscussions = selectedCourse
    ? selectedCourseResponses
      ? selectedCourseResponses.discussionPosts.map((post) => ({
        id: post.id,
        serverId: post.id,
        activityId: post.activityId,
        course: selectedCourse.title,
        author: post.author?.name || 'Learner',
        authorRole: post.authorRole,
        message: post.message,
        parentPostId: post.parentPostId,
        status: post.status === 'resolved' ? 'Resolved' : post.status === 'hidden' ? 'Hidden' : 'Open',
        flagged: false,
        cohort: 'Course participant',
        createdAt: post.createdAt,
      }))
      : discussions.filter((discussion) => discussion.course === selectedCourse.title)
    : [];
  const selectedCourseSessions = selectedCourse
    ? upcomingSessions.filter((session) => session.courseId === selectedCourse.id)
    : [];
  const selectedCourseAtRisk = selectedCourseLearners.filter((learner) => (
    learner.activityDays >= 7
    || learner.failedQuizAttempts > 0
    || learner.overdueAssignments > 0
    || learner.progress < 40
  ));
  const selectedCourseActivities = selectedCourse && Array.isArray(courseActivities[selectedCourse.id])
    ? courseActivities[selectedCourse.id]
    : [];
  const selectedCourseOutcomes = (selectedCourse?.units || []).flatMap((unit, unitIndex) => (
    (unit.specificLearningOutcomes || [])
      .filter((outcome) => outcome.id && outcome.description?.trim())
      .map((outcome) => ({
        id: outcome.id,
        label: `Unit ${unitIndex + 1}${unit.strand ? ` · ${unit.strand}` : ''}${unit.subStrand ? ` / ${unit.subStrand}` : ''}: ${outcome.description}`,
      }))
  ));
  const selectedSchoolCompetencyLevels = assignedClassrooms.find((classroom) => (
    (selectedCourse?.classrooms || []).includes(classroom.id)
      && classroom.competencyLevels?.length
  ))?.competencyLevels || [];
  const selectedAttendanceDates = useMemo(
    () => getAttendanceDates(attendanceDate, attendancePeriod),
    [attendanceDate, attendancePeriod],
  );
  const learnerAttendanceDates = useMemo(
    () => getAttendanceDates(learnerAttendanceDate, 'week'),
    [learnerAttendanceDate],
  );
  useEffect(() => {
    let active = true;
    if (!localStorage.getItem('jwt_token')) return () => { active = false; };
    getAllPages('/api/schools/classrooms', 'classrooms')
      .then((classrooms) => {
        if (active) {
          setAssignedClassrooms(classrooms);
          setClassroomLoadError('');
        }
      })
      .catch((error) => {
        console.error('Could not load assigned school classes.', error);
        if (active) setClassroomLoadError(getLearningApiError(error, 'Assigned school classes could not be loaded.'));
      });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!selectedCourseId) {
      setStudentPreviewActive(false);
      setStudentPreviewCourseId(null);
      setStudentPreviewData({});
      return;
    }

    const previewKeys = getStudentPreviewStorageKeys(instructorPreviewId, selectedCourseId);
    try {
      setStudentPreviewActive(localStorage.getItem(previewKeys.active) === 'true');
      const storedPreviewData = localStorage.getItem(previewKeys.data);
      const parsedPreviewData = storedPreviewData ? JSON.parse(storedPreviewData) : {};
      if (!parsedPreviewData || typeof parsedPreviewData !== 'object' || Array.isArray(parsedPreviewData)) {
        throw new Error('Stored preview data is not a valid activity record.');
      }
      setStudentPreviewData(parsedPreviewData);
      setStudentPreviewError('');
    } catch (error) {
      console.error('Could not load student preview state from browser storage.', error);
      setStudentPreviewActive(false);
      setStudentPreviewData({});
      setStudentPreviewError('Student preview data could not be loaded from this browser.');
    }
    setStudentPreviewCourseId(selectedCourseId);
  }, [instructorPreviewId, selectedCourseId]);
  useEffect(() => {
    if (!cohortParam) return;
    if (!selectedCohort) {
      navigate('/instructor/dashboard', { replace: true });
      return;
    }
    setActiveSection('learners');
    setActiveNav('Learners');
  }, [cohortParam, navigate, selectedCohort]);
  useEffect(() => {
    try {
      writeStoredArray(courseCatalogStorageKey, courses);
      setCourseSaveError('');
    } catch (error) {
      console.error('Could not save instructor course curriculum to browser storage.', error);
      setCourseSaveError('Course changes could not be saved in this browser.');
    }
  }, [courses]);
  useEffect(() => {
    const syncCourseCatalog = (event) => {
      if (event.key === courseCatalogStorageKey) {
        setCourses(readStoredArray(courseCatalogStorageKey, initialCourses)
          .filter(isAcademyCourse)
          .map(normalizeCourseHierarchy));
      }
    };
    window.addEventListener('storage', syncCourseCatalog);
    return () => window.removeEventListener('storage', syncCourseCatalog);
  }, []);
  useEffect(() => {
    let active = true;
    if (!localStorage.getItem('jwt_token')) {
      setCourseCatalogSyncReady(true);
      return () => { active = false; };
    }

    getAllPages('/api/learning/courses/mine', 'courses')
      .then((remoteCourses) => {
        if (!active) return;
        const academyRemoteCourses = remoteCourses.filter(isAcademyCourse);
        setCourses((current) => {
          const localById = new Map(current.map((course) => [course.id, course]));
          const localByTitle = new Map(current.map((course) => [course.title.trim().toLowerCase(), course]));
          const remoteIds = new Set();
          const synced = academyRemoteCourses.map((course) => {
            const local = localById.get(course.id) || localByTitle.get(course.title.trim().toLowerCase());
            const id = local?.id || course.id;
            remoteIds.add(id);
            return normalizeCourseHierarchy({
              ...local,
              ...course,
              id,
            });
          });
          return [...synced, ...current.filter((course) => !remoteIds.has(course.id))];
        });
        setCourseServerError('');
      })
      .catch((error) => {
        console.error('Could not load instructor courses from the server.', error);
        if (active) setCourseServerError(getLearningApiError(error, 'Could not load courses from the server.'));
      })
      .finally(() => {
        if (active) setCourseCatalogSyncReady(true);
      });

    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!courseCatalogSyncReady || !localStorage.getItem('jwt_token')) return undefined;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const managedCourses = courses.filter((course) => course.isManagedByMe !== false);
        if (!managedCourses.length) return;
        const { data } = await learningApi.put('/api/learning/courses/catalog', { courses: managedCourses });
        if (!active) return;
        const syncedById = new Map((data.courses || []).map((course) => [course.id, course]));
        setCourses((current) => {
          let changed = false;
          const updated = current.map((course) => {
            const synced = syncedById.get(course.id);
            if (!synced || (course.catalogId === synced.catalogId && course.serverId === synced.serverId)) return course;
            changed = true;
            return { ...course, catalogId: synced.catalogId, serverId: synced.serverId, learners: synced.learners };
          });
          return changed ? updated : current;
        });
        setCourseServerError('');
      } catch (error) {
        console.error('Could not synchronize instructor courses with the server.', error);
        if (active) setCourseServerError(getLearningApiError(error, 'Course changes could not be synchronized with the server.'));
      }
    }, 650);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [courseCatalogSyncReady, courses]);
  useEffect(() => {
    if ((!isStudentPreviewActive && activeCourseTab !== 'activities') || !selectedCourse?.catalogId || !localStorage.getItem('jwt_token')) return undefined;
    let active = true;
    const localCourseId = selectedCourse.id;
    learningApi.get(`/api/learning/courses/${encodeURIComponent(selectedCourse.catalogId)}/activities`)
      .then(({ data }) => {
        if (!active) return;
        const remoteActivities = Array.isArray(data.activities) ? data.activities : [];
        setCourseActivities((current) => {
          const localActivities = Array.isArray(current[localCourseId]) ? current[localCourseId] : [];
          const localById = new Map(localActivities.map((activity) => [String(activity.id), activity]));
          const remoteIds = new Set(remoteActivities.map((activity) => String(activity.id)));
          return {
            ...current,
            [localCourseId]: [
              ...remoteActivities.map((activity) => ({ ...localById.get(String(activity.id)), ...activity })),
              ...localActivities.filter((activity) => !remoteIds.has(String(activity.id))),
            ],
          };
        });
        setCourseActivityServerError('');
      })
      .catch((error) => {
        console.error('Could not load course activities from the server.', error);
        if (active) setCourseActivityServerError(getLearningApiError(error, 'Could not load activities from the server.'));
      });
    return () => { active = false; };
  }, [activeCourseTab, isStudentPreviewActive, selectedCourse?.catalogId, selectedCourse?.id, selectedCourseId]);
  useEffect(() => {
    if (!selectedCourse?.catalogId || !['classlist', 'communication'].includes(activeCourseTab) || !localStorage.getItem('jwt_token')) return undefined;
    let active = true;
    const catalogId = selectedCourse.catalogId;
    setCourseActivityResponsesLoaded((current) => ({ ...current, [catalogId]: false }));
    learningApi.get(`/api/learning/courses/${encodeURIComponent(catalogId)}/activity-responses`, {
      params: { page: 1, limit: 50 },
    })
      .then(({ data }) => {
        if (!active) return;
        setCourseActivityResponses((current) => ({
          ...current,
          [catalogId]: {
            submissions: Array.isArray(data.submissions) ? data.submissions : [],
            quizAttempts: Array.isArray(data.quizAttempts) ? data.quizAttempts : [],
            discussionPosts: Array.isArray(data.discussionPosts) ? data.discussionPosts : [],
          },
        }));
        setCourseActivityResponsesPagination((current) => ({
          ...current,
          [catalogId]: data.pagination || {},
        }));
        setCourseActivityResponsesLoaded((current) => ({ ...current, [catalogId]: true }));
        setCourseActivityResponsesError('');
      })
      .catch((error) => {
        console.error('Could not load persisted course activity responses.', error);
        if (active) {
          setCourseActivityResponsesLoaded((current) => ({ ...current, [catalogId]: true }));
          setCourseActivityResponsesError(getLearningApiError(error, 'Course submissions and discussions could not be loaded.'));
        }
      });
    return () => { active = false; };
  }, [activeCourseTab, selectedCourse?.catalogId, selectedCourse?.id]);

  const loadMoreCourseResponses = async () => {
    const catalogId = selectedCourse?.catalogId;
    const pagination = catalogId ? courseActivityResponsesPagination[catalogId] : null;
    if (!catalogId || !pagination || loadingMoreCourseResponses[catalogId]) return;

    const metadata = Object.values(pagination);
    if (!metadata.some((item) => item.hasNextPage)) return;
    const page = Math.max(...metadata.map((item) => item.page || 1)) + 1;
    setLoadingMoreCourseResponses((current) => ({ ...current, [catalogId]: true }));
    try {
      const { data } = await learningApi.get(`/api/learning/courses/${encodeURIComponent(catalogId)}/activity-responses`, {
        params: { page, limit: 50 },
      });
      setCourseActivityResponses((current) => {
        const existing = current[catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
        return {
          ...current,
          [catalogId]: {
            submissions: [...existing.submissions, ...(data.submissions || [])],
            quizAttempts: [...existing.quizAttempts, ...(data.quizAttempts || [])],
            discussionPosts: [...existing.discussionPosts, ...(data.discussionPosts || [])],
          },
        };
      });
      setCourseActivityResponsesPagination((current) => ({
        ...current,
        [catalogId]: data.pagination || {},
      }));
      setCourseActivityResponsesError('');
    } catch (error) {
      console.error('Could not load more course activity responses.', error);
      setCourseActivityResponsesError(getLearningApiError(error, 'More course responses could not be loaded.'));
    } finally {
      setLoadingMoreCourseResponses((current) => ({ ...current, [catalogId]: false }));
    }
  };
  useEffect(() => {
    if (!localStorage.getItem('jwt_token')) return undefined;
    const syncedCourses = courses.filter((course) => course.catalogId);
    if (!syncedCourses.length) return undefined;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        for (const course of syncedCourses) {
          await learningApi.put(`/api/learning/courses/${encodeURIComponent(course.catalogId)}/activities`, {
            activities: Array.isArray(courseActivities[course.id]) ? courseActivities[course.id] : [],
          });
        }
        if (active) setCourseActivityServerError('');
      } catch (error) {
        console.error('Could not synchronize course activities with the server.', error);
        if (active) setCourseActivityServerError(getLearningApiError(error, 'Activity changes could not be synchronized with the server.'));
      }
    }, 700);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [courseActivities, courses]);
  useEffect(() => {
    if (activeCourseTab !== 'classlist' || !selectedCourse?.catalogId || !localStorage.getItem('jwt_token')) return undefined;
    let active = true;
    const localCourseId = selectedCourse.id;
    const dateKeys = selectedAttendanceDates.map(formatAttendanceDate);
    const from = dateKeys[0];
    const to = dateKeys[dateKeys.length - 1];
    const catalogId = selectedCourse.catalogId;
    const fetchClasslist = async () => {
      try {
        const { data } = await learningApi.get(`/api/learning/courses/${encodeURIComponent(catalogId)}/classlist`);
        if (!active) return;
        const roster = (data.students || []).map((student) => {
          const name = typeof student.name === 'string' && student.name.trim()
            ? student.name.trim()
            : student.email || 'Learner';
          return {
            name,
            email: student.email,
            initials: name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
            studentId: student.id,
            courseId: localCourseId,
            progress: student.progress,
            activity: student.enrolledAt ? `Enrolled ${new Date(student.enrolledAt).toLocaleDateString()}` : 'Enrolled',
            color: 'blue',
            activityDays: 0,
            failedQuizAttempts: 0,
            overdueAssignments: 0,
            videoCompletion: 0,
            discussions: 0,
            moduleProgress: [],
          };
        });
        setCourseRosters((current) => ({ ...current, [catalogId]: roster }));
        setCourseRosterLoaded((current) => ({ ...current, [catalogId]: true }));
        setCourseRosterError('');
      } catch (error) {
        console.error('Could not load the live course classlist.', error);
        if (active) setCourseRosterError(getLearningApiError(error, 'Could not load the live course classlist.'));
      }

      try {
        const { data } = await learningApi.get(`/api/learning/courses/${encodeURIComponent(catalogId)}/attendance`, {
          params: { from, to },
        });
        if (!active) return;
        const remoteRecords = data.records || [];
        setCourseAttendance((current) => {
          const courseRecords = { ...(current[localCourseId] || {}) };
          Object.entries(courseRecords).forEach(([email, records]) => {
            const learnerRecords = { ...records };
            dateKeys.forEach((dateKey) => delete learnerRecords[dateKey]);
            courseRecords[email] = learnerRecords;
          });
          remoteRecords.forEach((record) => {
            courseRecords[record.email] = {
              ...(courseRecords[record.email] || {}),
              [record.date]: record.status,
            };
          });
          return { ...current, [localCourseId]: courseRecords };
        });
        setCourseAttendanceServerError('');
      } catch (error) {
        console.error('Could not load attendance records from the server.', error);
        if (active) setCourseAttendanceServerError(getLearningApiError(error, 'Could not load attendance records from the server.'));
      }
    };
    fetchClasslist();
    return () => { active = false; };
  }, [activeCourseTab, selectedAttendanceDates, selectedCourse?.catalogId, selectedCourse?.id, selectedCourseId]);
  useEffect(() => {
    try {
      localStorage.setItem(courseActivitiesStorageKey, JSON.stringify(courseActivities));
      setCourseActivitySaveError('');
    } catch (error) {
      console.error('Could not save instructor course activities to browser storage.', error);
      setCourseActivitySaveError('Activity changes could not be saved in this browser.');
    }
  }, [courseActivities]);
  useEffect(() => {
    try {
      localStorage.setItem(courseAttendanceStorageKey, JSON.stringify(courseAttendance));
      setCourseAttendanceSaveError('');
    } catch (error) {
      console.error('Could not save instructor course attendance to browser storage.', error);
      setCourseAttendanceSaveError('Attendance changes could not be saved in this browser.');
    }
  }, [courseAttendance]);
  useEffect(() => {
    try {
      localStorage.setItem(learnerCohortsStorageKey, JSON.stringify(learnerCohortsByCourse));
      setLearnerCohortSaveError('');
    } catch (error) {
      console.error('Could not save instructor learner cohorts to browser storage.', error);
      setLearnerCohortSaveError('Cohorts could not be saved in this browser.');
    }
  }, [learnerCohortsByCourse]);
  const filteredDiscussions = discussions.filter((discussion) => (
    discussionFilter === 'all'
    || (discussionFilter === 'flagged' && discussion.flagged)
    || (discussionFilter === 'pending' && discussion.status === 'Pending approval')
    || (discussionFilter === 'open' && discussion.status === 'Open')
    || (discussionFilter === 'resolved' && discussion.status === 'Resolved')
  ));
  const filteredCourses = useMemo(
    () => courses.filter((course) => (
      `${course.title} ${course.category}`.toLowerCase().includes(search.toLowerCase())
      && (courseStatusFilter === 'all' || course.status === courseStatusFilter)
    )),
    [courses, search, courseStatusFilter],
  );
  const coursesPerPage = 4;
  const coursePageCount = Math.max(1, Math.ceil(filteredCourses.length / coursesPerPage));
  const paginatedCourses = filteredCourses.slice((coursePage - 1) * coursesPerPage, coursePage * coursesPerPage);
  const filteredSubmissions = submissions.filter((submission) => {
    const matchesCourse = submissionCourseFilter === 'all' || submission.courseId === submissionCourseFilter;
    const matchesCohort = submissionCohortFilter === 'all' || submission.cohort === submissionCohortFilter;
    const matchesStatus = submissionStatusFilter === 'all' || submission.status === submissionStatusFilter;
    const matchesTiming = submissionTimingFilter === 'all'
      || (submissionTimingFilter === 'on-time' ? submission.onTime : !submission.onTime);
    const matchesDate = !submissionDateFilter
      || submission.submittedAt.toLocaleDateString('en-CA') === submissionDateFilter;
    return matchesCourse && matchesCohort && matchesStatus && matchesTiming && matchesDate;
  });
  const submissionGroups = filteredSubmissions.reduce((groups, submission) => {
    const courseId = submission.courseId || 'unassigned';
    let group = groups.find((item) => item.courseId === courseId);
    if (!group) {
      group = { courseId, submissions: [] };
      groups.push(group);
    }
    group.submissions.push(submission);
    return groups;
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('user_data');
    localStorage.removeItem('token');
    navigate('/login');
  };

  const markReviewed = (submissionId) => {
    const score = selectedSubmission.score === '' ? '' : Number(selectedSubmission.score);
    if (score !== '' && (!Number.isFinite(score) || score < 0 || score > 100)) {
      setSelectedSubmission((current) => ({ ...current, gradeError: 'Score must be between 0 and 100.' }));
      return;
    }
    const rubricScores = selectedSubmission.rubricScores || [];
    const invalidRubricScore = rubricScores.some((rubricScore) => {
      if (rubricScore.levelKey) {
        const criterion = (selectedSubmission.rubricCriteria || []).find((item) => item.id === rubricScore.criterionId);
        return !criterion?.performanceLevels?.some((level) => level.key === rubricScore.levelKey);
      }
      if (rubricScore.score === '') return false;
      const criterion = (selectedSubmission.rubricCriteria || []).find((item) => item.id === rubricScore.criterionId);
      return !criterion
        || !Number.isInteger(Number(rubricScore.score))
        || Number(rubricScore.score) < 0
        || Number(rubricScore.score) > criterion.maxScore;
    });
    if (invalidRubricScore) {
      setSelectedSubmission((current) => ({ ...current, gradeError: 'Each rubric score must be a whole number within its criterion maximum.' }));
      return;
    }
    if (selectedSubmission.serverId && selectedCourse?.catalogId) {
      learningApi.patch(
        `/api/learning/courses/${encodeURIComponent(selectedCourse.catalogId)}/submissions/${encodeURIComponent(selectedSubmission.serverId)}`,
        {
          ...(score === '' ? {} : { grade: score }),
          feedback: selectedSubmission.feedback || '',
          status: 'graded',
          rubricScores: rubricScores
            .filter((rubricScore) => rubricScore.levelKey || rubricScore.score !== '')
            .map((rubricScore) => rubricScore.levelKey
              ? { criterionId: rubricScore.criterionId, levelKey: rubricScore.levelKey }
              : { criterionId: rubricScore.criterionId, score: Number(rubricScore.score) }),
        },
      )
        .then(({ data }) => {
          setCourseActivityResponses((current) => {
            const responses = current[selectedCourse.catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
            return {
              ...current,
              [selectedCourse.catalogId]: {
                ...responses,
                submissions: responses.submissions.map((submission) => (
                  submission.id === data.submission.id ? data.submission : submission
                )),
              },
            };
          });
          setSelectedSubmission(null);
          setCourseActivityResponsesError('');
        })
        .catch((error) => {
          console.error('Could not save assignment grade and feedback.', error);
          setSelectedSubmission((current) => ({
            ...current,
            gradeError: getLearningApiError(error, 'Grade and feedback could not be saved.'),
          }));
        });
      return;
    }
    setSubmissions((current) => current.map((submission) => (
      submission.id === submissionId
        ? { ...submission, status: 'Reviewed', score, feedback: selectedSubmission.feedback, rubricScores }
        : submission
    )));
    setSelectedSubmission(null);
  };

  const createCourse = (event) => {
    event.preventDefault();
    const title = newCourseTitle.trim();
    if (!isAcademyCourse(title)) {
      setCourseSaveError('Choose one of the available platform courses.');
      return;
    }
    const initials = title.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
    setCourses((current) => [{
      id: `course-${Date.now()}`,
      title,
      category: newCourseCategory.trim() || 'Professional course',
      grade: null,
      learningArea: '',
      learners: 0,
      completion: 0,
      lessons: 0,
      color: 'violet',
      initials,
      updated: 'Created just now',
      status: 'draft',
      visibility: 'Private',
      drip: 'Open access',
      enrollmentLimit: '',
      units: [],
    }, ...current]);
    setNewCourseTitle('');
    setNewCourseCategory('');
    setCourseSaveError('');
    setCourseStatusFilter('all');
    setCoursePage(1);
  };

  const deleteDraftCourse = async (course) => {
    if (course.status !== 'draft') return;
    if (!window.confirm(`Delete the draft "${course.title}"? This cannot be undone.`)) return;

    setCourseSaveError('');
    try {
      if (course.catalogId && localStorage.getItem('jwt_token')) {
        await learningApi.delete(`/api/learning/courses/${encodeURIComponent(course.catalogId)}`);
      }
      setCourses((current) => current.filter((item) => item.id !== course.id));
      if (selectedCourseId === course.id) {
        setSelectedCourseId(null);
        setActiveCourseTab('overview');
        setActiveNav('My courses');
      }
    } catch (error) {
      console.error('Could not delete instructor course draft.', error);
      setCourseSaveError(getLearningApiError(error, 'Draft could not be deleted.'));
    }
  };

  const openCourseManagement = (courseId) => {
    setSelectedCourseId(courseId);
    setStudentPreviewCourseId(null);
    setActiveCourseTab('overview');
    setContentCourse(courseId);
    setAssessmentCourse(courseId);
    setSessionCourse(courseId);
    setAnnouncementCourse(courseId);
    setActivityOutcomeIds([]);
    setActivityRubricCriteria([]);
    setActiveNav('My courses');
  };

  const toggleStudentPreview = () => {
    if (!selectedCourse || !studentPreviewStorageKeys) return;

    const nextActive = !isStudentPreviewActive;
    setStudentPreviewActive(nextActive);
    setStudentPreviewCourseId(selectedCourse.id);
    setStudentPreviewError('');
    if (nextActive) setActiveCourseTab('activities');

    try {
      localStorage.setItem(studentPreviewStorageKeys.active, String(nextActive));
    } catch (error) {
      console.error('Could not save student preview state to browser storage.', error);
      setStudentPreviewError('Student preview is active for this visit, but its state could not be saved in this browser.');
    }
  };

  const updateStudentPreviewData = (activityId, changes) => {
    if (!studentPreviewStorageKeys) return;
    const id = String(activityId);
    const updatedData = {
      ...studentPreviewData,
      [id]: {
        ...(studentPreviewData[id] || {}),
        ...changes,
        updatedAt: new Date().toISOString(),
      },
    };
    setStudentPreviewData(updatedData);
    try {
      localStorage.setItem(studentPreviewStorageKeys.data, JSON.stringify(updatedData));
      setStudentPreviewError('');
    } catch (error) {
      console.error('Could not save student preview activity to browser storage.', error);
      setStudentPreviewError('Preview activity could not be saved in this browser.');
    }
  };

  const clearStudentPreviewData = () => {
    if (!studentPreviewStorageKeys) return;
    try {
      localStorage.removeItem(studentPreviewStorageKeys.data);
      setStudentPreviewData({});
      setStudentPreviewError('');
    } catch (error) {
      console.error('Could not clear student preview activity from browser storage.', error);
      setStudentPreviewError('Preview test data could not be cleared from this browser.');
    }
  };

  const updateCourse = (courseId, changes) => {
    setCourses((current) => current.map((course) => (
      course.id === courseId ? { ...course, ...changes } : course
    )));
  };

  const removeOutcomeLinks = (courseId, outcomeId) => {
    setCourseActivities((current) => ({
      ...current,
      [courseId]: (Array.isArray(current[courseId]) ? current[courseId] : []).map((activity) => ({
        ...activity,
        learningOutcomeIds: (activity.learningOutcomeIds || []).filter((id) => id !== outcomeId),
      })),
    }));
    setActivityOutcomeIds((current) => current.filter((id) => id !== outcomeId));
  };

  const addModule = (event, courseId, unitIndex) => {
    event.preventDefault();
    const form = event.currentTarget;
    const title = new FormData(form).get('moduleTitle')?.toString().trim();
    if (!title) return;
    setCourses((current) => current.map((course) => (
      course.id === courseId
        ? {
          ...course,
          units: course.units.map((unit, index) => (
            index === unitIndex
              ? { ...unit, modules: [...unit.modules, { title, prerequisite: 'None', topics: [] }] }
              : unit
          )),
        }
        : course
    )));
    form.reset();
  };

  const addUnit = (event, courseId) => {
    event.preventDefault();
    const form = event.currentTarget;
    const title = new FormData(form).get('unitTitle')?.toString().trim();
    if (!title) return;
    setCourses((current) => current.map((course) => (
      course.id === courseId
        ? {
          ...course,
          units: [...(course.units || []), {
            title,
            term: null,
            strand: '',
            subStrand: '',
            specificLearningOutcomes: [],
            suggestedLearningExperiences: [],
            keyInquiryQuestions: [],
            modules: [],
          }],
        }
        : course
    )));
    form.reset();
  };

  const addTopic = (event, courseId, unitIndex, moduleIndex) => {
    event.preventDefault();
    const form = event.currentTarget;
    const title = new FormData(form).get('topicTitle')?.toString().trim();
    if (!title) return;
    setCourses((current) => current.map((course) => (
      course.id === courseId
        ? {
          ...course,
          units: course.units.map((unit, index) => (index === unitIndex
            ? {
              ...unit,
              modules: unit.modules.map((module, itemIndex) => (
                itemIndex === moduleIndex
                  ? { ...module, topics: [...module.topics, { title, type: 'lesson', content: '', contentUrl: '', downloadable: false }] }
                  : module
              )),
            }
            : unit)),
        }
        : course
    )));
    form.reset();
  };

  const uploadContent = (event, courseId = contentCourse) => {
    event.preventDefault();
    const files = Array.from(event.currentTarget.elements.contentFiles.files || []);
    if (!files.length) {
      setContentMessage('Choose one or more files to add to this course.');
      return;
    }
    setContentItems((current) => [
      ...files.map((file, index) => ({
        id: `${file.name}-${file.lastModified}-${index}`,
        name: file.name,
        size: file.size,
        courseId,
        kind: contentKind,
      })),
      ...current,
    ]);
    setContentMessage(`${files.length} file${files.length === 1 ? '' : 's'} added to this local dashboard view.`);
    event.currentTarget.elements.contentFiles.value = '';
  };

  const createAssessment = (event) => {
    event.preventDefault();
    const title = assessmentTitle.trim();
    if (!title) {
      setAssessmentMessage('Enter a title before creating an assessment.');
      return;
    }
    setAssessments((current) => [{
      id: Date.now(),
      title,
      courseId: assessmentCourse,
      type: assessmentType,
      timeLimit: assessmentType === 'Timed exam' ? Number(assessmentTimeLimit) : null,
    }, ...current]);
    setAssessmentTitle('');
    setAssessmentMessage('Assessment draft added below. It has not been published to learners.');
  };

  const createLiveSession = (event, courseId = sessionCourse) => {
    event.preventDefault();
    if (!sessionTitle.trim() || !sessionTime) {
      setSessionMessage('Add a session title and date/time to create a schedule draft.');
      return;
    }
    if (new Date(sessionTime) <= new Date()) {
      setSessionMessage('Choose a future date and time for this session.');
      return;
    }
    if (sessionLink.trim()) {
      try {
        const meetingUrl = new URL(sessionLink.trim());
        if (!['http:', 'https:'].includes(meetingUrl.protocol)) throw new Error('Invalid protocol');
      } catch {
        setSessionMessage('Enter a valid Zoom or Google Meet web link, or leave the link blank.');
        return;
      }
    }
    setLiveSessions((current) => [{
      id: Date.now(),
      title: sessionTitle.trim(),
      courseId,
      time: sessionTime,
      link: sessionLink.trim(),
      platform: sessionPlatform,
    }, ...current]);
    setSessionTitle('');
    setSessionTime('');
    setSessionLink('');
    setSessionMessage('Session draft added locally. No invitations or live stream were configured.');
  };

  const toggleAttendance = (email) => {
    setAttendance((current) => current.map((record) => (
      record.email === email ? { ...record, status: record.status === 'Present' ? 'Absent' : 'Present' } : record
    )));
  };

  const markCourseAttendance = (courseId, learnerEmail, dateKey, learnerRecord) => {
    const learnerRecords = courseAttendance[courseId]?.[learnerEmail] || {};
    const nextStatus = learnerRecords[dateKey] === 'Present' ? 'Absent' : 'Present';
    setCourseAttendance((current) => ({
      ...current,
      [courseId]: {
        ...(current[courseId] || {}),
        [learnerEmail]: {
          ...(current[courseId]?.[learnerEmail] || {}),
          [dateKey]: nextStatus,
        },
      },
    }));

    const course = selectedCourse?.id === courseId ? selectedCourse : courses.find((item) => item.id === courseId);
    const learner = learnerRecord || selectedCourseLearners.find((item) => item.email === learnerEmail);
    if (course?.catalogId && learner?.studentId) {
      learningApi.put(`/api/learning/courses/${encodeURIComponent(course.catalogId)}/attendance`, {
        studentId: learner.studentId,
        date: dateKey,
        status: nextStatus,
      }).then(() => setCourseAttendanceServerError(''))
        .catch((error) => {
          console.error('Could not save attendance to the server.', error);
          setCourseAttendanceServerError(getLearningApiError(error, 'Attendance could not be saved to the server.'));
        });
    } else if (course?.catalogId && learner) {
      setCourseAttendanceServerError('This learner does not have a live enrollment record. Attendance was saved locally only.');
    } else {
      setCourseAttendanceServerError('');
    }
  };

  const addLearnerCohort = () => {
    const lastCohortLetter = selectedLearnerCourseCohorts.reduce((lastLetter, cohort) => {
      const match = /^Cohort ([A-Z])$/.exec(cohort);
      return match ? Math.max(lastLetter, match[1].charCodeAt(0)) : lastLetter;
    }, 64);
    const cohortName = lastCohortLetter < 90
      ? `Cohort ${String.fromCharCode(lastCohortLetter + 1)}`
      : `Cohort ${selectedLearnerCourseCohorts.length + 1}`;
    setLearnerCohortsByCourse((current) => ({
      ...current,
      [selectedLearnerCourse.id]: [...(current[selectedLearnerCourse.id] || []), cohortName],
    }));
  };

  const createCourseActivity = (event, courseId) => {
    event.preventDefault();
    const title = activityTitle.trim();
    const instructions = activityInstructions.trim();
    if (!title || !instructions) {
      setActivityMessage('Add a title and instructions before saving this activity.');
      return;
    }
    const quizQuestions = activityType === 'Quiz'
      ? activityQuizQuestions.map((question) => ({
        ...question,
        prompt: question.prompt.trim(),
        options: question.options.map((option) => ({ ...option, text: option.text.trim() })),
      }))
      : [];
    if (activityType === 'Quiz' && (
      !quizQuestions.length
      || quizQuestions.some((question) => (
        !question.prompt
        || question.options.length < 2
        || question.options.some((option) => !option.text)
        || question.options.filter((option) => option.isCorrect).length !== 1
      ))
    )) {
      setActivityMessage('Complete each quiz question, provide all answer choices, and mark exactly one correct answer per question.');
      return;
    }
    const newActivity = {
      id: Date.now(),
      type: activityType,
      title,
      instructions,
      dueDate: activityDueDate,
      learningOutcomeIds: activityOutcomeIds,
      evidenceTypes: activityEvidenceTypes,
      rubricCriteria: ['Assignment', 'Practical Task'].includes(activityType) ? activityRubricCriteria : [],
      quizQuestions,
      status: 'Draft',
      updatedAt: new Date().toISOString(),
    };
    setCourseActivities((current) => ({
      ...current,
      [courseId]: [newActivity, ...(Array.isArray(current[courseId]) ? current[courseId] : [])],
    }));
    setActivityTitle('');
    setActivityInstructions('');
    setActivityDueDate('');
    setActivityOutcomeIds([]);
    setActivityEvidenceTypes([]);
    setActivityRubricCriteria([]);
    setActivityQuizQuestions(activityType === 'Quiz' ? [createBlankQuizQuestion()] : []);
    setActivityMessage('Activity saved as a draft. Publish it when learners should see it.');
  };

  const updateCourseActivity = (courseId, activityId, changes) => {
    setCourseActivities((current) => ({
      ...current,
      [courseId]: (Array.isArray(current[courseId]) ? current[courseId] : []).map((activity) => (
        activity.id === activityId
          ? { ...activity, ...changes, updatedAt: new Date().toISOString() }
          : activity
      )),
    }));
  };

  const toggleCourseActivityPublished = (courseId, activity) => {
    const nextStatus = activity.status === 'Published' ? 'Draft' : 'Published';
    if (
      nextStatus === 'Published'
      && activity.type === 'Quiz'
      && (!activity.quizQuestions?.length || activity.quizQuestions.some((question) => (
        !question.prompt?.trim()
        || question.options?.length < 2
        || question.options.some((option) => !option.text?.trim())
        || question.options.filter((option) => option.isCorrect).length !== 1
      )))
    ) {
      setActivityMessage('Add complete quiz questions and mark one correct answer per question before publishing.');
      return;
    }
    updateCourseActivity(courseId, activity.id, { status: nextStatus });
  };

  const moderateDiscussion = (discussionId, action) => {
    const persistedDiscussion = selectedCourse?.catalogId
      ? selectedCourseDiscussions.find((discussion) => discussion.serverId === discussionId)
      : null;
    if (persistedDiscussion) {
      const status = action === 'resolve' ? 'resolved' : action === 'reopen' ? 'visible' : 'hidden';
      learningApi.patch(
        `/api/learning/courses/${encodeURIComponent(selectedCourse.catalogId)}/discussions/${encodeURIComponent(discussionId)}`,
        { status },
      )
        .then(({ data }) => {
          setCourseActivityResponses((current) => {
            const responses = current[selectedCourse.catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
            return {
              ...current,
              [selectedCourse.catalogId]: {
                ...responses,
                discussionPosts: responses.discussionPosts.map((post) => (
                  post.id === data.discussionPost.id ? data.discussionPost : post
                )),
              },
            };
          });
          setCourseActivityResponsesError('');
        })
        .catch((error) => {
          console.error('Could not moderate course discussion post.', error);
          setCourseActivityResponsesError(getLearningApiError(error, 'Discussion post could not be updated.'));
        });
      return;
    }
    setDiscussions((current) => current.map((discussion) => (
      discussion.id === discussionId
        ? {
          ...discussion,
          status: action === 'flag'
            ? discussion.status
            : action === 'approve'
              ? 'Open'
              : action === 'resolve'
                ? 'Resolved'
                : discussion.status === 'Resolved' ? 'Open' : 'Resolved',
          flagged: action === 'flag' ? !discussion.flagged : discussion.flagged,
        }
        : discussion
    )));
  };

  const replyToCourseDiscussion = async (event, discussion) => {
    event.preventDefault();
    const message = (discussionReplyMessage[discussion.id] || '').trim();
    if (!selectedCourse?.catalogId || !discussion.activityId || !message) return;
    try {
      const { data } = await learningApi.post(
        `/api/learning/courses/${encodeURIComponent(selectedCourse.catalogId)}/activities/${encodeURIComponent(discussion.activityId)}/discussions`,
        { message, parentPostId: discussion.parentPostId || discussion.id },
      );
      setCourseActivityResponses((current) => {
        const responses = current[selectedCourse.catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
        return {
          ...current,
          [selectedCourse.catalogId]: {
            ...responses,
            discussionPosts: [...responses.discussionPosts, data.discussionPost],
          },
        };
      });
      setDiscussionReplyMessage((current) => ({ ...current, [discussion.id]: '' }));
      setCourseActivityResponsesError('');
    } catch (error) {
      console.error('Could not reply to course discussion.', error);
      setCourseActivityResponsesError(getLearningApiError(error, 'Discussion reply could not be posted.'));
    }
  };

  const saveInstructorSettings = (event) => {
    event.preventDefault();
    const updatedSettings = { bio: instructorBio.trim(), brandColor, notificationPreferences };
    try {
      localStorage.setItem('instructor_dashboard_settings', JSON.stringify(updatedSettings));
      setProfileSettings(updatedSettings);
      setSettingsMessage('Preferences saved in this browser. Public profile and notifications are not synced to the server.');
    } catch (error) {
      console.error('Could not save instructor dashboard settings.', error);
      setSettingsMessage('Could not save preferences in this browser. Check available storage and try again.');
    }
  };

  const toggleAnnouncementChannel = (channel) => {
    setAnnouncementChannels((current) => (
      current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel]
    ));
  };

  const visibleWhen = (...sections) => sections.includes(activeSection) ? undefined : { display: 'none' };
  const sectionTitles = {
    overview: 'Overview',
    'my-courses': 'My courses',
    'content-library': 'Content upload',
    assignments: 'Assignments',
    'assessment-builder': 'Assessment builder',
    'grading-hub': 'Grading & feedback',
    learners: 'Learners',
    'progress-attendance': 'Progress & attendance',
    schedule: 'Class schedule',
    'live-discussions': 'Live classes & discussions',
    announcements: 'Announcements',
    'financial-overview': 'Revenue & payouts',
    'instructor-settings': 'Instructor settings',
  };
  const handleSectionNavigation = (event) => {
    const link = event.target.closest('a[href^="#"]');
    const target = link?.getAttribute('href')?.slice(1);
    if (!target || !sectionTitles[target]) return;

    event.preventDefault();
    setActiveSection(target);
    setSelectedCourseId(null);
    if (target === 'learners') {
      setSelectedLearnerCourseId(null);
      setSelectedLearnerCohort(null);
      setLearnerTab('students');
    }
    if (cohortParam) navigate('/instructor/dashboard');
    if (target === 'instructor-settings') {
      setActiveNav('Settings');
    } else if (['overview', 'my-courses', 'assignments', 'learners', 'schedule'].includes(target)) {
      setActiveNav(sectionTitles[target]);
    } else if (['content-library'].includes(target)) {
      setActiveNav('My courses');
    } else if (['assessment-builder', 'grading-hub'].includes(target)) {
      setActiveNav('Assignments');
    } else if (target === 'progress-attendance') {
      setActiveNav('Learners');
    } else if (target === 'live-discussions') {
      setActiveNav('Class schedule');
    } else if (target === 'announcements') {
      setActiveNav('Announcements');
    } else if (target === 'financial-overview') {
      setActiveNav('Settings');
    }
  };

  const postAnnouncement = (event, courseId = announcementCourse) => {
    event.preventDefault();
    const title = announcement.trim();
    if (!title || !announcementChannels.length) {
      setAnnouncementMessage('Enter a message and choose at least one delivery channel.');
      return;
    }
    const scheduledAt = announcementSchedule ? new Date(announcementSchedule) : null;
    if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
      setAnnouncementMessage('Choose a valid send date and time.');
      return;
    }
    if (scheduledAt && scheduledAt <= new Date()) {
      setAnnouncementMessage('Choose a future send date and time, or clear the schedule to save a draft.');
      return;
    }
    const course = courseId === 'all' ? null : courses.find((item) => item.id === courseId);
    const audience = [course?.title || 'All courses', announcementCohort === 'all' ? 'All cohorts' : announcementCohort].join(' · ');
    const status = scheduledAt && scheduledAt > new Date() ? 'Scheduled locally' : 'Draft · not sent';
    const time = scheduledAt && scheduledAt > new Date()
      ? `Scheduled for ${scheduledAt.toLocaleString()}`
      : 'Created just now';
    setAnnouncements((current) => [{
      id: Date.now(),
      title,
      time,
      audience,
      status,
      channels: announcementChannels,
    }, ...current]);
    setAnnouncement('');
    setAnnouncementSchedule('');
    setAnnouncementMessage('Saved locally. System, email, and push delivery are not connected.');
    setShowAnnouncementForm(false);
  };

  const renderCohortLearner = (learner) => {
    const attendanceStatus = attendance.find((record) => record.email === learner.email)?.status || 'Present';
    return (
      <div className="instructor-grade-learner" key={learner.email}>
        <div className="instructor-grade-learner-info">
          <span className={`instructor-learner-avatar avatar-${learner.color}`}>{learner.initials}</span>
          <span><strong>{learner.name}</strong><small>{learner.email}</small><small>{learner.course}</small></span>
        </div>
        <div className="instructor-grade-learner-progress">
          <span>Course progress <strong>{learner.progress}%</strong></span>
          <div className="instructor-progress-track"><span style={{ width: `${learner.progress}%` }} /></div>
        </div>
        <button
          type="button"
          className="submission-action"
          onClick={() => toggleAttendance(learner.email)}
          aria-label={`Mark ${learner.name} ${attendanceStatus === 'Present' ? 'absent' : 'present'}`}
        >
          {attendanceStatus}
        </button>
      </div>
    );
  };

  return (
    <div className="instructor-dashboard" id="overview" onClick={handleSectionNavigation} style={{ '--instructor-primary': brandColor }}>
      <aside className="instructor-sidebar">
        <a className="instructor-brand" href="#overview" onClick={() => setActiveNav('Overview')} aria-label="AReL Campus home">
          <img className="instructor-brand-mark" src="/apple-touch-icon.png" alt="" />
          <span>AReL<span className="instructor-brand-accent"> Campus</span></span>
        </a>
        <div className="instructor-workspace">
          <span className="instructor-workspace-icon">T</span>
          <span className="instructor-workspace-copy"><strong>AReL Campus</strong><small>Instructor workspace</small></span>
        </div>
        <span className="instructor-sidebar-label">TEACHING</span>
        <nav className="instructor-nav" aria-label="Instructor dashboard sections">
          {navigation.map((item) => (
            <a
              className={`instructor-nav-link${activeNav === item.label ? ' is-active' : ''}`}
              href={`#${item.target}`}
              key={item.label}
              onClick={() => setActiveNav(item.label)}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.count && <span className="instructor-nav-count">{pendingCount}</span>}
            </a>
          ))}
        </nav>
        <span className="instructor-sidebar-label instructor-manage-label">COMMUNITY</span>
        <a className={`instructor-nav-link${activeNav === 'Announcements' ? ' is-active' : ''}`} href="#announcements" onClick={() => setActiveNav('Announcements')}>
          <Icon name="send" size={18} /><span>Announcements</span>
        </a>

        <div className="instructor-help">
          <span className="instructor-help-icon"><Icon name="spark" size={16} /></span>
          <strong>Here to help</strong>
          <p>Need support with your course or class? Our team is one message away.</p>
          <a href="mailto:support@arelcampus.com">Contact support <Icon name="arrow" size={13} /></a>
        </div>
        <button className="instructor-logout" type="button" onClick={handleLogout}>
          <Icon name="logout" size={18} /><span>Sign out</span>
        </button>
      </aside>
      <FloatingChatBot courseCount={courses.length} />

      <main className="instructor-main">
        <header className="instructor-topbar">
          <div className="instructor-mobile-brand"><img className="instructor-brand-mark" src="/apple-touch-icon.png" alt="" /><strong>AReL<span className="instructor-brand-accent"> Campus</span></strong></div>
          <div className="instructor-breadcrumb"><span>Teaching workspace</span><span className="breadcrumb-divider">/</span><strong>{selectedCohort ? `${selectedCohort} students` : sectionTitles[activeSection]}</strong></div>
          <div className="instructor-top-actions">
            <span className="instructor-date">{currentDate}</span>
            <div className="instructor-notification-wrap">
              <button className={`instructor-icon-button${showNotifications ? ' is-active' : ''}`} type="button" aria-label="Notifications" aria-expanded={showNotifications} onClick={() => setShowNotifications((visible) => !visible)}>
                <Icon name="bell" size={19} /><span className="instructor-notification-dot" />
              </button>
              {showNotifications && (
                <div className="instructor-notifications">
                  <strong>Teaching updates</strong>
                  <p><span />{pendingCount} learner submissions need your review.</p>
                  <p><span />{openDiscussionCount} student questions are awaiting a response.</p>
                  <p><span />{nextSession ? `Next live session: ${nextSession.title} · ${nextSession.date.toLocaleString()}.` : 'No upcoming live sessions.'}</p>
                </div>
              )}
            </div>
            <ProfileEditor
              avatarClassName="instructor-profile-avatar"
              className="instructor-profile"
              copyClassName="instructor-profile-copy"
              onUpdated={setUser}
              roleLabel="Instructor"
              user={user}
            />
          </div>
        </header>

        <div className="instructor-content">
          <p className="instructor-data-note" role="note">Courses and analytics marked Demo are sample data for preview only. Replace them with school-approved, appropriately licensed curriculum resources before learners use this workspace.</p>
          {selectedCourse ? (
            <section className="course-workspace" aria-labelledby="course-workspace-title">
              <div className="course-workspace-heading">
                <div>
                  <p className="instructor-eyebrow">{selectedCourse.category} · COURSE MANAGEMENT</p>
                  <h1 id="course-workspace-title">{selectedCourse.title}</h1>
                  {selectedCourse.isDemo && <strong className="course-demo-label">DEMO DATA · Replace before assigning to learners</strong>}
                  <p>{selectedCourse.learners} learners · {selectedCourse.lessons} lessons · {selectedCourse.completion}% completion</p>
                </div>
                <div className="course-workspace-actions">
                  <button
                    type="button"
                    className={isStudentPreviewActive ? 'student-preview-toggle is-active' : 'student-preview-toggle'}
                    aria-pressed={isStudentPreviewActive}
                    onClick={toggleStudentPreview}
                  >
                    {isStudentPreviewActive ? 'Exit Student View' : 'Preview as Student'}
                  </button>
                  <button type="button" className="submission-action" onClick={() => {
                    setSelectedCourseId(null);
                    setActiveSection('my-courses');
                    setActiveNav('My courses');
                  }}>Back to my courses</button>
                </div>
              </div>
              {isStudentPreviewActive && (
                <div className="student-preview-banner" role="status">
                  <div><strong>Student Preview is ON</strong><span>Viewing this course as Preview Student. Test data stays separate from learner records and gradebooks.</span></div>
                  <div className="student-preview-actions">
                    <button type="button" onClick={clearStudentPreviewData}>Reset test data</button>
                    <button type="button" onClick={toggleStudentPreview}>Exit preview</button>
                  </div>
                </div>
              )}
              {studentPreviewError && <p className="course-storage-error" role="alert">{studentPreviewError}</p>}
              {isStudentPreviewActive ? (
                <div className="student-preview-content">
                  <section className="course-workspace-panel" aria-labelledby="student-preview-course-title">
                    <div className="course-workspace-panel-heading">
                      <div><p className="instructor-eyebrow">LEARNER VIEW · PREVIEW STUDENT</p><h2 id="student-preview-course-title">Welcome to {selectedCourse.title}</h2><p>Preview the course content and published activities as a learner.</p></div>
                      {selectedCourse.status !== 'published' && <span>Course is not published</span>}
                    </div>
                    <div className="student-preview-curriculum">
                      {(selectedCourse.units || []).map((unit, unitIndex) => (
                        <article className="student-preview-unit" key={`${unit.title}-${unitIndex}`}>
                          <h3>{unit.title}</h3>
                          {unit.modules.map((module, moduleIndex) => (
                            <div className="student-preview-module" key={`${module.title}-${moduleIndex}`}>
                              <strong>{module.title}</strong>
                              {module.topics.length > 0 && (
                                                <ul>{module.topics.map((topic, topicIndex) => <li key={`${topic.title}-${topicIndex}`}>{topic.title}</li>)}</ul>
                              )}
                            </div>
                          ))}
                        </article>
                      ))}
                      {!selectedCourse.units?.length && <p className="course-workspace-empty">There is no course content to preview yet.</p>}
                    </div>
                  </section>
                  <section className="course-workspace-panel" aria-labelledby="student-preview-activities-title">
                    <div className="course-workspace-panel-heading">
                      <div><h2 id="student-preview-activities-title">Activities</h2><p>Published assignments, practical tasks, quizzes, and discussions visible to learners</p></div>
                    </div>
                    {courseActivityServerError && <p className="course-storage-error" role="alert">{courseActivityServerError}</p>}
                    <div className="student-preview-activities">
                      {selectedCourseActivities.filter((activity) => activity.status === 'Published').map((activity) => {
                        const activityData = studentPreviewData[String(activity.id)] || {};
                        return (
                          <article className="student-preview-activity" key={activity.id}>
                            <span className={`course-activity-type activity-type-${activity.type.toLowerCase().replace(/\s+/g, '-')}`}>{activity.type}</span>
                            <h3>{activity.title}</h3>
                            <p>{activity.instructions}</p>
                            {activity.dueDate && <small>Due {new Date(`${activity.dueDate}T12:00:00`).toLocaleDateString()}</small>}
                            {(activity.type === 'Assignment' || activity.type === 'Practical Task') && (
                              <form onSubmit={(event) => {
                                event.preventDefault();
                                updateStudentPreviewData(activity.id, { assignmentSubmittedAt: new Date().toISOString() });
                              }}>
                                <label htmlFor={`preview-assignment-${activity.id}`}>{activity.type === 'Practical Task' ? 'Your reflection or evidence notes' : 'Your assignment response'}</label>
                              <textarea id={`preview-assignment-${activity.id}`} value={activityData.assignmentResponse || ''} onChange={(event) => updateStudentPreviewData(activity.id, { assignmentResponse: event.target.value })} rows="4" required />
                                <button className="student-preview-action" type="submit">{activity.type === 'Practical Task' ? 'Submit test evidence' : 'Submit test assignment'}</button>
                                {activityData.assignmentSubmittedAt && <p className="student-preview-feedback" role="status">Test submission saved locally; it was not sent to the gradebook.</p>}
                              </form>
                            )}
                            {activity.type === 'Quiz' && (
                              activity.quizQuestions?.length ? (
                                <form className="student-preview-interaction" onSubmit={(event) => {
                                  event.preventDefault();
                                  const questions = activity.quizQuestions;
                                  const answers = activityData.quizAnswers || {};
                                  if (questions.some((question) => !answers[question.id])) return;
                                  const correct = questions.filter((question) => (
                                    question.options.some((option) => option.id === answers[question.id] && option.isCorrect)
                                  )).length;
                                  updateStudentPreviewData(activity.id, {
                                    quizAttemptedAt: new Date().toISOString(),
                                    quizScore: Math.round((correct / questions.length) * 100),
                                  });
                                }}>
                                  {activity.quizQuestions.map((question) => (
                                    <fieldset className="quiz-question" key={question.id}>
                                      <legend>{question.prompt}</legend>
                                      {question.options.map((option) => (
                                        <label className="quiz-option" key={option.id}>
                                          <input
                                            type="radio"
                                            name={`preview-${activity.id}-${question.id}`}
                                            checked={activityData.quizAnswers?.[question.id] === option.id}
                                            onChange={() => updateStudentPreviewData(activity.id, {
                                              quizAnswers: { ...(activityData.quizAnswers || {}), [question.id]: option.id },
                                            })}
                                          />
                                          <span>{option.text}</span>
                                        </label>
                                      ))}
                                    </fieldset>
                                  ))}
                                  <button className="student-preview-action" type="submit" disabled={activity.quizQuestions.some((question) => !activityData.quizAnswers?.[question.id])}>Submit test quiz attempt</button>
                                  {activityData.quizAttemptedAt && <p className="student-preview-feedback" role="status">Test attempt scored {activityData.quizScore}%. It was saved only in this browser.</p>}
                                </form>
                              ) : (
                                <div className="student-preview-interaction">
                                  <p className="course-local-note">This quiz has no questions configured yet.</p>
                                </div>
                              )
                            )}
                            {activity.type === 'Discussion' && (
                              <form onSubmit={(event) => {
                                event.preventDefault();
                                updateStudentPreviewData(activity.id, { discussionPostedAt: new Date().toISOString() });
                              }}>
                                <label htmlFor={`preview-discussion-${activity.id}`}>Your discussion post</label>
                              <textarea id={`preview-discussion-${activity.id}`} value={activityData.discussionPost || ''} onChange={(event) => updateStudentPreviewData(activity.id, { discussionPost: event.target.value })} rows="3" required />
                                <button className="student-preview-action" type="submit">Post test reply</button>
                                {activityData.discussionPostedAt && <p className="student-preview-feedback" role="status">Test post saved locally; it is not visible to learners.</p>}
                              </form>
                            )}
                          </article>
                        );
                      })}
                      {!selectedCourseActivities.some((activity) => activity.status === 'Published') && <p className="course-workspace-empty">There are no published activities to preview.</p>}
                    </div>
                    <p className="course-local-note">Preview submissions, quiz attempts, and discussion posts are stored only for this instructor and course in this browser.</p>
                  </section>
                </div>
              ) : (
                <>
              <nav className="course-workspace-tabs" aria-label="Course management sections">
                {[
                  ['overview', 'Overview'],
                  ...(selectedCourse.isManagedByMe === false ? [] : [['curriculum', 'Content']]),
                  ['activities', 'Activities'],
                  ['classlist', 'Classlist'],
                  ['communication', 'Communication'],
                  ['analytics', 'Analytics & settings'],
                ].map(([tab, label]) => (
                  <button
                    type="button"
                    key={tab}
                    className={activeCourseTab === tab ? 'is-active' : ''}
                    aria-current={activeCourseTab === tab ? 'page' : undefined}
                    onClick={() => {
                      setActiveCourseTab(tab);
                      if (tab === 'curriculum') setContentCourse(selectedCourse.id);
                      if (tab === 'communication') setSessionCourse(selectedCourse.id);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              {courseServerError && <p className="course-storage-error" role="alert">{courseServerError}</p>}

              {activeCourseTab === 'overview' && (
                <div className="course-workspace-content">
                  <section className="course-overview-summary" aria-label="Course summary">
                    <article><span>Course status</span><strong className={`course-status status-${selectedCourse.status}`}>{selectedCourse.status}</strong></article>
                    <article><span>Enrolled learners</span><strong>{selectedCourse.learners}</strong></article>
                    <article><span>Course completion</span><strong>{selectedCourse.completion}%</strong><div className="instructor-progress-track"><span style={{ width: `${selectedCourse.completion}%` }} /></div></article>
                    <article><span>Curriculum</span><strong>{selectedCourse.units?.length || 0} units · {selectedCourse.lessons} lessons</strong></article>
                  </section>
                  <section className="course-workspace-panel" aria-labelledby="course-priorities-title">
                    <div className="course-workspace-panel-heading">
                      <div><h2 id="course-priorities-title">Needs your attention</h2><p>Urgent teaching tasks for this course</p></div>
                      <span>{selectedCourseSubmissionsToGrade.length + selectedCourseAtRisk.length + selectedCourseDiscussions.filter((discussion) => discussion.status !== 'Resolved').length} priorities</span>
                    </div>
                    <div className="course-priority-list">
                      <button type="button" onClick={() => setActiveCourseTab('classlist')}>
                        <span><strong>{selectedCourseSubmissionsToGrade.length} submissions to grade</strong><small>Review learner work and return feedback</small></span><Icon name="arrow" size={15} />
                      </button>
                      <button type="button" onClick={() => setActiveCourseTab('classlist')}>
                        <span><strong>{selectedCourseAtRisk.length} learner{selectedCourseAtRisk.length === 1 ? '' : 's'} may need support</strong><small>Check inactivity, quiz attempts, and overdue work</small></span><Icon name="arrow" size={15} />
                      </button>
                      <button type="button" onClick={() => setActiveCourseTab('communication')}>
                        <span><strong>{selectedCourseDiscussions.filter((discussion) => discussion.status !== 'Resolved').length} open question{selectedCourseDiscussions.filter((discussion) => discussion.status !== 'Resolved').length === 1 ? '' : 's'}</strong><small>Respond to learner questions and moderate threads</small></span><Icon name="arrow" size={15} />
                      </button>
                      <button type="button" onClick={() => setActiveCourseTab('communication')}>
                        <span><strong>{selectedCourseSessions[0]?.title || 'No upcoming live session'}</strong><small>{selectedCourseSessions[0] ? selectedCourseSessions[0].date.toLocaleString() : 'Schedule a session for this course'}</small></span><Icon name="arrow" size={15} />
                      </button>
                    </div>
                  </section>
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Teaching shortcuts</h2><p>Jump directly into the work for this course</p></div></div>
                    <div className="course-shortcut-list">
                      <button type="button" onClick={() => setActiveCourseTab('curriculum')}><Icon name="book" size={16} /> Organize course content</button>
                      <button type="button" onClick={() => setActiveCourseTab('classlist')}><Icon name="users" size={16} /> Open classlist &amp; gradebook</button>
                      <button type="button" onClick={() => setActiveCourseTab('communication')}><Icon name="send" size={16} /> Message learners or schedule class</button>
                      <button type="button" onClick={() => setActiveCourseTab('analytics')}><Icon name="arrowUp" size={16} /> View analytics &amp; settings</button>
                    </div>
                  </section>
                  <p className="course-local-note">Course activity and learner records are sample dashboard data. Changes to curriculum and course settings are stored in this browser.</p>
                </div>
              )}

              {activeCourseTab === 'curriculum' && (
                <div className="course-workspace-content">
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Curriculum &amp; materials</h2><p>Organize modules, units, and topics learners see in this course</p></div></div>
                    <CourseCurriculumEditor
                      course={selectedCourse}
                      classrooms={assignedClassrooms}
                      classroomError={classroomLoadError}
                      updateCourse={updateCourse}
                      addModule={addModule}
                      addUnit={addUnit}
                      addTopic={addTopic}
                      removeOutcomeLinks={removeOutcomeLinks}
                    />
                  </section>
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Upload course material</h2><p>Add notes, videos, slides, or other resources</p></div></div>
                    <form className="course-material-upload" onSubmit={(event) => uploadContent(event, selectedCourse.id)}>
                      <label>Resource type
                        <select value={contentKind} onChange={(event) => setContentKind(event.target.value)}>
                          <option>Video lecture</option><option>Lesson notes</option><option>Slide deck</option><option>PDF</option><option>Interactive resource</option>
                        </select>
                      </label>
                      <label>Select course files
                        <input name="contentFiles" type="file" multiple accept="video/*,.pdf,.doc,.docx,.ppt,.pptx,.txt,.html,.zip" />
                      </label>
                      <button className="submission-mark-reviewed" type="submit">Add materials</button>
                      {contentMessage && <p role="status">{contentMessage}</p>}
                    </form>
                    <div className="course-material-list">
                      {contentItems.filter((item) => item.courseId === selectedCourse.id).map((item) => (
                        <div key={item.id}><strong>{item.name}</strong><small>{item.kind} · {Math.max(1, Math.round(item.size / 1024))} KB · Local only</small></div>
                      ))}
                      {!contentItems.some((item) => item.courseId === selectedCourse.id) && <p className="course-workspace-empty">No materials added in this dashboard session.</p>}
                    </div>
                    <p className="course-local-note">Files are listed for this page session only; server upload and learner publishing are not connected.</p>
                  </section>
                </div>
              )}

              {activeCourseTab === 'activities' && (
                <div className="course-workspace-content">
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading">
                      <div><h2>Create a course activity</h2><p>Add an assessment, practical task, or discussion prompt for this course</p></div>
                    </div>
                    <form className="course-activity-form" onSubmit={(event) => createCourseActivity(event, selectedCourse.id)}>
                      <label>Activity type
                        <select value={activityType} onChange={(event) => {
                          const type = event.target.value;
                          setActivityType(type);
                          if (type === 'Quiz' && !activityQuizQuestions.length) setActivityQuizQuestions([createBlankQuizQuestion()]);
                        }}>
                          <option>Quiz</option><option>Assignment</option><option>Practical Task</option><option>Discussion</option>
                        </select>
                      </label>
                      <label>Title
                        <input value={activityTitle} onChange={(event) => setActivityTitle(event.target.value)} placeholder={`e.g. ${activityType} for unit 1`} required />
                      </label>
                      <label>Instructions
                        <textarea rows="4" value={activityInstructions} onChange={(event) => setActivityInstructions(event.target.value)} placeholder="Describe what learners should do..." required />
                      </label>
                      <LearningOutcomePicker
                        outcomes={selectedCourseOutcomes}
                        selectedIds={activityOutcomeIds}
                        onChange={setActivityOutcomeIds}
                        label="Learning outcomes evidenced by this activity"
                      />
                      <label>Evidence learners may submit
                        <select
                          multiple
                          value={activityEvidenceTypes}
                          onChange={(event) => setActivityEvidenceTypes([...event.target.selectedOptions].map((option) => option.value))}
                        >
                          {evidenceTypeOptions.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                        </select>
                      </label>
                      {['Assignment', 'Practical Task'].includes(activityType) && (
                        <RubricCriteriaEditor criteria={activityRubricCriteria} performanceLevels={selectedSchoolCompetencyLevels} onChange={setActivityRubricCriteria} />
                      )}
                      <label>Due date (optional)
                        <input type="date" value={activityDueDate} onChange={(event) => setActivityDueDate(event.target.value)} />
                      </label>
                      {activityType === 'Quiz' && (
                        <div className="activity-quiz-editor">
                          <strong>Quiz questions</strong>
                          {activityQuizQuestions.map((question, questionIndex) => (
                            <fieldset key={question.id}>
                              <legend>Question {questionIndex + 1}</legend>
                              <label>Question prompt
                                <textarea rows="2" value={question.prompt} onChange={(event) => setActivityQuizQuestions((current) => current.map((item) => (
                                  item.id === question.id ? { ...item, prompt: event.target.value } : item
                                )))} required />
                              </label>
                              {question.options.map((option, optionIndex) => (
                                <label className="activity-quiz-option-editor" key={option.id}>
                                  <input
                                    type="radio"
                                    name={`correct-${question.id}`}
                                    checked={option.isCorrect}
                                    onChange={() => setActivityQuizQuestions((current) => current.map((item) => (
                                      item.id === question.id
                                        ? { ...item, options: item.options.map((choice, index) => ({ ...choice, isCorrect: index === optionIndex })) }
                                        : item
                                    )))}
                                  />
                                  <span>Correct</span>
                                  <input
                                    aria-label={`Answer option ${optionIndex + 1} for question ${questionIndex + 1}`}
                                    value={option.text}
                                    onChange={(event) => setActivityQuizQuestions((current) => current.map((item) => (
                                      item.id === question.id
                                        ? { ...item, options: item.options.map((choice, index) => index === optionIndex ? { ...choice, text: event.target.value } : choice) }
                                        : item
                                    )))}
                                    placeholder={`Answer option ${optionIndex + 1}`}
                                    required
                                  />
                                </label>
                              ))}
                              <button type="button" className="text-link" disabled={activityQuizQuestions.length === 1} onClick={() => setActivityQuizQuestions((current) => current.filter((item) => item.id !== question.id))}>Remove question</button>
                            </fieldset>
                          ))}
                          <button type="button" className="text-link" onClick={() => setActivityQuizQuestions((current) => [...current, createBlankQuizQuestion()])}>Add a question</button>
                        </div>
                      )}
                      <button className="submission-mark-reviewed" type="submit">Save activity draft</button>
                      {activityMessage && <p role="status">{activityMessage}</p>}
                      {courseActivitySaveError && <p className="course-storage-error" role="alert">{courseActivitySaveError}</p>}
                      {courseActivityServerError && <p className="course-storage-error" role="alert">{courseActivityServerError}</p>}
                    </form>
                  </section>
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading">
                      <div><h2>Course activities</h2><p>{selectedCourseActivities.length} assessment, practical task, or discussion item{selectedCourseActivities.length === 1 ? '' : 's'}</p></div>
                    </div>
                    <div className="course-activity-list">
                      {selectedCourseActivities.map((activity) => (
                        <article className="course-activity-card" key={activity.id}>
                          <div className="course-activity-heading">
                            <span className={`course-activity-type activity-type-${activity.type.toLowerCase()}`}>{activity.type}</span>
                            <span className={`course-activity-status${activity.status === 'Published' ? ' is-published' : ''}`}>{activity.status}</span>
                          </div>
                          <label>Title
                            <input value={activity.title} onChange={(event) => updateCourseActivity(selectedCourse.id, activity.id, { title: event.target.value })} />
                          </label>
                          <label>Instructions
                            <textarea rows="3" value={activity.instructions} onChange={(event) => updateCourseActivity(selectedCourse.id, activity.id, { instructions: event.target.value })} />
                          </label>
                          <LearningOutcomePicker
                            outcomes={selectedCourseOutcomes}
                            selectedIds={activity.learningOutcomeIds}
                            onChange={(learningOutcomeIds) => updateCourseActivity(selectedCourse.id, activity.id, { learningOutcomeIds })}
                            label="Learning outcomes evidenced by this activity"
                          />
                          <label>Evidence learners may submit
                            <select
                              multiple
                              value={activity.evidenceTypes || []}
                              onChange={(event) => updateCourseActivity(selectedCourse.id, activity.id, {
                                evidenceTypes: [...event.target.selectedOptions].map((option) => option.value),
                              })}
                            >
                              {evidenceTypeOptions.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                            </select>
                          </label>
                          {['Assignment', 'Practical Task'].includes(activity.type) && (
                            <RubricCriteriaEditor
                              criteria={activity.rubricCriteria}
                              performanceLevels={selectedSchoolCompetencyLevels}
                              onChange={(rubricCriteria) => updateCourseActivity(selectedCourse.id, activity.id, { rubricCriteria })}
                            />
                          )}
                          {activity.type === 'Quiz' && (
                            <div className="activity-quiz-editor">
                              <strong>Quiz questions</strong>
                              {(activity.quizQuestions || []).map((question, questionIndex) => (
                                <fieldset key={question.id}>
                                  <legend>Question {questionIndex + 1}</legend>
                                  <label>Question prompt
                                    <textarea rows="2" value={question.prompt} onChange={(event) => updateCourseActivity(selectedCourse.id, activity.id, {
                                      quizQuestions: activity.quizQuestions.map((item) => (
                                        item.id === question.id ? { ...item, prompt: event.target.value } : item
                                      )),
                                    })} />
                                  </label>
                                  {question.options.map((option, optionIndex) => (
                                    <label className="activity-quiz-option-editor" key={option.id}>
                                      <input
                                        type="radio"
                                        name={`correct-${activity.id}-${question.id}`}
                                        checked={option.isCorrect}
                                        onChange={() => updateCourseActivity(selectedCourse.id, activity.id, {
                                          quizQuestions: activity.quizQuestions.map((item) => (
                                            item.id === question.id
                                              ? { ...item, options: item.options.map((choice, index) => ({ ...choice, isCorrect: index === optionIndex })) }
                                              : item
                                          )),
                                        })}
                                      />
                                      <span>Correct</span>
                                      <input
                                        aria-label={`Answer option ${optionIndex + 1} for question ${questionIndex + 1}`}
                                        value={option.text}
                                        onChange={(event) => updateCourseActivity(selectedCourse.id, activity.id, {
                                          quizQuestions: activity.quizQuestions.map((item) => (
                                            item.id === question.id
                                              ? { ...item, options: item.options.map((choice, index) => index === optionIndex ? { ...choice, text: event.target.value } : choice) }
                                              : item
                                          )),
                                        })}
                                      />
                                    </label>
                                  ))}
                                  <button type="button" className="text-link" disabled={activity.quizQuestions.length === 1} onClick={() => updateCourseActivity(selectedCourse.id, activity.id, {
                                    quizQuestions: activity.quizQuestions.filter((item) => item.id !== question.id),
                                  })}>Remove question</button>
                                </fieldset>
                              ))}
                              <button type="button" className="text-link" onClick={() => updateCourseActivity(selectedCourse.id, activity.id, {
                                quizQuestions: [...(activity.quizQuestions || []), createBlankQuizQuestion()],
                              })}>Add a question</button>
                            </div>
                          )}
                          <label>Due date
                            <input type="date" value={activity.dueDate || ''} onChange={(event) => updateCourseActivity(selectedCourse.id, activity.id, { dueDate: event.target.value })} />
                          </label>
                          <div className="course-activity-actions">
                            <small>{activity.dueDate ? `Due ${new Date(`${activity.dueDate}T12:00:00`).toLocaleDateString()}` : 'No due date'} · {activity.status === 'Published' ? 'Published in this instructor workspace' : 'Not published'}</small>
                            <button type="button" className={activity.status === 'Published' ? 'submission-action' : 'submission-mark-reviewed'} onClick={() => toggleCourseActivityPublished(selectedCourse.id, activity)}>
                              {activity.status === 'Published' ? 'Unpublish' : 'Publish to students'}
                            </button>
                          </div>
                        </article>
                      ))}
                      {selectedCourseActivities.length === 0 && <p className="course-workspace-empty">No activities yet. Create a quiz, assignment, or discussion prompt above.</p>}
                    </div>
                    <p className="course-local-note">Activities and publish status are saved in this browser. Student-facing delivery and notifications require the LMS publishing service.</p>
                  </section>
                </div>
              )}

              {activeCourseTab === 'classlist' && (
                <div className="course-workspace-content">
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Student roster</h2><p>{selectedCourseLearners.length} learner records shown for {selectedCourse.title}</p></div></div>
                    <div className="course-student-list">
                      {selectedCourseLearners.map((learner) => (
                        <div className="course-student-row" key={learner.email}>
                          <span className={`instructor-learner-avatar avatar-${learner.color}`}>{learner.initials}</span>
                          <span className="course-student-name"><strong>{learner.name}</strong><small>{learner.email} · {learner.activity}</small></span>
                          <span className="course-student-progress"><span>{learner.progress}% complete</span><span className="instructor-progress-track"><span style={{ width: `${learner.progress}%` }} /></span></span>
                        </div>
                      ))}
                      {selectedCourseLearners.length === 0 && <p className="course-workspace-empty">No learner roster is connected for this course.</p>}
                    </div>
                    {courseRosterError && <p className="course-storage-error" role="alert">{courseRosterError}</p>}
                    <p className="course-local-note">{hasServerRoster ? 'This classlist is loaded from active server enrollments.' : 'The sample roster is shown until live course enrollment is connected.'}</p>
                  </section>
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading">
                      <div><h2>Attendance</h2><p>Mark attendance by learner and review previous days</p></div>
                      <span>{attendancePeriod === 'week' ? 'Weekly view' : 'Monthly view'}</span>
                    </div>
                    <div className="course-attendance-controls">
                      <label>View
                        <select value={attendancePeriod} onChange={(event) => setAttendancePeriod(event.target.value)}>
                          <option value="week">Week</option><option value="month">Month</option>
                        </select>
                      </label>
                      <label>{attendancePeriod === 'week' ? 'Choose a date in the week' : 'Choose a date in the month'}
                        <input type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} />
                      </label>
                    </div>
                    {courseAttendanceSaveError && <p className="course-storage-error" role="alert">{courseAttendanceSaveError}</p>}
                    {courseAttendanceServerError && <p className="course-storage-error" role="alert">{courseAttendanceServerError}</p>}
                    <div className="course-attendance-table-wrap">
                      <table className="course-attendance-table">
                        <thead>
                          <tr>
                            <th scope="col">Learner</th>
                            {selectedAttendanceDates.map((date) => <th scope="col" key={formatAttendanceDate(date)}>{date.toLocaleDateString('en', { weekday: 'short', day: 'numeric' })}</th>)}
                            <th scope="col">Present</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedCourseLearners.map((learner) => {
                            const learnerRecords = courseAttendance[selectedCourse.id]?.[learner.email] || {};
                            const presentCount = selectedAttendanceDates.filter((date) => learnerRecords[formatAttendanceDate(date)] === 'Present').length;
                            return (
                              <tr key={learner.email}>
                                <th scope="row">{learner.name}</th>
                                {selectedAttendanceDates.map((date) => {
                                  const dateKey = formatAttendanceDate(date);
                                  const status = learnerRecords[dateKey];
                                  return (
                                    <td key={dateKey}>
                                      <button
                                        type="button"
                                        className={`course-attendance-mark${status ? ` is-${status.toLowerCase()}` : ''}`}
                                        aria-label={`${learner.name}: ${status || 'no record'} on ${date.toLocaleDateString()}; mark ${status === 'Present' ? 'absent' : 'present'}`}
                                        title={`${learner.name} · ${date.toLocaleDateString()} · ${status || 'Not marked'}`}
                                        onClick={() => markCourseAttendance(selectedCourse.id, learner.email, dateKey)}
                                      >
                                        {status === 'Present' ? 'P' : status === 'Absent' ? 'A' : '—'}
                                      </button>
                                    </td>
                                  );
                                })}
                                <td>{presentCount}/{selectedAttendanceDates.length}</td>
                              </tr>
                            );
                          })}
                          {selectedCourseLearners.length === 0 && <tr><td className="course-attendance-empty" colSpan={selectedAttendanceDates.length + 2}>No learner records are available for this course.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                    <p className="course-local-note">Select Week or Month and choose a date to view or update past attendance. Records are saved in this browser.</p>
                  </section>
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Gradebook &amp; submissions</h2><p>Review work submitted for this course</p></div><span>{selectedCourseSubmissionsToGrade.length} to grade</span></div>
                    {selectedCourse.catalogId && !courseActivityResponsesLoaded[selectedCourse.catalogId] && <p role="status">Loading persisted submissions and quiz results…</p>}
                    {courseActivityResponsesError && <p className="course-storage-error" role="alert">{courseActivityResponsesError}</p>}
                    <div className="course-gradebook-list">
                      {selectedCourseSubmissions.map((submission) => (
                        <div key={submission.id}>
                          <span>
                            <strong>{submission.assignment}</strong>
                            <small>{submission.learner} · {submission.submitted} · {submission.cohort}</small>
                            {submission.responseText && <small className="instructor-submission-response">{submission.responseText}</small>}
                            {submission.file && <small>Attachment: {submission.file.originalName}</small>}
                          </span>
                          <span className={`submission-status${submission.status === 'Reviewed' ? ' is-reviewed' : ''}`}><i />{submission.status}</span>
                          <strong>{submission.score === undefined || submission.score === '' ? '—' : `${submission.score}%`}</strong>
                          {submission.file && <button className="submission-action" type="button" onClick={async () => {
                            try {
                              const { data } = await learningApi.get(submission.file.downloadUrl, { responseType: 'blob' });
                              const url = URL.createObjectURL(data);
                              const link = document.createElement('a');
                              link.href = url;
                              link.download = submission.file.originalName;
                              link.click();
                              URL.revokeObjectURL(url);
                            } catch (error) {
                              console.error('Could not download learner assignment file.', error);
                              setCourseActivityResponsesError(getLearningApiError(error, 'Assignment attachment could not be downloaded.'));
                            }
                          }}>Download file</button>}
                          <button className="submission-action" type="button" onClick={() => setSelectedSubmission({ ...submission, course: selectedCourse.title, readOnly: submission.status === 'Reviewed', score: submission.score ?? '', feedback: submission.feedback ?? '', rubricCriteria: submission.rubricCriteria || [], rubricScores: submission.rubricScores || [] })}>{submission.status === 'Reviewed' ? 'View' : 'Review'}</button>
                        </div>
                      ))}
                      {courseActivityResponsesLoaded[selectedCourse.catalogId] && selectedCourseSubmissions.length === 0 && <p className="course-workspace-empty">No submissions are available for this course.</p>}
                    </div>
                    {selectedCourseResponses && (
                      <div className="course-gradebook-list">
                        <strong>Quiz attempts</strong>
                        {selectedCourseResponses.quizAttempts.map((attempt) => (
                          <div key={attempt.id}>
                            <span><strong>{attempt.activityTitle}</strong><small>{attempt.student?.name || 'Learner'} · Attempt {attempt.attemptNumber} · {new Date(attempt.submittedAt).toLocaleString()}</small></span>
                            <span className="submission-status is-reviewed"><i />Submitted</span>
                            <strong>{attempt.score}%</strong>
                          </div>
                        ))}
                        {courseActivityResponsesLoaded[selectedCourse.catalogId] && !selectedCourseResponses.quizAttempts.length && <p className="course-workspace-empty">No quiz attempts have been submitted.</p>}
                      </div>
                    )}
                    {hasMoreCourseResponses && (
                      <button
                        className="submission-action"
                        type="button"
                        onClick={loadMoreCourseResponses}
                        disabled={loadingMoreCourseResponses[selectedCourse.catalogId]}
                      >
                        {loadingMoreCourseResponses[selectedCourse.catalogId] ? 'Loading…' : 'Load more responses'}
                      </button>
                    )}
                  </section>
                </div>
              )}

              {activeCourseTab === 'communication' && (
                <div className="course-workspace-content">
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Message your learners</h2><p>Prepare a course announcement or reminder</p></div></div>
                    <form className="course-communication-form" onSubmit={(event) => postAnnouncement(event, selectedCourse.id)}>
                      <label htmlFor="course-announcement">Announcement</label>
                      <textarea id="course-announcement" rows="3" maxLength="240" placeholder="Share an update, reminder, or resource…" value={announcement} onChange={(event) => setAnnouncement(event.target.value)} required />
                      <label>Audience
                        <select value={announcementCohort} onChange={(event) => setAnnouncementCohort(event.target.value)}>
                          <option value="all">All course learners</option><option>Cohort A</option><option>Cohort B</option>
                        </select>
                      </label>
                      <button className="submission-mark-reviewed" type="submit" disabled={!announcement.trim()}>Save announcement draft</button>
                      {announcementMessage && <p role="status">{announcementMessage}</p>}
                      <small>Saved locally; email, system, and push delivery are not connected.</small>
                    </form>
                  </section>
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Live sessions &amp; discussion</h2><p>Schedule a class and manage learner questions</p></div></div>
                    <form className="course-communication-form" onSubmit={(event) => createLiveSession(event, selectedCourse.id)}>
                      <label>Session title<input value={sessionTitle} onChange={(event) => setSessionTitle(event.target.value)} placeholder="e.g. Revision and questions" required /></label>
                      <label>Date and time<input type="datetime-local" value={sessionTime} onChange={(event) => setSessionTime(event.target.value)} required /></label>
                      <label>Classroom type<select value={sessionPlatform} onChange={(event) => setSessionPlatform(event.target.value)}><option>Zoom</option><option>Microsoft Teams</option><option>Google Meet</option><option>Live stream</option><option>External classroom</option></select></label>
                      <label>Room or stream URL<input type="url" value={sessionLink} onChange={(event) => setSessionLink(event.target.value)} placeholder="Optional https:// link" /></label>
                      <button className="submission-mark-reviewed" type="submit">Save session draft</button>
                      {sessionMessage && <p role="status">{sessionMessage}</p>}
                    </form>
                    <div className="course-discussion-list">
                      <strong>Upcoming sessions</strong>
                      {selectedCourseSessions.map((session) => (
                        <article key={`${session.title}-${session.date.toISOString()}`}>
                          <span><strong>{session.title}</strong><small>{session.date.toLocaleString()} · {session.platform || 'Scheduled class'}</small></span>
                          {session.link && <a className="instructor-text-link" href={session.link} target="_blank" rel="noopener noreferrer">Open room <Icon name="arrow" size={12} /></a>}
                        </article>
                      ))}
                      {selectedCourseSessions.length === 0 && <p className="course-workspace-empty">No upcoming sessions are scheduled for this course.</p>}
                    </div>
                    <div className="course-discussion-list">
                      <strong>Course questions</strong>
                      {selectedCourse.catalogId && !courseActivityResponsesLoaded[selectedCourse.catalogId] && <p role="status">Loading learner discussions…</p>}
                      {courseActivityResponsesError && <p className="course-storage-error" role="alert">{courseActivityResponsesError}</p>}
                      {selectedCourseDiscussions.map((discussion) => (
                        <article key={discussion.id}>
                          <span>
                            <strong>{discussion.parentPostId ? `Reply from ${discussion.author}` : discussion.author}</strong>
                            <small>{discussion.activityTitle || discussion.cohort} · {discussion.status}{discussion.flagged ? ' · Flagged' : ''}</small>
                            <p>{discussion.message}</p>
                            {discussion.serverId && !discussion.parentPostId && discussion.status !== 'Hidden' && (
                              <form className="course-discussion-reply-form" onSubmit={(event) => replyToCourseDiscussion(event, discussion)}>
                                <textarea
                                  rows="2"
                                  maxLength="10000"
                                  placeholder="Reply to this learner question…"
                                  value={discussionReplyMessage[discussion.id] || ''}
                                  onChange={(event) => setDiscussionReplyMessage((current) => ({ ...current, [discussion.id]: event.target.value }))}
                                  required
                                />
                                <button className="submission-action" type="submit">Reply as instructor</button>
                              </form>
                            )}
                          </span>
                          <button
                            type="button"
                            className="submission-action"
                            onClick={() => moderateDiscussion(discussion.id, discussion.status === 'Resolved' || discussion.status === 'Hidden' ? 'reopen' : 'resolve')}
                          >
                            {discussion.status === 'Resolved' ? 'Reopen' : discussion.status === 'Hidden' ? 'Show' : 'Resolve'}
                          </button>
                        </article>
                      ))}
                      {courseActivityResponsesLoaded[selectedCourse.catalogId] && selectedCourseDiscussions.length === 0 && <p className="course-workspace-empty">No course questions are awaiting attention.</p>}
                      {hasMoreCourseResponses && (
                        <button
                          className="submission-action"
                          type="button"
                          onClick={loadMoreCourseResponses}
                          disabled={loadingMoreCourseResponses[selectedCourse.catalogId]}
                        >
                          {loadingMoreCourseResponses[selectedCourse.catalogId] ? 'Loading…' : 'Load more responses'}
                        </button>
                      )}
                    </div>
                  </section>
                </div>
              )}

              {activeCourseTab === 'analytics' && (
                <div className="course-workspace-content">
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Course analytics</h2><p>Review progress and participation indicators</p></div><span>Sample data</span></div>
                    <div className="course-overview-summary">
                      <article><span>Average learner progress</span><strong>{selectedCourseLearners.length ? Math.round(selectedCourseLearners.reduce((total, learner) => total + learner.progress, 0) / selectedCourseLearners.length) : 0}%</strong></article>
                      <article><span>At-risk learners</span><strong>{selectedCourseAtRisk.length}</strong></article>
                      <article><span>Video completion</span><strong>{selectedCourseLearners.length ? Math.round(selectedCourseLearners.reduce((total, learner) => total + learner.videoCompletion, 0) / selectedCourseLearners.length) : 0}%</strong></article>
                      <article><span>Discussion participation</span><strong>{selectedCourseLearners.reduce((total, learner) => total + learner.discussions, 0)} posts</strong></article>
                    </div>
                    <p className="course-local-note">Course analytics are illustrative dashboard records and are not connected to live learner telemetry.</p>
                  </section>
                  <section className="course-workspace-panel">
                    <div className="course-workspace-panel-heading"><div><h2>Course settings</h2><p>Manage publishing, visibility, and content release</p></div></div>
                    <div className="course-release-grid">
                      <label>Target cohort
                        <select
                          aria-label={`Target cohort for ${selectedCourse.title}`}
                          value={selectedCourse.grade ?? ''}
                          onChange={(event) => updateCourse(selectedCourse.id, {
                            grade: event.target.value ? Number(event.target.value) : null,
                          })}
                        >
                          <option value="">Not specified</option>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((cohort) => <option key={cohort} value={cohort}>Cohort {cohort}</option>)}
                        </select>
                      </label>
                      <label>Course specialization
                        <input
                          aria-label={`Course specialization for ${selectedCourse.title}`}
                          maxLength={120}
                          value={selectedCourse.learningArea || ''}
                          onChange={(event) => updateCourse(selectedCourse.id, { learningArea: event.target.value })}
                          placeholder="e.g. Web development"
                        />
                      </label>
                    </div>
                    <div className="course-release-grid">
                      <label>Course status
                        <select value={selectedCourse.status} onChange={(event) => updateCourse(selectedCourse.id, { status: event.target.value })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select>
                      </label>
                      <label>Visibility
                        <select value={selectedCourse.visibility} onChange={(event) => updateCourse(selectedCourse.id, { visibility: event.target.value })}><option>Public</option><option>Private</option></select>
                      </label>
                      <label>Content schedule
                        <select value={selectedCourse.drip} onChange={(event) => updateCourse(selectedCourse.id, { drip: event.target.value })}><option>Open access</option><option>Weekly release</option><option>Unlock by prerequisite</option></select>
                      </label>
                      <label>Enrollment limit
                        <input type="number" min="0" placeholder="No limit" value={selectedCourse.enrollmentLimit} onChange={(event) => updateCourse(selectedCourse.id, { enrollmentLimit: event.target.value })} />
                      </label>
                    </div>
                    <p className="course-local-note">Settings are saved in this browser. Server-wide publishing and enrollment controls are not connected.</p>
                  </section>
                </div>
              )}
                </>
              )}
            </section>
          ) : selectedCohort ? (
            <section className="instructor-grade-page" aria-labelledby="selected-cohort-title">
              <div className="instructor-grade-page-heading">
                <div>
                  <p className="instructor-eyebrow">LEARNER COHORT</p>
                  <h1 id="selected-cohort-title">{selectedCohort} students</h1>
                  <p>Full cohort list · {learners.filter((learner) => learner.cohort === selectedCohort).length} learners</p>
                </div>
                <button type="button" className="submission-action" onClick={() => navigate('/instructor/dashboard#learners')}>Back to cohorts</button>
              </div>
              <div className="instructor-grade-detail-roster">
                {learners.filter((learner) => learner.cohort === selectedCohort).map(renderCohortLearner)}
              </div>
            </section>
          ) : (
            <>
          <div className={`instructor-overview-layout${activeSection === 'overview' ? ' is-overview' : ''}`}>
            <div className="instructor-overview-main">
          <section className="instructor-welcome" style={visibleWhen('overview')}>
            <div>
              <p className="instructor-eyebrow">YOUR TEACHING SPACE</p>
              <h1>Good morning, {firstName} <span>✦</span></h1>
              <p>Here’s how your learners and courses are doing today.</p>
            </div>
            <a className="instructor-primary-button" href="#my-courses"><Icon name="plus" size={17} /> Manage my courses</a>
          </section>

          <nav aria-label="Teaching tool shortcuts" style={{ ...visibleWhen('overview'), display: activeSection === 'overview' ? 'flex' : 'none', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {quickTools.map((tool) => (
              <a className="instructor-text-link" href={`#${tool.target}`} key={tool.target} style={{ padding: '7px 10px', border: '1px solid #eceef4', borderRadius: 8, background: '#fff' }}>
                {tool.label} <Icon name="arrow" size={13} />
              </a>
            ))}
          </nav>

          <section className="instructor-stats" aria-label="Teaching overview" style={visibleWhen('overview')}>
            <article className="instructor-stat-card">
              <span className="instructor-stat-icon stat-violet"><Icon name="book" size={19} /></span>
              <span className="instructor-stat-trend">{courses.length} managed</span>
              <p>Active courses</p><strong>{activeCourses.length}</strong><small>Published courses</small>
            </article>
            <article className="instructor-stat-card">
              <span className="instructor-stat-icon stat-blue"><Icon name="users" size={19} /></span>
              <span className="instructor-stat-trend">Active courses</span>
              <p>Active enrollments</p><strong>{activeEnrollmentCount}</strong><small>Across published courses</small>
            </article>
            <article className="instructor-stat-card">
              <span className="instructor-stat-icon stat-green"><Icon name="check" size={19} /></span>
              <span className="instructor-stat-trend">Course average</span>
              <p>Completion rate</p><strong>{averageCompletion}%</strong><small>Across published courses</small>
            </article>
            <article className="instructor-stat-card">
              <span className="instructor-stat-icon stat-amber"><Icon name="arrowUp" size={19} /></span>
              <span className="instructor-stat-trend">Payouts</span>
              <p>Total earnings</p><strong>—</strong><small>Reporting is not connected</small>
            </article>
          </section>

          <section className="instructor-panel instructor-action-center" aria-label="Action center" style={visibleWhen('overview')}>
            <div className="instructor-panel-heading">
              <div><h2>Action center</h2><p>Items that may need your attention</p></div>
              <span className="instructor-action-total">{pendingCount + openDiscussionCount + flaggedLearners.length + (nextSession ? 1 : 0)} priorities</span>
            </div>
            <div className="instructor-action-list">
              <a className="instructor-action-item" href="#assignments">
                <span className="instructor-action-icon action-amber"><Icon name="clipboard" size={17} /></span>
                <span><strong>{pendingCount} ungraded submission{pendingCount === 1 ? '' : 's'}</strong><small>Open the grading queue</small></span>
                <Icon name="arrow" size={15} />
              </a>
              <a className="instructor-action-item" href="#live-discussions">
                <span className="instructor-action-icon action-blue"><Icon name="send" size={16} /></span>
                <span><strong>{openDiscussionCount} student Q&amp;A request{openDiscussionCount === 1 ? '' : 's'}</strong><small>Review open course discussions</small></span>
                <Icon name="arrow" size={15} />
              </a>
              <a className="instructor-action-item" href="#learners">
                <span className="instructor-action-icon action-amber"><Icon name="users" size={17} /></span>
                <span><strong>{flaggedLearners.length} at-risk learner{flaggedLearners.length === 1 ? '' : 's'}</strong><small>Review inactivity, quiz, and overdue-work alerts</small></span>
                <Icon name="arrow" size={15} />
              </a>
              <a className="instructor-action-item" href="#schedule">
                <span className="instructor-action-icon action-violet"><Icon name="calendar" size={17} /></span>
                <span><strong>{nextSession ? nextSession.title : 'No upcoming sessions'}</strong><small>{nextSession ? nextSession.date.toLocaleString() : 'Schedule office hours or a live class'}</small></span>
                <Icon name="arrow" size={15} />
              </a>
            </div>
            <p className="instructor-data-note">Dashboard metrics and activity are sample data for this session; live enrollment, payout, and support integrations are not connected.</p>
          </section>

          <section className="instructor-main-grid instructor-overview-courses-grid" style={{ ...visibleWhen('overview', 'my-courses', 'schedule'), gridTemplateColumns: activeSection === 'overview' ? undefined : 'minmax(0, 1fr)' }}>
            <article className="instructor-panel instructor-courses-panel" id="my-courses" style={visibleWhen('overview', 'my-courses')}>
              <div className="instructor-panel-heading instructor-courses-heading">
                <div><h2>My courses</h2><p>Manage course content, teaching materials, and learner progress</p></div>
                <div className="instructor-course-tools">
                  <label className="instructor-course-search"><Icon name="search" size={16} /><input aria-label="Search my courses" placeholder="Find a course" value={search} onChange={(event) => { setSearch(event.target.value); setCoursePage(1); }} /></label>
                  <label className="instructor-course-filter">Status
                    <select aria-label="Filter courses by status" value={courseStatusFilter} onChange={(event) => { setCourseStatusFilter(event.target.value); setCoursePage(1); }}>
                      <option value="all">All courses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
                    </select>
                  </label>
                </div>
              </div>
              <section className="instructor-program-catalog" aria-label="Platform course catalog">
                <div className="instructor-program-heading">
                  <div><h3>Course catalog</h3><p>Choose a course to create a draft.</p></div>
                </div>
                <div className="instructor-program-grid">
                  {academyCourses.map((course) => (
                    <button
                      type="button"
                      className={`instructor-program-card${newCourseTitle === course.title ? ' is-selected' : ''}`}
                      key={course.title}
                      onClick={() => setNewCourseTitle(course.title)}
                    >
                      <strong>{course.title}</strong>
                      <small>{course.description}</small>
                    </button>
                  ))}
                </div>
              </section>
              <form className="instructor-create-course" onSubmit={createCourse}>
                <select aria-label="New course title" value={newCourseTitle} onChange={(event) => setNewCourseTitle(event.target.value)} required>
                  <option value="">Choose a course</option>
                  {academyCourses.map((course) => <option key={course.title} value={course.title}>{course.title}</option>)}
                </select>
                <input aria-label="New course category" value={newCourseCategory} onChange={(event) => setNewCourseCategory(event.target.value)} placeholder="Category (optional)" />
                <button className="submission-mark-reviewed" type="submit"><Icon name="plus" size={14} /> Create draft</button>
              </form>
              {courseSaveError && <p className="course-storage-error" role="alert">{courseSaveError}</p>}
              {courseServerError && <p className="course-storage-error" role="alert">{courseServerError}</p>}
              <div className="instructor-course-list">
                {paginatedCourses.map((course) => (
                  <article className="instructor-course-card" key={course.id}>
                    <div className={`instructor-course-cover cover-${course.color}`}>{course.initials}</div>
                    <div className="instructor-course-details">
                      <span className="instructor-course-category">Course track · {course.category}{course.grade ? ` · Cohort ${course.grade}` : ''} <span className={`course-status status-${course.status}`}>{course.status}</span></span>
                      <h3><button className="course-title-open" type="button" onClick={() => openCourseManagement(course.id)}>{course.title}</button></h3>
                      <div className="instructor-course-meta"><span><Icon name="users" size={14} />{course.learners} learners</span><span><Icon name="book" size={14} />{course.lessons} lessons</span></div>
                      <div className="instructor-progress-line"><span>Course completion</span><strong>{course.completion}%</strong></div>
                      <div className="instructor-progress-track"><span style={{ width: `${course.completion}%` }} /></div>
                      <small className="instructor-course-updated">{course.updated}</small>
                      {course.status === 'draft' && (
                        <button className="instructor-delete-draft" type="button" onClick={() => deleteDraftCourse(course)}>
                          Delete draft
                        </button>
                      )}
                      <div className="instructor-resource-access" aria-label={`Teaching resources for ${course.title}`}>
                        <span className="instructor-resource-heading">Quick access <small>Resource links not connected</small></span>
                        <div className="instructor-resource-links">
                          {['Lesson plans', 'Syllabus', 'Unit materials'].map((resource) => (
                            <span className="instructor-resource-link" aria-disabled="true" key={resource} title="Resource access is not connected">
                              {resource}<small>Not connected</small>
                            </span>
                          ))}
                        </div>
                      </div>
                      <details className="course-management-controls">
                        <summary>Curriculum &amp; release controls</summary>
                        <div className="course-release-grid">
                          <label>Course status
                            <select value={course.status} onChange={(event) => updateCourse(course.id, { status: event.target.value })}>
                              <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
                            </select>
                          </label>
                          <label>Visibility
                            <select value={course.visibility} onChange={(event) => updateCourse(course.id, { visibility: event.target.value })}>
                              <option>Public</option><option>Private</option>
                            </select>
                          </label>
                          <label>Content schedule
                            <select value={course.drip} onChange={(event) => updateCourse(course.id, { drip: event.target.value })}>
                              <option>Open access</option><option>Weekly release</option><option>Unlock by prerequisite</option>
                            </select>
                          </label>
                          <label>Enrollment limit
                            <input type="number" min="0" placeholder="No limit" value={course.enrollmentLimit} onChange={(event) => updateCourse(course.id, { enrollmentLimit: event.target.value })} />
                          </label>
                        </div>
                        <CourseCurriculumEditor course={course} classrooms={assignedClassrooms} classroomError={classroomLoadError} updateCourse={updateCourse} addModule={addModule} addUnit={addUnit} addTopic={addTopic} />
                        <p className="course-local-note">Changes are saved in this browser and shared with students when the course is public and published. Server-wide course management is not connected.</p>
                      </details>
                    </div>
                    <button className="instructor-course-action" type="button" onClick={() => openCourseManagement(course.id)} aria-label={`Open course management for ${course.title}`} title="Manage course"><Icon name="arrow" size={17} /></button>
                  </article>
                ))}
                {filteredCourses.length === 0 && (
                  <p className="instructor-empty-state">
                    {search ? `No courses match “${search}”. Try another search.` : 'No course drafts yet. Choose a course above to create one.'}
                  </p>
                )}
              </div>
              {filteredCourses.length > coursesPerPage && (
                <div className="course-pagination">
                  <span>{(coursePage - 1) * coursesPerPage + 1}–{Math.min(coursePage * coursesPerPage, filteredCourses.length)} of {filteredCourses.length} courses</span>
                  <button type="button" className="submission-action" disabled={coursePage === 1} onClick={() => setCoursePage((page) => page - 1)}>Previous</button>
                  <span>Page {coursePage} of {coursePageCount}</span>
                  <button type="button" className="submission-action" disabled={coursePage === coursePageCount} onClick={() => setCoursePage((page) => page + 1)}>Next</button>
                </div>
              )}
              <p className="course-local-note">Course catalog, unit, topic, and release changes are saved in this browser. Server-wide course management is not connected.</p>
            </article>
          </section>

          <section className="instructor-main-grid" style={{ ...visibleWhen('overview', 'content-library', 'assessment-builder', 'assignments'), gridTemplateColumns: activeSection === 'overview' ? undefined : 'minmax(0, 1fr)' }}>
            <article className="instructor-panel" id="content-library" style={visibleWhen('overview', 'content-library')}>
              <div className="instructor-panel-heading">
                <div><h2>Content upload &amp; creator tools</h2><p>Add course materials to your local dashboard workspace</p></div>
              </div>
              <form onSubmit={uploadContent} style={{ display: 'grid', gap: 10, marginTop: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <label style={{ display: 'grid', flex: '1 1 150px', gap: 5, color: '#737d91', fontSize: 10 }}>
                    Course
                    <select value={contentCourse} onChange={(event) => setContentCourse(event.target.value)} style={{ minHeight: 34, border: '1px solid #e9ebf1', borderRadius: 7, padding: '0 8px', background: '#fff', color: '#46516a' }}>
                      {courses.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}
                    </select>
                  </label>
                  <label style={{ display: 'grid', flex: '1 1 140px', gap: 5, color: '#737d91', fontSize: 10 }}>
                    Resource type
                    <select value={contentKind} onChange={(event) => setContentKind(event.target.value)} style={{ minHeight: 34, border: '1px solid #e9ebf1', borderRadius: 7, padding: '0 8px', background: '#fff', color: '#46516a' }}>
                      <option>Video lecture</option><option>Lesson notes</option><option>Slide deck</option><option>PDF</option><option>Interactive resource</option>
                    </select>
                  </label>
                </div>
                <label style={{ display: 'grid', gap: 6, color: '#737d91', fontSize: 10 }}>
                  Select videos, notes, slide decks, PDFs, or interactive resources
                  <input name="contentFiles" type="file" multiple accept="video/*,.pdf,.doc,.docx,.ppt,.pptx,.txt,.html,.zip" style={{ padding: 9, border: '1px dashed #d9dce7', borderRadius: 8, color: '#69738a', fontSize: 10 }} />
                </label>
                <button className="submission-mark-reviewed" type="submit" style={{ justifySelf: 'start' }}>Add to course workspace</button>
                {contentMessage && <p role="status" style={{ margin: 0, color: '#6655c5', fontSize: 9 }}>{contentMessage}</p>}
              </form>
              <div style={{ display: 'grid', gap: 7, marginTop: 14 }}>
                <strong style={{ color: '#48526a', fontSize: 10 }}>Course materials ({contentItems.length})</strong>
                {contentItems.length === 0 && <span style={{ color: '#9ba2b1', fontSize: 9 }}>No files selected in this dashboard session.</span>}
                {contentItems.map((item) => (
                  <div key={item.id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, padding: '8px 9px', border: '1px solid #eff0f5', borderRadius: 8, color: '#626d82', fontSize: 9 }}>
                    <span><strong>{item.name}</strong><small style={{ display: 'block', marginTop: 2, color: '#9ba2b1' }}>{courseTitle(item.courseId)} · {item.kind} · {Math.max(1, Math.round(item.size / 1024))} KB</small></span>
                    <span style={{ color: '#9ba2b1' }}>Local only</span>
                  </div>
                ))}
              </div>
              <p style={{ margin: '10px 0 0', color: '#9ba2b1', fontSize: 9 }}>Files are listed for this page session only; no server upload or learner publishing is connected.</p>
            </article>

            <article className="instructor-panel" id="assessment-builder" style={visibleWhen('overview', 'assessment-builder', 'assignments')}>
              <div className="instructor-panel-heading">
                <div><h2>Assessment &amp; quiz builder</h2><p>Prepare quizzes, timed exams, and assignment dropboxes</p></div>
              </div>
              <form onSubmit={createAssessment} style={{ display: 'grid', gap: 9, marginTop: 14 }}>
                <label style={{ display: 'grid', gap: 5, color: '#737d91', fontSize: 10 }}>
                  Assessment title
                  <input value={assessmentTitle} onChange={(event) => setAssessmentTitle(event.target.value)} placeholder="e.g. Unit 2 knowledge check" required style={{ minHeight: 34, padding: '0 9px', border: '1px solid #e9ebf1', borderRadius: 7, color: '#46516a' }} />
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}>
                  <label style={{ display: 'grid', flex: '1 1 145px', gap: 5, color: '#737d91', fontSize: 10 }}>
                    Course
                    <select value={assessmentCourse} onChange={(event) => setAssessmentCourse(event.target.value)} style={{ minHeight: 34, border: '1px solid #e9ebf1', borderRadius: 7, padding: '0 8px', background: '#fff', color: '#46516a' }}>
                      {courses.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}
                    </select>
                  </label>
                  <label style={{ display: 'grid', flex: '1 1 140px', gap: 5, color: '#737d91', fontSize: 10 }}>
                    Assessment type
                    <select value={assessmentType} onChange={(event) => setAssessmentType(event.target.value)} style={{ minHeight: 34, border: '1px solid #e9ebf1', borderRadius: 7, padding: '0 8px', background: '#fff', color: '#46516a' }}>
                      <option>Auto-graded quiz</option><option>Timed exam</option><option>Assignment dropbox</option>
                    </select>
                  </label>
                </div>
                {assessmentType === 'Timed exam' && (
                  <label style={{ display: 'grid', maxWidth: 180, gap: 5, color: '#737d91', fontSize: 10 }}>
                    Time limit (minutes)
                    <input type="number" min="1" max="300" value={assessmentTimeLimit} onChange={(event) => setAssessmentTimeLimit(event.target.value)} style={{ minHeight: 34, padding: '0 9px', border: '1px solid #e9ebf1', borderRadius: 7, color: '#46516a' }} />
                  </label>
                )}
                <button className="submission-mark-reviewed" type="submit" style={{ justifySelf: 'start' }}>Create assessment draft</button>
                {assessmentMessage && <p role="status" style={{ margin: 0, color: '#6655c5', fontSize: 9 }}>{assessmentMessage}</p>}
              </form>
              <div style={{ display: 'flex', gap: 14, marginTop: 14, color: '#737d91', fontSize: 9 }}>
                <span>Quiz drafts: <strong>{assessments.filter((item) => item.type === 'Auto-graded quiz').length}</strong></span>
                <span>Awaiting submissions: <strong>{pendingCount}</strong></span>
              </div>
              <div style={{ display: 'grid', gap: 7, marginTop: 8 }}>
                {assessments.map((item) => (
                  <div key={item.id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 7, padding: '8px 9px', border: '1px solid #eff0f5', borderRadius: 8, color: '#626d82', fontSize: 9 }}>
                    <span><strong>{item.title}</strong><small style={{ display: 'block', marginTop: 2, color: '#9ba2b1' }}>{courseTitle(item.courseId)} · {item.type}{item.timeLimit ? ` · ${item.timeLimit} min` : ''}</small></span>
                    <a className="instructor-text-link" href="#grading-hub">Open grading hub <Icon name="arrow" size={12} /></a>
                  </div>
                ))}
              </div>
              <section className="quiz-analytics" aria-label="Quiz analytics">
                <button className="quiz-analytics-toggle" type="button" aria-expanded={expandedAnalytics} onClick={() => setExpandedAnalytics((expanded) => !expanded)}>
                  <span><strong>Quiz &amp; item analysis</strong><small>Pass/fail distribution and question difficulty</small></span>
                  <span>{expandedAnalytics ? 'Hide' : 'Show'}</span>
                </button>
                {expandedAnalytics && (
                  <>
                    <div className="quiz-pass-distribution">
                      <span>Sample pass rate <strong>68%</strong></span>
                      <div className="quiz-distribution-bar" aria-label="Sample results: 68 percent pass, 32 percent fail"><span /></div>
                      <small>68% pass · 32% need another attempt</small>
                    </div>
                    <div className="quiz-question-list">
                      {sampleQuizAnalytics.map((item) => (
                        <div className="quiz-question-row" key={item.question}>
                          <span><strong>{item.question}</strong><small>{item.difficulty} · {item.correct}% answered correctly</small></span>
                          <div className="quiz-question-track"><span style={{ width: `${item.correct}%` }} /></div>
                        </div>
                      ))}
                    </div>
                    <p className="course-local-note">Illustrative item analysis only; live pass/fail and question-level results require connected assessment submissions.</p>
                  </>
                )}
              </section>
              <p style={{ margin: '10px 0 0', color: '#9ba2b1', fontSize: 9 }}>Builder creates local drafts only; quiz questions, publishing, and automatic scoring need a connected assessment service.</p>
            </article>
          </section>

          <section className="instructor-panel instructor-submissions-panel" id="assignments" style={visibleWhen('overview', 'assignments', 'grading-hub')}>
            <div id="grading-hub" />
            <div className="instructor-panel-heading">
              <div><h2>Grading &amp; feedback hub</h2><p>Review the pending queue, record scores, and leave learner feedback</p></div>
              <a className="instructor-review-filter" href="#assignments"><span />{pendingCount} need review</a>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, margin: '10px 0', color: '#737d91', fontSize: 9 }}>
              <span>Pending manual review: <strong>{pendingCount}</strong></span>
              <span>Scored submissions: <strong>{submissions.filter((submission) => submission.score !== undefined && submission.score !== '').length}</strong></span>
              <span>Auto-graded results: <strong>Not connected</strong></span>
            </div>
            <div className="submission-filters" aria-label="Filter submissions">
              <label>Course
                <select value={submissionCourseFilter} onChange={(event) => setSubmissionCourseFilter(event.target.value)}>
                  <option value="all">All courses</option>
                  {courses.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}
                </select>
              </label>
              <label>Cohort
                <select value={submissionCohortFilter} onChange={(event) => setSubmissionCohortFilter(event.target.value)}>
                  <option value="all">All cohorts</option><option>Cohort A</option><option>Cohort B</option>
                </select>
              </label>
              <label>Status
                <select value={submissionStatusFilter} onChange={(event) => setSubmissionStatusFilter(event.target.value)}>
                  <option value="all">All statuses</option><option>Needs review</option><option>Reviewed</option>
                </select>
              </label>
              <label>Timing
                <select value={submissionTimingFilter} onChange={(event) => setSubmissionTimingFilter(event.target.value)}>
                  <option value="all">On time &amp; late</option><option value="on-time">On time</option><option value="late">Late</option>
                </select>
              </label>
              <label>Submitted on
                <input type="date" value={submissionDateFilter} onChange={(event) => setSubmissionDateFilter(event.target.value)} />
              </label>
              <button type="button" className="submission-action" onClick={() => {
                setSubmissionCourseFilter('all');
                setSubmissionCohortFilter('all');
                setSubmissionStatusFilter('all');
                setSubmissionTimingFilter('all');
                setSubmissionDateFilter('');
              }}>Clear filters</button>
            </div>
            <div className="submission-course-groups">
              {submissionGroups.map(({ courseId, submissions: courseSubmissions }) => (
                <section className="submission-course-card" key={courseId} aria-label={`${courseTitle(courseId)} assignments`}>
                  <div className="submission-course-heading">
                    <h3>{courseTitle(courseId)}</h3>
                    <span>{courseSubmissions.length} submission{courseSubmissions.length === 1 ? '' : 's'}</span>
                  </div>
                  <div className="submission-assignment-list">
                    {courseSubmissions.map((submission) => (
                      <article className="submission-assignment-card" key={submission.id}>
                        <div className="submission-assignment-heading">
                          <div>
                            <h4>{submission.assignment}</h4>
                            <div className="instructor-learner-cell">
                              <span className={`instructor-learner-avatar avatar-${submission.color}`}>{submission.initials}</span>
                              <strong>{submission.learner}</strong>
                            </div>
                          </div>
                          <button className={`submission-action${submission.status === 'Reviewed' ? ' is-done' : ''}`} type="button" onClick={() => setSelectedSubmission({ ...submission, course: courseTitle(submission.courseId), readOnly: submission.status === 'Reviewed', score: submission.score ?? '', feedback: submission.feedback ?? '', rubricCriteria: submission.rubricCriteria || [], rubricScores: submission.rubricScores || [] })}>{submission.status === 'Reviewed' ? 'View' : 'Review'}</button>
                        </div>
                        <div className="submission-assignment-details">
                          <span>Submitted<strong>{submission.submitted}</strong><small>{submission.submittedAt.toLocaleDateString()}</small></span>
                          <span>Cohort<strong>{submission.cohort}</strong></span>
                          <span>Timing<strong className={`submission-timing${submission.onTime ? '' : ' is-late'}`}>{submission.onTime ? 'On time' : 'Late'}</strong></span>
                          <span>Score<strong>{submission.score === undefined || submission.score === '' ? '—' : `${submission.score}%`}</strong></span>
                          <span>Status<strong className={`submission-status${submission.status === 'Reviewed' ? ' is-reviewed' : ''}`}><i />{submission.status}</strong></span>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
              {filteredSubmissions.length === 0 && <p className="submission-groups-empty">No submissions match these filters.</p>}
            </div>
          </section>

          <section className="instructor-bottom-grid" style={{ ...visibleWhen('overview', 'learners', 'announcements', 'financial-overview', 'instructor-settings'), gridTemplateColumns: activeSection === 'overview' ? undefined : 'minmax(0, 1fr)' }}>
            <article className="instructor-panel instructor-learners-panel" id="progress-attendance" style={visibleWhen('overview', 'learners', 'progress-attendance')}>
              {activeSection === 'learners' ? (
                <div className="learner-workspace">
                  {learnerCohortSaveError && <p className="course-storage-error" role="alert">{learnerCohortSaveError}</p>}
                  {!selectedLearnerCourse ? (
                    <>
                      <div className="instructor-panel-heading learner-workspace-heading" id="learners">
                        <div><h2>Courses</h2><p>Select a course to manage its learners and cohorts</p></div>
                      </div>
                      <div className="learner-course-grid">
                        {learnerCourses.map((course) => {
                          const title = course.title || 'Untitled course';
                          const initials = course.initials || title.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
                          return (
                            <button
                              className="learner-course-card"
                              type="button"
                              key={course.id}
                              onClick={() => {
                                setSelectedLearnerCourseId(course.id);
                                setSelectedLearnerCohort(null);
                                setLearnerTab('students');
                              }}
                            >
                              <span className="learner-course-mark">{initials}</span>
                              <strong>{title}</strong>
                              <small>{course.learnerCount} student{course.learnerCount === 1 ? '' : 's'}</small>
                            </button>
                          );
                        })}
                        {!learnerCourses.length && <p className="course-workspace-empty">No courses are available yet.</p>}
                      </div>
                    </>
                  ) : !selectedLearnerCohort ? (
                    <>
                      <div className="instructor-panel-heading learner-workspace-heading" id="learners">
                        <div><h2>{selectedLearnerCourse.title || 'Course cohorts'}</h2><p>Select a cohort to view its students and activity</p></div>
                        <div className="learner-workspace-actions">
                          <button type="button" className="submission-action" onClick={() => setSelectedLearnerCourseId(null)}>Back to courses</button>
                          <button type="button" className="submission-mark-reviewed" onClick={addLearnerCohort}>Add Cohort</button>
                        </div>
                      </div>
                      <div className="learner-cohort-grid">
                        {selectedLearnerCourseCohorts.map((cohort) => {
                          const cohortCount = selectedLearnerRoster.filter((learner) => learner.cohort === cohort).length;
                          return (
                            <button
                              className="learner-cohort-card"
                              type="button"
                              key={cohort}
                              onClick={() => {
                                setSelectedLearnerCohort(cohort);
                                setLearnerTab('students');
                              }}
                            >
                              <span className="learner-cohort-mark"><Icon name="users" size={18} /></span>
                              <strong>{cohort}</strong>
                              <small>{cohortCount} student{cohortCount === 1 ? '' : 's'}</small>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="instructor-panel-heading learner-workspace-heading" id="learners">
                        <div>
                          <p className="instructor-eyebrow">{selectedLearnerCourse.title}</p>
                          <h2>{selectedLearnerCohort}</h2>
                          <p>{selectedLearnerCohortStudents.length} student{selectedLearnerCohortStudents.length === 1 ? '' : 's'}</p>
                        </div>
                        <button type="button" className="submission-action" onClick={() => setSelectedLearnerCohort(null)}>Back to cohorts</button>
                      </div>
                      <div className="learner-tabs" role="tablist" aria-label="Cohort information">
                        {[
                          ['students', 'List of students'],
                          ['roster', 'Roster'],
                          ['activity', 'Recent student activities'],
                          ['risk', 'Students at risk'],
                        ].map(([tab, label]) => (
                          <button
                            type="button"
                            role="tab"
                            id={`learner-tab-${tab}`}
                            aria-selected={learnerTab === tab}
                            aria-controls="learner-tab-panel"
                            className={learnerTab === tab ? 'is-active' : ''}
                            key={tab}
                            onClick={() => setLearnerTab(tab)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <div className="learner-tab-panel" id="learner-tab-panel" role="tabpanel" aria-labelledby={`learner-tab-${learnerTab}`}>
                        {learnerTab === 'students' && (
                          <div className="learner-student-grid">
                            {selectedLearnerCohortStudents.map((learner) => (
                              <article className="learner-student-card" key={learner.email}>
                                <span className={`instructor-learner-avatar avatar-${learner.color}`}>{learner.initials}</span>
                                <div><strong>{learner.name}</strong><small>{learner.email}</small><span>{learner.progress ?? 0}% course progress</span></div>
                                <div className="instructor-progress-track"><span style={{ width: `${learner.progress ?? 0}%` }} /></div>
                              </article>
                            ))}
                            {!selectedLearnerCohortStudents.length && <p className="course-workspace-empty">No students are assigned to this cohort yet.</p>}
                          </div>
                        )}
                        {learnerTab === 'roster' && (
                          <>
                            <div className="course-attendance-controls">
                              <label>Week of
                                <input type="date" value={learnerAttendanceDate} onChange={(event) => setLearnerAttendanceDate(event.target.value)} />
                              </label>
                            </div>
                            {courseAttendanceSaveError && <p className="course-storage-error" role="alert">{courseAttendanceSaveError}</p>}
                            {courseAttendanceServerError && <p className="course-storage-error" role="alert">{courseAttendanceServerError}</p>}
                            <div className="course-attendance-table-wrap">
                              <table className="course-attendance-table">
                                <thead>
                                  <tr>
                                    <th scope="col">Student</th>
                                    {learnerAttendanceDates.map((date) => <th scope="col" key={formatAttendanceDate(date)}>{date.toLocaleDateString('en', { weekday: 'short', day: 'numeric' })}</th>)}
                                    <th scope="col">Present</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {selectedLearnerCohortStudents.map((learner) => {
                                    const learnerRecords = courseAttendance[selectedLearnerCourse.id]?.[learner.email] || {};
                                    const presentCount = learnerAttendanceDates.filter((date) => (
                                      learnerRecords[formatAttendanceDate(date)] === 'Present'
                                    )).length;
                                    return (
                                      <tr key={learner.email}>
                                        <th scope="row">{learner.name}</th>
                                        {learnerAttendanceDates.map((date) => {
                                          const dateKey = formatAttendanceDate(date);
                                          const status = learnerRecords[dateKey];
                                          return (
                                            <td key={dateKey}>
                                              <button
                                                type="button"
                                                className={`course-attendance-mark${status ? ` is-${status.toLowerCase()}` : ''}`}
                                                aria-label={`${learner.name}: ${status || 'no record'} on ${date.toLocaleDateString()}; mark ${status === 'Present' ? 'absent' : 'present'}`}
                                                title={`${learner.name} · ${date.toLocaleDateString()} · ${status || 'Not marked'}`}
                                                onClick={() => markCourseAttendance(selectedLearnerCourse.id, learner.email, dateKey, learner)}
                                              >
                                                {status === 'Present' ? 'P' : status === 'Absent' ? 'A' : '—'}
                                              </button>
                                            </td>
                                          );
                                        })}
                                        <td>{presentCount}/{learnerAttendanceDates.length}</td>
                                      </tr>
                                    );
                                  })}
                                  {!selectedLearnerCohortStudents.length && <tr><td className="course-attendance-empty" colSpan={learnerAttendanceDates.length + 2}>No students are assigned to this cohort yet.</td></tr>}
                                </tbody>
                              </table>
                            </div>
                            <p className="course-local-note">Attendance is recorded by date for the selected week and saved in this browser.</p>
                          </>
                        )}
                        {learnerTab === 'activity' && (
                          <div className="learner-activity-panel">
                            {selectedLearnerActivities.map((item) => (
                              <div className="learner-activity-row" key={`${item.learner}-${item.activity}`}>
                                <span className="activity-kind">{item.kind}</span>
                                <span><strong>{item.learner}</strong><small>{item.activity}</small></span>
                                <time>{item.time}</time>
                              </div>
                            ))}
                            {!selectedLearnerActivities.length && <p className="course-workspace-empty">No recent activity is available for this cohort.</p>}
                          </div>
                        )}
                        {learnerTab === 'risk' && (
                          <div className="at-risk-alerts">
                            {selectedLearnerAtRisk.map((learner) => (
                              <div className="at-risk-alert-row" key={learner.email}>
                                <span><strong>{learner.name}</strong><small>{learner.course}</small></span>
                                <span>{[
                                  learner.activityDays >= 7 ? `Inactive ${learner.activityDays} days` : '',
                                  learner.failedQuizAttempts ? `${learner.failedQuizAttempts} failed quiz attempt${learner.failedQuizAttempts === 1 ? '' : 's'}` : '',
                                  learner.overdueAssignments ? `${learner.overdueAssignments} overdue assignment${learner.overdueAssignments === 1 ? '' : 's'}` : '',
                                  learner.progress < 40 ? `${learner.progress}% course progress` : '',
                                ].filter(Boolean).join(' · ')}</span>
                              </div>
                            ))}
                            {!selectedLearnerAtRisk.length && <p className="course-workspace-empty">No students in this cohort are currently flagged as at risk.</p>}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <>
              <div className="instructor-panel-heading" id="learners">
                <div><h2>Student progress &amp; attendance</h2><p>Completion, attendance, and students who may need support</p></div>
                <span className="instructor-review-filter"><span />{flaggedLearners.length} flagged</span>
                <a className="instructor-text-link" href="#learners">View all <Icon name="arrow" size={14} /></a>
              </div>
              <div style={{ display: 'flex', gap: 14, margin: '10px 0', color: '#737d91', fontSize: 9 }}>
                <span>Present today: <strong>{attendance.filter((record) => record.status === 'Present').length} / {attendance.length}</strong></span>
                <span>Needs support: <strong>{flaggedLearners.length}</strong></span>
                <span>Avg. video completion: <strong>{Math.round(learners.reduce((total, learner) => total + learner.videoCompletion, 0) / learners.length)}%</strong></span>
                <span>Discussion participation: <strong>{Math.round(learners.reduce((total, learner) => total + learner.discussions, 0) / learners.length)} posts / learner</strong></span>
              </div>
              <div className="at-risk-alerts">
                <strong>At-risk learner alerts</strong>
                {flaggedLearners.length === 0 && <span>No learners currently meet the alert criteria.</span>}
                {flaggedLearners.map((learner) => (
                  <div className="at-risk-alert-row" key={learner.email}>
                    <span><strong>{learner.name}</strong><small>{learner.course}</small></span>
                    <span>{[
                      learner.activityDays >= 7 ? `Inactive ${learner.activityDays} days` : '',
                      learner.failedQuizAttempts ? `${learner.failedQuizAttempts} failed quiz attempt${learner.failedQuizAttempts === 1 ? '' : 's'}` : '',
                      learner.overdueAssignments ? `${learner.overdueAssignments} overdue assignment${learner.overdueAssignments === 1 ? '' : 's'}` : '',
                      learner.progress < 40 ? `${learner.progress}% course progress` : '',
                    ].filter(Boolean).join(' · ')}</span>
                  </div>
                ))}
              </div>
              <div className="instructor-learner-list" style={visibleWhen('overview', 'progress-attendance')}>
                {learners.map((learner) => (
                  <div className="instructor-learner-row" key={learner.email}>
                    <span className={`instructor-learner-avatar avatar-${learner.color}`}>{learner.initials}</span>
                    <div className="learner-monitoring">
                      <div className="instructor-learner-row">
                        <div className="instructor-learner-info"><strong>{learner.name}</strong><span>{learner.course}</span></div>
                        <div className="learner-progress"><div className="instructor-progress-track"><span style={{ width: `${learner.progress}%` }} /></div><small>{learner.progress}%</small></div>
                        <span className="learner-last-active">{learner.activity}</span>
                        <span className={`learner-risk-status${flaggedLearners.includes(learner) ? ' is-at-risk' : ''}`}>{flaggedLearners.includes(learner) ? 'At risk' : 'On track'}</span>
                        <button type="button" className="submission-action" onClick={() => toggleAttendance(learner.email)} aria-label={`Mark ${learner.name} ${attendance.find((record) => record.email === learner.email)?.status === 'Present' ? 'absent' : 'present'}`}>
                          {attendance.find((record) => record.email === learner.email)?.status || 'Present'}
                        </button>
                      </div>
                      <div className="learner-engagement-grid">
                        <span>Modules</span>
                        <div className="module-progress-track" aria-label={`${learner.name} course modules`}>
                          {learner.moduleProgress.map((progress, index) => (
                            <span className="module-progress-segment" key={index} title={`Module ${index + 1}: ${progress}% complete`}>
                              <i style={{ width: `${progress}%` }} />
                            </span>
                          ))}
                        </div>
                        <span>Video {learner.videoCompletion}%</span>
                        <span>{learner.discussions} discussion posts</span>
                        <span>{learner.failedQuizAttempts} failed quizzes</span>
                        <span>{learner.overdueAssignments} overdue work</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="learner-activity-panel">
                <div className="learner-activity-heading"><strong>Recent learner activity</strong><span>Login recency · video completion · Q&amp;A</span></div>
                {learnerActivity.map((item) => (
                  <div className="learner-activity-row" key={`${item.learner}-${item.activity}`}>
                    <span className="activity-kind">{item.kind}</span>
                    <span><strong>{item.learner}</strong><small>{item.activity}</small></span>
                    <time>{item.time}</time>
                  </div>
                ))}
              </div>
              <div className="video-heatmap-panel">
                <div className="learner-activity-heading"><strong>Video completion activity</strong><span>Sample activity over the last 7 days</span></div>
                <div className="video-heatmap">
                  {[
                    { day: 'Mon', values: [5, 3, 1, 0] },
                    { day: 'Tue', values: [4, 2, 1, 0] },
                    { day: 'Wed', values: [5, 4, 2, 1] },
                    { day: 'Thu', values: [3, 3, 1, 0] },
                    { day: 'Fri', values: [4, 2, 0, 0] },
                    { day: 'Sat', values: [2, 1, 1, 0] },
                    { day: 'Sun', values: [1, 0, 0, 0] },
                  ].map((day) => (
                    <div className="video-heatmap-day" key={day.day}>
                      <span>{day.day}</span>
                      {day.values.map((level, index) => <i className={`heat-level-${level}`} key={`${day.day}-${index}`} title={`${day.day} activity level ${level}`} />)}
                    </div>
                  ))}
                </div>
              </div>
              <p style={{ margin: '10px 0 0', color: '#9ba2b1', fontSize: 9 }}>Activity, engagement, alerts, and attendance are illustrative records for this dashboard; live course telemetry is not connected.</p>
                </>
              )}
            </article>

            <article className="instructor-panel instructor-announcements-panel" id="announcements" style={visibleWhen('overview', 'announcements')}>
              <div className="instructor-panel-heading">
                <div><h2>Class announcements</h2><p>Keep learners informed and on track</p></div>
                <button className="instructor-icon-add" type="button" aria-label="Create announcement" onClick={() => setShowAnnouncementForm((visible) => !visible)}><Icon name={showAnnouncementForm ? 'close' : 'plus'} size={17} /></button>
              </div>
              {showAnnouncementForm && (
                <form className="announcement-form" onSubmit={postAnnouncement}>
                  <label htmlFor="announcement-message">Announcement</label>
                  <textarea id="announcement-message" rows="3" maxLength="240" placeholder="Share an update, reminder, or resource…" value={announcement} onChange={(event) => setAnnouncement(event.target.value)} required />
                  <div className="announcement-targets">
                    <label>Course
                      <select value={announcementCourse} onChange={(event) => setAnnouncementCourse(event.target.value)}>
                        <option value="all">All courses</option>
                        {courses.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}
                      </select>
                    </label>
                    <label>Cohort
                      <select value={announcementCohort} onChange={(event) => setAnnouncementCohort(event.target.value)}>
                        <option value="all">All cohorts</option><option>Cohort A</option><option>Cohort B</option>
                      </select>
                    </label>
                    <label>Schedule for
                      <input type="datetime-local" value={announcementSchedule} onChange={(event) => setAnnouncementSchedule(event.target.value)} />
                    </label>
                  </div>
                  <fieldset className="announcement-channels">
                    <legend>Delivery channels (configured locally only)</legend>
                    {[
                      ['system', 'System message'],
                      ['email', 'Email alert'],
                      ['push', 'Push notification'],
                    ].map(([value, label]) => (
                      <label key={value}>
                        <input type="checkbox" checked={announcementChannels.includes(value)} onChange={() => toggleAnnouncementChannel(value)} />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                  <div><span>{announcement.length}/240</span><button type="submit" disabled={!announcement.trim()}><Icon name="send" size={14} /> Save announcement</button></div>
                  {announcementMessage && <p className="announcement-feedback" role="status">{announcementMessage}</p>}
                </form>
              )}
              {!showAnnouncementForm && announcementMessage && <p className="announcement-feedback" role="status">{announcementMessage}</p>}
              <div className="announcement-list">
                {announcements.map((item) => (
                  <article className="announcement-item" key={item.id}>
                    <span className="announcement-bullet"><Icon name="send" size={14} /></span>
                    <div><strong>{item.title}</strong><span>{item.audience} · {item.time}</span><small>{item.status}{item.channels ? ` · ${item.channels.join(', ')}` : ''}</small></div>
                  </article>
                ))}
              </div>
              <a className="instructor-announcement-link" href="#announcements" onClick={() => setShowAnnouncementForm(true)}>Write an announcement <Icon name="arrow" size={14} /></a>
            </article>

            <article className="instructor-panel instructor-finance-panel" id="financial-overview" style={visibleWhen('overview', 'financial-overview')}>
              <div className="instructor-panel-heading">
                <div><h2>Revenue &amp; payouts</h2><p>Course sales, subscriptions, refunds, and transaction activity</p></div>
                <span className="finance-sample-label">Illustrative data</span>
              </div>
              <div className="finance-summary-grid">
                <div><span>Sample gross revenue</span><strong>KES {sampleRevenue.reduce((total, row) => total + row.revenue, 0).toLocaleString()}</strong></div>
                <div><span>Coupon uses</span><strong>{sampleRevenue.reduce((total, row) => total + row.coupons, 0)}</strong></div>
                <div><span>Sample refunds</span><strong>{sampleRevenue.reduce((total, row) => total + row.refunds, 0)}</strong></div>
                <div><span>Subscription renewals</span><strong>{sampleRevenue.reduce((total, row) => total + row.renewals, 0)}</strong></div>
              </div>
              <div className="finance-table-wrap">
                <table className="finance-table">
                  <thead><tr><th>COURSE</th><th>REVENUE</th><th>COUPONS</th><th>REFUNDS</th><th>RENEWALS</th></tr></thead>
                  <tbody>
                    {sampleRevenue.map((row) => (
                      <tr key={row.course}><td>{row.course}</td><td>KES {row.revenue.toLocaleString()}</td><td>{row.coupons}</td><td>{row.refunds}</td><td>{row.renewals}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="payout-settings-panel">
                <strong>Payout &amp; banking settings</strong>
                <span>Bank account setup, tax documents, and payout statements are unavailable until a secure payments service is connected. No banking details are collected here.</span>
                <button className="submission-action" type="button" onClick={() => setFinanceMessage('Payout settings are unavailable because no payment provider is connected.')}>Check payout availability</button>
                {financeMessage && <small role="status">{financeMessage}</small>}
              </div>
              <div className="finance-transactions">
                <strong>Recent transactions</strong>
                {sampleTransactions.map((transaction) => (
                  <div className="finance-transaction-row" key={transaction.id}>
                    <span><strong>{transaction.description}</strong><small>{transaction.id} · {transaction.date}</small></span>
                    <span className={transaction.amount < 0 ? 'is-refund' : ''}>{transaction.amount < 0 ? '−' : ''}KES {Math.abs(transaction.amount).toLocaleString()}</span>
                    <small>{transaction.status}</small>
                  </div>
                ))}
              </div>
              <p className="course-local-note">Revenue and transactions above are illustrative only. No live sales, coupon, refund, subscription, banking, or payout data is connected.</p>
            </article>

            <article className="instructor-panel instructor-settings-panel" id="instructor-settings" style={visibleWhen('overview', 'instructor-settings')}>
              <div className="instructor-panel-heading">
                <div><h2>Instructor profile &amp; preferences</h2><p>Public profile, branding, alerts, and integration status</p></div>
              </div>
              <form className="instructor-settings-form" onSubmit={saveInstructorSettings}>
                <label>Public instructor bio
                  <textarea rows="4" maxLength="500" value={instructorBio} onChange={(event) => setInstructorBio(event.target.value)} placeholder="Introduce your teaching background and areas of expertise." />
                  <small>{instructorBio.length}/500 · stored in this browser only</small>
                </label>
                <label className="instructor-brand-setting">Dashboard brand color
                  <span><input type="color" value={brandColor} onChange={(event) => setBrandColor(event.target.value)} /> <code>{brandColor}</code></span>
                </label>
                <fieldset className="instructor-notification-settings">
                  <legend>Notification preferences</legend>
                  {[
                    ['grading', 'Grading reminders'],
                    ['discussions', 'Discussion questions'],
                    ['sessions', 'Live session reminders'],
                  ].map(([key, label]) => (
                    <label key={key}><input type="checkbox" checked={notificationPreferences[key]} onChange={(event) => setNotificationPreferences((current) => ({ ...current, [key]: event.target.checked }))} />{label}</label>
                  ))}
                </fieldset>
                <div className="instructor-integration-status">
                  <strong>Third-party integrations</strong>
                  <span>Zoom, Teams, streaming, payment, and API integrations are not connected. Integration keys must be configured securely on the server and are not requested or stored in this dashboard.</span>
                </div>
                <button className="submission-mark-reviewed" type="submit">Save preferences</button>
                {settingsMessage && <p className="settings-feedback" role="status">{settingsMessage}</p>}
              </form>
            </article>
          </section>

          <section className="instructor-main-grid" id="live-discussions" style={{ ...visibleWhen('overview', 'schedule', 'live-discussions'), gridTemplateColumns: activeSection === 'overview' ? undefined : 'minmax(0, 1fr)' }}>
            <article className="instructor-panel" style={visibleWhen('overview', 'schedule', 'live-discussions')}>
              <div className="instructor-panel-heading">
                <div><h2>Live class manager</h2><p>Prepare Zoom or Google Meet session details</p></div>
                <a className="instructor-text-link" href="#schedule">Upcoming classes <Icon name="arrow" size={13} /></a>
              </div>
              <form onSubmit={createLiveSession} style={{ display: 'grid', gap: 9, marginTop: 14 }}>
                <label style={{ display: 'grid', gap: 5, color: '#737d91', fontSize: 10 }}>
                  Session title
                  <input value={sessionTitle} onChange={(event) => setSessionTitle(event.target.value)} placeholder="e.g. Revision and questions" required style={{ minHeight: 34, padding: '0 9px', border: '1px solid #e9ebf1', borderRadius: 7, color: '#46516a' }} />
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}>
                  <label style={{ display: 'grid', flex: '1 1 150px', gap: 5, color: '#737d91', fontSize: 10 }}>
                    Course
                    <select value={sessionCourse} onChange={(event) => setSessionCourse(event.target.value)} style={{ minHeight: 34, border: '1px solid #e9ebf1', borderRadius: 7, padding: '0 8px', background: '#fff', color: '#46516a' }}>
                      {courses.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}
                    </select>
                  </label>
                  <label style={{ display: 'grid', flex: '1 1 150px', gap: 5, color: '#737d91', fontSize: 10 }}>
                    Date and time
                    <input type="datetime-local" value={sessionTime} onChange={(event) => setSessionTime(event.target.value)} required style={{ minHeight: 34, padding: '0 7px', border: '1px solid #e9ebf1', borderRadius: 7, color: '#46516a' }} />
                  </label>
                  <label style={{ display: 'grid', flex: '1 1 150px', gap: 5, color: '#737d91', fontSize: 10 }}>
                    Classroom type
                    <select value={sessionPlatform} onChange={(event) => setSessionPlatform(event.target.value)} style={{ minHeight: 34, border: '1px solid #e9ebf1', borderRadius: 7, padding: '0 8px', background: '#fff', color: '#46516a' }}>
                      <option>Zoom</option><option>Microsoft Teams</option><option>Google Meet</option><option>Live stream</option><option>External classroom</option>
                    </select>
                  </label>
                </div>
                <label style={{ display: 'grid', gap: 5, color: '#737d91', fontSize: 10 }}>
                  {sessionPlatform === 'Live stream' ? 'Stream or recording URL' : `${sessionPlatform} room URL`}
                  <input type="url" value={sessionLink} onChange={(event) => setSessionLink(event.target.value)} placeholder="https://..." style={{ minHeight: 34, padding: '0 9px', border: '1px solid #e9ebf1', borderRadius: 7, color: '#46516a' }} />
                </label>
                <button className="submission-mark-reviewed" type="submit" style={{ justifySelf: 'start' }}>Add session draft</button>
                {sessionMessage && <p role="status" style={{ margin: 0, color: '#6655c5', fontSize: 9 }}>{sessionMessage}</p>}
              </form>
              <div style={{ display: 'grid', gap: 7, marginTop: 14 }}>
                <strong style={{ color: '#48526a', fontSize: 10 }}>Scheduled drafts ({liveSessions.length})</strong>
                {sessionStorageError && <span role="alert" style={{ color: '#b63e50', fontSize: 9 }}>{sessionStorageError}</span>}
                {liveSessions.length === 0 && <span style={{ color: '#9ba2b1', fontSize: 9 }}>No new session drafts yet.</span>}
                {liveSessions.map((session) => (
                  <div key={session.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 7, padding: '8px 9px', border: '1px solid #eff0f5', borderRadius: 8, color: '#626d82', fontSize: 9 }}>
                    <span><strong>{session.title}</strong><small style={{ display: 'block', marginTop: 2, color: '#9ba2b1' }}>{courseTitle(session.courseId)} · {session.platform} · {new Date(session.time).toLocaleString()}</small></span>
                    {session.link ? <a className="instructor-text-link" href={session.link} target="_blank" rel="noopener noreferrer">Launch classroom <Icon name="arrow" size={12} /></a> : <span style={{ color: '#9ba2b1' }}>Room link not set</span>}
                  </div>
                ))}
              </div>
              <div className="past-session-list">
                <strong>Past sessions &amp; recordings</strong>
                {pastSessions.map((session) => (
                  <div className="past-session-row" key={session.title}>
                    <span><strong>{session.title}</strong><small>{courseTitle(session.courseId)} · {session.date.toLocaleDateString()}</small></span>
                    <span>{session.recording}</span>
                  </div>
                ))}
              </div>
              <p style={{ margin: '10px 0 0', color: '#9ba2b1', fontSize: 9 }}>Session drafts are saved in this browser and appear in the class calendar. They do not send invitations; launch opens only the room URL you supplied.</p>
            </article>

            <article className="instructor-panel instructor-calendar-panel" style={visibleWhen('schedule')}>
              <div className="instructor-panel-heading">
                <div><h2>Class schedule</h2><p>Browse past, current, and upcoming sessions by month</p></div>
              </div>
              <ClassSessionCalendar sessions={calendarSessions} />
            </article>

            <article className="instructor-panel" style={visibleWhen('overview', 'live-discussions')}>
              <div className="instructor-panel-heading">
                <div><h2>Q&amp;A &amp; discussion inbox</h2><p>Moderate questions, flagged posts, and thread approvals</p></div>
                <label className="discussion-filter">Filter
                  <select value={discussionFilter} onChange={(event) => setDiscussionFilter(event.target.value)}>
                    <option value="all">All threads</option><option value="open">Open</option><option value="pending">Pending approval</option><option value="flagged">Flagged</option><option value="resolved">Resolved</option>
                  </select>
                </label>
              </div>
              <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
                {filteredDiscussions.map((discussion) => (
                  <article key={discussion.id} style={{ padding: 10, border: '1px solid #eff0f5', borderRadius: 9 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'grid', gap: 4 }}>
                        <strong style={{ color: '#48526a', fontSize: 10 }}>{discussion.author}</strong>
                        <span style={{ color: '#9ba2b1', fontSize: 8 }}>{discussion.course} · {discussion.cohort}</span>
                      </div>
                      <span className={`discussion-state${discussion.flagged ? ' is-flagged' : ''}`}>{discussion.flagged ? 'Flagged · ' : ''}{discussion.status}</span>
                    </div>
                    <p style={{ margin: '8px 0', color: '#626d82', fontSize: 10 }}>{discussion.message}</p>
                    <div className="discussion-actions">
                      {discussion.status === 'Pending approval' && <button type="button" className="submission-action" onClick={() => moderateDiscussion(discussion.id, 'approve')}>Approve thread</button>}
                      <button type="button" className="submission-action" onClick={() => moderateDiscussion(discussion.id, discussion.status === 'Resolved' ? 'reopen' : 'resolve')}>{discussion.status === 'Resolved' ? 'Reopen' : 'Resolve'}</button>
                      <button type="button" className="submission-action" onClick={() => moderateDiscussion(discussion.id, 'flag')}>{discussion.flagged ? 'Remove flag' : 'Flag post'}</button>
                    </div>
                  </article>
                ))}
                {filteredDiscussions.length === 0 && <span style={{ color: '#9ba2b1', fontSize: 9 }}>No threads match this filter.</span>}
              </div>
              <p style={{ margin: '10px 0 0', color: '#9ba2b1', fontSize: 9 }}>Moderation changes are temporary dashboard records; live forum notifications are not connected.</p>
            </article>
          </section>

            </div>
            <aside className="instructor-overview-sidebar" aria-label="Upcoming classes" style={visibleWhen('overview')}>
              <article className="instructor-panel instructor-sessions-panel" id="schedule">
                <div className="instructor-panel-heading">
                  <div><h2>Upcoming classes</h2><p>Your next live learning sessions</p></div>
                  <a className="instructor-text-link" href="#schedule">Full schedule <Icon name="arrow" size={14} /></a>
                </div>
                <div className="instructor-session-list">
                  {upcomingSessions.slice(0, 3).map((session, index) => (
                    <article className={`instructor-session session-${session.color || 'violet'}`} key={`${session.title}-${session.date.toISOString()}`}>
                      <div className="instructor-session-date"><strong>{session.date.toLocaleDateString('en', { day: '2-digit' })}</strong><span>{session.date.toLocaleDateString('en', { month: 'short' }).toUpperCase()}</span></div>
                      <div className="instructor-session-details"><strong>{session.title}</strong><span>{session.course}</span><small><Icon name="clock" size={13} />{session.date.toLocaleString()}</small></div>
                      {index === 0 && <span className="session-today">NEXT</span>}
                    </article>
                  ))}
                </div>
                {nextSession && <div className="session-note"><span className="session-note-dot" /><span>Next session <strong>{nextSession.date.toLocaleString()}</strong></span></div>}
              </article>
            </aside>
          </div>
          <footer className="instructor-footer">© {new Date().getFullYear()} AReL Campus <span>Helping every learner move forward.</span></footer>
            </>
          )}
        </div>
      </main>

      {selectedSubmission && (
        <div className="submission-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedSubmission(null); }}>
          <section className="submission-modal" role="dialog" aria-modal="true" aria-labelledby="submission-modal-title">
            <div className="submission-modal-heading"><div><span className="instructor-eyebrow">LEARNER SUBMISSION</span><h2 id="submission-modal-title">{selectedSubmission.assignment}</h2></div><button className="instructor-icon-add" type="button" aria-label="Close submission" onClick={() => setSelectedSubmission(null)}><Icon name="close" size={17} /></button></div>
            <p className="submission-modal-byline">Submitted by <strong>{selectedSubmission.learner}</strong> in {selectedSubmission.course} · {selectedSubmission.submitted}</p>
            <div className="submission-review-layout">
              <div className="submission-review-evidence">
                <h3>Submission</h3>
                <div className="submission-preview">
                  <span className="submission-file-icon"><Icon name="clipboard" size={20} /></span>
                  <div>
                    <strong>{selectedSubmission.file?.originalName || (selectedSubmission.responseText ? 'Written response' : `${selectedSubmission.assignment}.pdf`)}</strong>
                    <small>{selectedSubmission.file ? `${Math.max(1, Math.round(selectedSubmission.file.size / 1024))} KB · Learner attachment` : selectedSubmission.responseText ? 'Written response' : 'Sample file record · preview integration unavailable'}</small>
                  </div>
                  {selectedSubmission.file
                    ? <span className="submission-file-status"><Icon name="check" size={14} /> Received</span>
                    : selectedSubmission.serverId && <span className="submission-file-status"><Icon name="check" size={14} /> Received</span>}
                </div>
                {selectedSubmission.responseText && <p className="submission-response-copy">{selectedSubmission.responseText}</p>}
                <div className="submission-rubric">
                  <strong>Rubric criteria</strong>
                  {selectedSubmission.rubricCriteria?.length ? selectedSubmission.rubricCriteria.map((criterion) => {
                    const rubricScore = selectedSubmission.rubricScores.find((item) => item.criterionId === criterion.id);
                    return (
                      <label key={criterion.id}>
                        {criterion.label}{criterion.performanceLevels?.length ? ' · competency level' : ` · ${criterion.maxScore} points`}
                        {criterion.description && <small>{criterion.description}</small>}
                        {criterion.performanceLevels?.length ? (
                          <select
                            value={rubricScore?.levelKey || ''}
                            disabled={selectedSubmission.readOnly}
                            onChange={(event) => setSelectedSubmission((current) => ({
                              ...current,
                              rubricScores: [
                                ...(current.rubricScores || []).filter((item) => item.criterionId !== criterion.id),
                                ...(event.target.value ? [{ criterionId: criterion.id, levelKey: event.target.value }] : []),
                              ],
                              gradeError: '',
                            }))}
                          >
                            <option value="">Not assessed</option>
                            {criterion.performanceLevels.map((level) => <option key={level.key} value={level.key}>{level.label}</option>)}
                          </select>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            max={criterion.maxScore}
                            step="1"
                            value={rubricScore?.score ?? ''}
                            disabled={selectedSubmission.readOnly}
                            onChange={(event) => setSelectedSubmission((current) => ({
                              ...current,
                              rubricScores: [
                                ...(current.rubricScores || []).filter((item) => item.criterionId !== criterion.id),
                                { criterionId: criterion.id, score: event.target.value },
                              ],
                              gradeError: '',
                            }))}
                          />
                        )}
                        {rubricScore?.levelKey && criterion.performanceLevels?.find((level) => level.key === rubricScore.levelKey)?.description
                          && <small>{criterion.performanceLevels.find((level) => level.key === rubricScore.levelKey).description}</small>}
                      </label>
                    );
                  }) : <p>No custom rubric is configured for this activity.</p>}
                </div>
              </div>
              <div className="submission-review-scoring">
                <h3>Score &amp; feedback</h3>
                <label className="feedback-label" htmlFor="instructor-score">Overall score (%) · optional</label>
                <input id="instructor-score" type="number" min="0" max="100" value={selectedSubmission.score} disabled={selectedSubmission.readOnly} onChange={(event) => setSelectedSubmission((current) => ({ ...current, score: event.target.value, gradeError: '' }))} style={{ width: 110, minHeight: 34, padding: '0 9px', border: '1px solid #e9ebf1', borderRadius: 7, color: '#46516a' }} />
                {selectedSubmission.gradeError && <p role="alert" style={{ margin: '5px 0 0', color: '#b14e4e', fontSize: 9 }}>{selectedSubmission.gradeError}</p>}
                <label className="feedback-label" htmlFor="instructor-feedback">Feedback notes</label>
                <textarea id="instructor-feedback" className="instructor-feedback" rows="6" placeholder="Add constructive feedback for this learner…" value={selectedSubmission.feedback} onChange={(event) => setSelectedSubmission((current) => ({ ...current, feedback: event.target.value }))} disabled={selectedSubmission.readOnly} />
              </div>
            </div>
            {selectedSubmission.readOnly && (selectedSubmission.score !== '' || selectedSubmission.feedback) && (
              <p style={{ margin: '8px 0 0', color: '#737d91', fontSize: 9 }}>Saved score and feedback are displayed from this dashboard session.</p>
            )}
            <div className="submission-modal-actions"><button type="button" className="submission-cancel" onClick={() => setSelectedSubmission(null)}>Close</button>{!selectedSubmission.readOnly && <button type="button" className="submission-mark-reviewed" onClick={() => markReviewed(selectedSubmission.id)}><Icon name="check" size={16} /> Save feedback &amp; review</button>}</div>
          </section>
        </div>
      )}
    </div>
  );
}

export default InstructorDashboard;
