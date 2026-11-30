import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PaymentForm from '../../PaymentForm';
import FloatingChatBot from '../../components/FloatingChatBot';
import ProfileEditor from '../../components/ProfileEditor';
import { cbcLearningBands, getCbcBandForGrade, isCbcSubjectCourse } from '../../utils/cbcCurriculum';
import {
  courseCatalogStorageKey,
  courseCatalogUpdatedEvent,
  normalizeCourseHierarchy,
  readStoredArray,
  studentEnrollmentsStorageKey,
  writeStoredArray,
} from '../../utils/courseCatalog';
import learningApi, { getLearningApiError } from '../../utils/learningApi';
import {
  cacheOfflineCourse,
  cacheOfflineEnrollments,
  offlineQueueChangeEvent,
  offlineSubmissionSyncedEvent,
  queueSubmission,
  readQueuedSubmissions,
  readOfflineCourses,
  readOfflineEnrollments,
  syncQueuedSubmissions,
} from '../../utils/offlineSubmissionQueue';
import './StudentDashboard.css';

const schedule = [];

const navigation = [
  { label: 'Dashboard', icon: 'home' },
  { label: 'My courses', icon: 'book' },
  { label: 'Explore courses', icon: 'search' },
  { label: 'Class sessions', icon: 'calendar' },
  { label: 'Submissions', icon: 'upload' },
  { label: 'My Portfolio', icon: 'chart' },
  { label: 'Notifications & messages', icon: 'bell' },
  { label: 'Group', icon: 'people' },
  { label: 'Payment', icon: 'payment' },
  { label: 'Certificates', icon: 'certificate' },
];

const courseNavigation = ['Home', 'Content', 'Activities', 'Learning materials', 'Classlist', 'Grades', 'Help'];
const evidenceTypeLabels = {
  written: 'Written response',
  quiz: 'Quiz',
  practical: 'Practical task',
  project: 'Project',
  oral: 'Oral explanation',
  audio: 'Audio recording',
  observation: 'Teacher observation',
  reflection: 'Learner reflection',
  portfolio: 'Portfolio item',
  photo: 'Photo evidence',
  video: 'Video evidence',
};

const assignments = [];
const learningMaterials = [];

const studentMessages = [
  { id: 'teacher-cbc', sender: 'Your instructor', subject: 'CBC subject materials', message: 'Published subject materials and activities will appear in your CBC courses.', type: 'Teacher message' },
  { id: 'school-term', sender: 'TusomeTec Academy', subject: 'Learning term reminder', message: 'Check your upcoming deadlines and class schedule for this week.', type: 'Institution announcement' },
  { id: 'submission-alert', sender: 'System alert', subject: 'Assignment submission', message: 'Your submitted work will appear in Submissions while it is awaiting review.', type: 'System alert' },
];

const studyGroups = [];

function Icon({ name, size = 20 }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z" /><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    chart: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 5-6" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4" /><path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2" /></>,
    people: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    payment: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M7 15h3" /></>,
    certificate: <><circle cx="12" cy="8" r="6" /><path d="m8.2 13-1.1 8L12 18l4.9 3-1.1-8" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    play: <path d="m9 6 10 6-10 6z" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  };

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function TestDashboard() {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState('Dashboard');
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user_data') || '{}'));
  const firstName = user.name?.trim().split(/\s+/)[0] || 'Student';
  const studentUserId = String(user.id || user._id || '');
  const learnerGrade = Number(user.grade);
  const learnerBand = getCbcBandForGrade(learnerGrade);
  const studentCbcBands = learnerBand ? [learnerBand] : cbcLearningBands;
  const learningBand = learnerBand?.id === 'lower-primary'
    ? 'lower-primary'
    : learnerBand?.id === 'upper-primary' ? 'upper-primary' : learnerBand ? 'junior-school' : 'unplaced';
  const [instructorCourses, setInstructorCourses] = useState(() => readStoredArray(courseCatalogStorageKey).map(normalizeCourseHierarchy));
  const [serverCourses, setServerCourses] = useState([]);
  const [serverEnrollments, setServerEnrollments] = useState([]);
  const [courseApiError, setCourseApiError] = useState('');
  const [enrollmentApiError, setEnrollmentApiError] = useState('');
  const [enrolledCourses, setEnrolledCourses] = useState(() => [
    ...readStoredArray(studentEnrollmentsStorageKey).filter((title) => (
      typeof title === 'string' && isCbcSubjectCourse({ title })
    )),
  ]);
  const [courseStorageError, setCourseStorageError] = useState('');
  const [sessionReminders, setSessionReminders] = useState([]);
  const [joinedGroups, setJoinedGroups] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedTopic, setSelectedTopic] = useState({ unitIndex: 0, moduleIndex: 0, topicIndex: 0 });
  const [activeCourseTab, setActiveCourseTab] = useState('Content');
  const [activeActivitySection, setActiveActivitySection] = useState('Assignments');
  const [activityMenuOpen, setActivityMenuOpen] = useState(false);
  const [readMessages, setReadMessages] = useState([]);
  const [studentCourseActivities, setStudentCourseActivities] = useState({});
  const [studentCourseActivityLoading, setStudentCourseActivityLoading] = useState(false);
  const [studentCourseActivityError, setStudentCourseActivityError] = useState('');
  const [studentCourseResponses, setStudentCourseResponses] = useState({});
  const [studentCourseResponseLoading, setStudentCourseResponseLoading] = useState(false);
  const [studentCourseResponseError, setStudentCourseResponseError] = useState('');
  const [studentSubmissionPageLoading, setStudentSubmissionPageLoading] = useState(false);
  const [studentActivityFeedback, setStudentActivityFeedback] = useState({});
  const [studentQuizAnswers, setStudentQuizAnswers] = useState({});
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [offlineSavingCourse, setOfflineSavingCourse] = useState(false);
  const [offlineSavedCourseIds, setOfflineSavedCourseIds] = useState([]);
  const [offlineSyncMessage, setOfflineSyncMessage] = useState('');
  const [offlineSyncError, setOfflineSyncError] = useState('');
  const instructorCourseSource = [
    ...serverCourses,
    ...instructorCourses.filter((course) => !serverCourses.some((remoteCourse) => (
      remoteCourse.catalogId === course.catalogId || remoteCourse.title === course.title
    ))),
  ];
  const publishedInstructorCourses = instructorCourseSource
    .filter((course) => course.status === 'published'
      && course.visibility === 'Public'
      && isCbcSubjectCourse(course)
      && (user.grade
        ? course.grade == null || Number(course.grade) === Number(user.grade)
        : course.grade == null))
    .map((course) => {
      const normalizedCourse = normalizeCourseHierarchy(course);
      return {
        ...normalizedCourse,
        progress: 0,
        color: course.color === 'violet' ? 'purple' : course.color === 'amber' ? 'orange' : course.color,
        initials: course.initials || course.title.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase(),
      };
    });
  const courseCatalog = publishedInstructorCourses;
  const activeCourse = courseCatalog.find((course) => course.title === selectedCourse);
  const activeCourseCatalogId = activeCourse?.catalogId;
  const activeCourseServerEnrolled = activeCourseCatalogId
    ? serverEnrollments.some((enrollment) => enrollment.course?.catalogId === activeCourseCatalogId)
    : false;
  const cbcEnrollmentCatalogIds = [...new Set(serverEnrollments
    .filter((enrollment) => isCbcSubjectCourse(enrollment.course))
    .map((enrollment) => enrollment.course?.catalogId)
    .filter(Boolean))];
  const serverEnrollmentCatalogIdsKey = JSON.stringify(cbcEnrollmentCatalogIds);
  const isEnrolledInCourse = (course) => (
    course.catalogId
      ? serverEnrollments.some((enrollment) => enrollment.course?.catalogId === course.catalogId)
      : enrolledCourses.includes(course.title)
  );
  const getPublishedSubjectCourses = (subject) => publishedInstructorCourses.filter((course) => (
    (course.learningArea || '').trim().toLowerCase() === subject.toLowerCase()
    || course.title.toLowerCase().startsWith(`${subject.toLowerCase()} - grade `)
  ));
  const enrolledCbcSubjects = studentCbcBands.flatMap((band) => band.subjects.map((subject) => ({
    band,
    subject,
    course: getPublishedSubjectCourses(subject).find(isEnrolledInCourse),
  })).filter((item) => item.course));

  useEffect(() => {
    let active = true;
    const refreshQueueCount = async () => {
      try {
        const queued = await readQueuedSubmissions(studentUserId);
        if (active) {
          setOfflineQueueCount(queued.length);
          const issue = queued.find((item) => item.lastError);
          if (issue) setOfflineSyncError(`A saved submission needs attention: ${issue.lastError}. It remains on this device; correct the issue or contact your teacher.`);
        }
      } catch (error) {
        console.error('Could not read locally queued learner work.', error);
        if (active) setOfflineSyncError('Saved offline work could not be read from this device.');
      }
    };
    const syncOfflineWork = async () => {
      if (!navigator.onLine || !localStorage.getItem('jwt_token')) return;
      setOfflineSyncError('');
      try {
        const result = await syncQueuedSubmissions(learningApi, studentUserId);
        if (active && result.synced) setOfflineSyncMessage(`${result.synced} saved item${result.synced === 1 ? '' : 's'} synced.`);
      } catch (error) {
        console.error('Could not synchronize locally queued learner work.', error);
        if (active) setOfflineSyncError('Offline work is still saved on this device, but could not be synchronized.');
      } finally {
        if (active) await refreshQueueCount();
      }
    };
    const handleQueueChange = (event) => {
      if (active && event.detail?.userId === studentUserId) setOfflineQueueCount(event.detail?.count || 0);
    };
    const handleOnline = () => {
      if (active) setIsOnline(true);
      syncOfflineWork();
    };
    const handleOffline = () => {
      if (active) setIsOnline(false);
    };
    const handleSubmissionSynced = (event) => {
      const { catalogId, submission } = event.detail || {};
      if (!catalogId || !submission || !active) return;
      setStudentCourseResponses((current) => {
        const responses = current[catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
        if (responses.submissions.some((item) => item.id === submission.id)) return current;
        return {
          ...current,
          [catalogId]: { ...responses, submissions: [submission, ...(responses.submissions || [])] },
        };
      });
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(offlineQueueChangeEvent, handleQueueChange);
    window.addEventListener(offlineSubmissionSyncedEvent, handleSubmissionSynced);
    refreshQueueCount();
    syncOfflineWork();
    readOfflineCourses(studentUserId).then((cachedCourses) => {
      if (active) {
        setOfflineSavedCourseIds(cachedCourses.map((course) => course.catalogId).filter(Boolean));
        setServerCourses(cachedCourses);
      }
    }).catch((error) => {
      console.error('Could not read saved lesson content.', error);
      if (active) setOfflineSyncError('Saved lesson content could not be read from this device.');
    });
    readOfflineEnrollments(studentUserId).then((cachedEnrollments) => {
      if (active && cachedEnrollments.length) setServerEnrollments(cachedEnrollments);
    }).catch((error) => {
      console.error('Could not read saved course enrollments.', error);
    });
    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(offlineQueueChangeEvent, handleQueueChange);
      window.removeEventListener(offlineSubmissionSyncedEvent, handleSubmissionSynced);
    };
  }, [studentUserId]);

  useEffect(() => {
    const syncCourseCatalog = () => setInstructorCourses(readStoredArray(courseCatalogStorageKey).map(normalizeCourseHierarchy));
    const syncEnrollments = (event) => {
      if (event.key === studentEnrollmentsStorageKey) {
        setEnrolledCourses([
          ...readStoredArray(studentEnrollmentsStorageKey).filter((title) => (
            typeof title === 'string' && isCbcSubjectCourse({ title })
          )),
        ]);
      }
    };
    window.addEventListener(courseCatalogUpdatedEvent, syncCourseCatalog);
    window.addEventListener('storage', syncCourseCatalog);
    window.addEventListener('storage', syncEnrollments);
    return () => {
      window.removeEventListener(courseCatalogUpdatedEvent, syncCourseCatalog);
      window.removeEventListener('storage', syncCourseCatalog);
      window.removeEventListener('storage', syncEnrollments);
    };
  }, []);
  useEffect(() => {
    let active = true;
    if (!localStorage.getItem('jwt_token')) return () => { active = false; };

    learningApi.get('/api/learning/courses/public')
      .then(({ data }) => {
        if (active) {
          setServerCourses(Array.isArray(data.courses) ? data.courses : []);
          setCourseApiError('');
        }
      })
      .catch((error) => {
        console.error('Could not load published courses from the server.', error);
        if (active) setCourseApiError(getLearningApiError(error, 'Published courses could not be loaded from the server.'));
      });

    learningApi.get('/api/learning/enrollments')
      .then(({ data }) => {
        if (active) {
          setServerEnrollments(Array.isArray(data.enrollments) ? data.enrollments : []);
          cacheOfflineEnrollments(studentUserId, Array.isArray(data.enrollments) ? data.enrollments : []).catch((error) => {
            console.error('Could not cache learner enrollment data.', error);
          });
          setEnrollmentApiError('');
        }
      })
      .catch((error) => {
        console.error('Could not load course enrollments from the server.', error);
        if (active) setEnrollmentApiError(getLearningApiError(error, 'Course enrollments could not be loaded from the server.'));
      });

    return () => { active = false; };
  }, [studentUserId]);
  useEffect(() => {
    if (activeSection !== 'Course modules' || activeCourseTab !== 'Activities') return undefined;
    if (!activeCourseCatalogId) {
      setStudentCourseActivityLoading(false);
      setStudentCourseResponseLoading(false);
      return undefined;
    }
    if (!activeCourseServerEnrolled) {
      setStudentCourseActivities((current) => ({ ...current, [activeCourseCatalogId]: [] }));
      setStudentCourseResponses((current) => ({ ...current, [activeCourseCatalogId]: { submissions: [], quizAttempts: [], discussionPosts: [] } }));
      setStudentCourseActivityError('');
      setStudentCourseResponseError('');
      setStudentCourseActivityLoading(false);
      setStudentCourseResponseLoading(false);
      return undefined;
    }

    let active = true;
    setStudentCourseActivityLoading(true);
    setStudentCourseResponseLoading(true);
    setStudentCourseResponseError('');
    learningApi.get(`/api/learning/courses/${encodeURIComponent(activeCourseCatalogId)}/activities`)
      .then(({ data }) => {
        if (active) {
          setStudentCourseActivities((current) => ({
            ...current,
            [activeCourseCatalogId]: Array.isArray(data.activities) ? data.activities : [],
          }));
          setStudentCourseActivityError('');
        }
      })
      .catch((error) => {
        console.error('Could not load published activities for this course.', error);
        if (active) setStudentCourseActivityError(getLearningApiError(error, 'Published activities could not be loaded.'));
      })
      .finally(() => {
        if (active) setStudentCourseActivityLoading(false);
      });
    learningApi.get(`/api/learning/courses/${encodeURIComponent(activeCourseCatalogId)}/activity-responses`)
      .then(({ data }) => {
        if (active) {
          setStudentCourseResponses((current) => ({
            ...current,
            [activeCourseCatalogId]: {
              submissions: Array.isArray(data.submissions) ? data.submissions : [],
              quizAttempts: Array.isArray(data.quizAttempts) ? data.quizAttempts : [],
              discussionPosts: Array.isArray(data.discussionPosts) ? data.discussionPosts : [],
            },
          }));
          setStudentCourseResponseError('');
        }
      })
      .catch((error) => {
        console.error('Could not load student activity responses.', error);
        if (active) setStudentCourseResponseError(getLearningApiError(error, 'Your activity responses could not be loaded.'));
      })
      .finally(() => {
        if (active) setStudentCourseResponseLoading(false);
      });

    return () => { active = false; };
  }, [activeSection, activeCourseCatalogId, activeCourseServerEnrolled, activeCourseTab]);
  useEffect(() => {
    const catalogIds = JSON.parse(serverEnrollmentCatalogIdsKey);
    if (activeSection !== 'Submissions' && activeSection !== 'My Portfolio') return undefined;
    setStudentCourseResponseError('');
    if (!catalogIds.length) {
      setStudentSubmissionPageLoading(false);
      return undefined;
    }
    let active = true;
    setStudentSubmissionPageLoading(true);
    Promise.all(catalogIds.map(async (catalogId) => {
      try {
        const [activitiesResult, responsesResult] = await Promise.all([
          learningApi.get(`/api/learning/courses/${encodeURIComponent(catalogId)}/activities`),
          learningApi.get(`/api/learning/courses/${encodeURIComponent(catalogId)}/activity-responses`),
        ]);
        if (!active) return;
        const responseData = responsesResult.data || {};
        setStudentCourseActivities((current) => ({
          ...current,
          [catalogId]: Array.isArray(activitiesResult.data.activities) ? activitiesResult.data.activities : [],
        }));
        setStudentCourseResponses((current) => ({
          ...current,
          [catalogId]: {
            submissions: Array.isArray(responseData.submissions) ? responseData.submissions : [],
            quizAttempts: Array.isArray(responseData.quizAttempts) ? responseData.quizAttempts : [],
            discussionPosts: Array.isArray(responseData.discussionPosts) ? responseData.discussionPosts : [],
          },
        }));
      } catch (error) {
        console.error(`Could not load persisted activities for course ${catalogId}.`, error);
        if (active) setStudentCourseResponseError(getLearningApiError(error, 'Course activities and submissions could not be loaded.'));
      }
    }))
      .finally(() => {
        if (active) setStudentSubmissionPageLoading(false);
      });
    return () => { active = false; };
  }, [activeSection, serverEnrollmentCatalogIdsKey]);

  useEffect(() => {
    try {
      writeStoredArray(studentEnrollmentsStorageKey, enrolledCourses.filter((title) => isCbcSubjectCourse({ title })));
      setCourseStorageError('');
    } catch (error) {
      console.error('Could not save student course enrollments to browser storage.', error);
      setCourseStorageError('Course enrolment changes could not be saved in this browser.');
    }
  }, [enrolledCourses]);

  const handleLogout = () => {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('user_data');
    localStorage.removeItem('token');
    navigate('/login');
  };

  const toggleEnrollment = async (course) => {
    if (course.catalogId) {
      const currentEnrollment = serverEnrollments.find((enrollment) => enrollment.course?.catalogId === course.catalogId);
      try {
        if (currentEnrollment) {
          await learningApi.delete(`/api/learning/courses/${encodeURIComponent(course.catalogId)}/enroll`);
          setServerEnrollments((current) => current.filter((enrollment) => enrollment.course?.catalogId !== course.catalogId));
        } else {
          const { data } = await learningApi.post(`/api/learning/courses/${encodeURIComponent(course.catalogId)}/enroll`);
          setServerEnrollments((current) => [
            ...current.filter((enrollment) => enrollment.course?.catalogId !== course.catalogId),
            data.enrollment,
          ]);
        }
        setEnrollmentApiError('');
      } catch (error) {
        console.error('Could not update course enrollment on the server.', error);
        setEnrollmentApiError(getLearningApiError(error, 'Course enrollment could not be updated.'));
      }
      return;
    }

    setEnrolledCourses((current) => (
      current.includes(course.title)
        ? current.filter((courseTitle) => courseTitle !== course.title)
        : [...current, course.title]
    ));
  };

  const toggleSessionReminder = (title) => {
    setSessionReminders((current) => (
      current.includes(title)
        ? current.filter((sessionTitle) => sessionTitle !== title)
        : [...current, title]
    ));
  };

  const submitCourseAssignment = async (event, activity, catalogId = activeCourseCatalogId) => {
    event.preventDefault();
    const form = event.currentTarget;
    const responseText = form.elements.responseText.value.trim();
    const file = form.elements.file.files?.[0];
    if (!responseText && !file) {
      setStudentActivityFeedback((current) => ({
        ...current,
        [activity.serverId]: { error: 'Write a response or attach a file before submitting.' },
      }));
      return;
    }

    const formData = new FormData();
    const clientSubmissionId = globalThis.crypto?.randomUUID?.()
      || `submission-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const evidenceType = form.elements.evidenceType.value || 'written';
    formData.append('clientSubmissionId', clientSubmissionId);
    formData.append('evidenceType', evidenceType);
    if (responseText) formData.append('responseText', responseText);
    if (file) formData.append('file', file);
    try {
      const { data } = await learningApi.post(
        `/api/learning/courses/${encodeURIComponent(catalogId)}/activities/${encodeURIComponent(activity.serverId)}/submissions`,
        formData,
      );
      setStudentCourseResponses((current) => {
        const responses = current[catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
        return {
          ...current,
          [catalogId]: {
            ...responses,
            submissions: [data.submission, ...(responses.submissions || [])],
          },
        };
      });
      setStudentActivityFeedback((current) => ({
        ...current,
        [activity.serverId]: { message: 'Assignment submitted and saved to your course record.' },
      }));
      form.reset();
    } catch (error) {
      console.error('Could not submit course assignment.', error);
      if (!error.response || !navigator.onLine) {
        try {
          await queueSubmission({
            id: clientSubmissionId,
            userId: studentUserId,
            catalogId,
            activityId: activity.serverId,
            responseText,
            evidenceType,
            file: file || null,
            fileName: file?.name || '',
          });
          setStudentActivityFeedback((current) => ({
            ...current,
            [activity.serverId]: { message: 'Saved securely on this device. It will sync to your course when you are online.' },
          }));
          form.reset();
          return;
        } catch (storageError) {
          console.error('Could not save learner work for offline synchronization.', storageError);
          setStudentActivityFeedback((current) => ({
            ...current,
            [activity.serverId]: { error: 'Submission failed and could not be saved offline. Keep this page open and try again.' },
          }));
          return;
        }
      }
      setStudentActivityFeedback((current) => ({
        ...current,
        [activity.serverId]: { error: getLearningApiError(error, 'Assignment could not be submitted.') },
      }));
    }
  };

  const saveCourseForOffline = async (course) => {
    if (!course?.catalogId) {
      setOfflineSyncError('Only a published server course can be saved for offline learning.');
      return;
    }
    setOfflineSavingCourse(true);
    setOfflineSyncError('');
    try {
      await cacheOfflineCourse(course, studentUserId);
      setOfflineSavedCourseIds((current) => [...new Set([...current, course.catalogId])]);
      setOfflineSyncMessage('Lesson text and course outline are saved on this device for offline access.');
    } catch (error) {
      console.error('Could not save this course for offline access.', error);
      setOfflineSyncError(error.message || 'This course could not be saved for offline access.');
    } finally {
      setOfflineSavingCourse(false);
    }
  };

  const submitCourseQuiz = async (event, activity, catalogId = activeCourseCatalogId) => {
    event.preventDefault();
    const answers = (activity.quizQuestions || []).map((question) => ({
      questionId: question.id,
      optionId: studentQuizAnswers[activity.serverId]?.[question.id],
    }));
    if (!answers.length || answers.some((answer) => !answer.optionId)) {
      setStudentActivityFeedback((current) => ({
        ...current,
        [activity.serverId]: { error: 'Choose an answer for each question before submitting.' },
      }));
      return;
    }

    try {
      const { data } = await learningApi.post(
        `/api/learning/courses/${encodeURIComponent(catalogId)}/activities/${encodeURIComponent(activity.serverId)}/quiz-attempts`,
        { answers },
      );
      setStudentCourseResponses((current) => {
        const responses = current[catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
        return {
          ...current,
          [catalogId]: {
            ...responses,
            quizAttempts: [data.attempt, ...(responses.quizAttempts || [])],
          },
        };
      });
      setStudentActivityFeedback((current) => ({
        ...current,
        [activity.serverId]: { message: `Attempt ${data.attempt.attemptNumber} submitted. Score: ${data.attempt.score}%.` },
      }));
      setStudentQuizAnswers((current) => ({ ...current, [activity.serverId]: {} }));
    } catch (error) {
      console.error('Could not submit course quiz.', error);
      setStudentActivityFeedback((current) => ({
        ...current,
        [activity.serverId]: { error: getLearningApiError(error, 'Quiz attempt could not be submitted.') },
      }));
    }
  };

  const submitCourseDiscussionPost = async (event, activity, parentPostId = null, catalogId = activeCourseCatalogId) => {
    event.preventDefault();
    const form = event.currentTarget;
    const message = form.elements.message.value.trim();
    if (!message) return;
    try {
      const { data } = await learningApi.post(
        `/api/learning/courses/${encodeURIComponent(catalogId)}/activities/${encodeURIComponent(activity.serverId)}/discussions`,
        { message, parentPostId },
      );
      setStudentCourseResponses((current) => {
        const responses = current[catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
        return {
          ...current,
          [catalogId]: {
            ...responses,
            discussionPosts: [...(responses.discussionPosts || []), data.discussionPost],
          },
        };
      });
      setStudentActivityFeedback((current) => ({
        ...current,
        [activity.serverId]: { message: parentPostId ? 'Your reply was posted.' : 'Your discussion question was posted.' },
      }));
      form.reset();
    } catch (error) {
      console.error('Could not post to course discussion.', error);
      setStudentActivityFeedback((current) => ({
        ...current,
        [activity.serverId]: { error: getLearningApiError(error, 'Your discussion post could not be saved.') },
      }));
    }
  };

  const downloadMaterial = (material) => {
    const file = new Blob([material.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${material.id}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const openCourse = (title, tab = 'Content') => {
    const course = courseCatalog.find((item) => item.title === title);
    const firstUnitIndex = course?.units?.findIndex((unit) => unit.modules?.some((module) => module.topics?.length)) ?? -1;
    const firstModuleIndex = firstUnitIndex >= 0
      ? course.units[firstUnitIndex].modules.findIndex((module) => module.topics?.length)
      : -1;
    setSelectedCourse(title);
    setSelectedTopic({
      unitIndex: firstUnitIndex,
      moduleIndex: firstModuleIndex >= 0 ? firstModuleIndex : 0,
      topicIndex: firstModuleIndex >= 0 ? 0 : -1,
    });
    setActiveCourseTab(tab);
    setActiveActivitySection('Assignments');
    setActivityMenuOpen(false);
    setActiveSection('Course modules');
  };

  const resumeCourse = (title) => {
    openCourse(title, 'Learning materials');
  };

  const toggleMessageRead = (messageId) => {
    setReadMessages((current) => (
      current.includes(messageId)
        ? current.filter((id) => id !== messageId)
        : [...current, messageId]
    ));
  };

  const renderSection = () => {
    if (activeSection === 'Course modules') {
      const course = courseCatalog.find((item) => item.title === selectedCourse);
      const courseMaterials = learningMaterials.filter((material) => material.course === selectedCourse);
      const courseAssignments = course?.catalogId ? [] : assignments.filter((assignment) => assignment.course === selectedCourse);
      const liveActivities = course?.catalogId && Array.isArray(studentCourseActivities[course.catalogId])
        ? studentCourseActivities[course.catalogId]
        : [];
      const liveAssignments = liveActivities.filter((activity) => activity.type === 'Assignment');
      const livePracticalTasks = liveActivities.filter((activity) => activity.type === 'Practical Task');
      const visibleSubmissionActivities = activeActivitySection === 'Practical tasks'
        ? livePracticalTasks
        : liveAssignments;
      const liveQuizzes = liveActivities.filter((activity) => activity.type === 'Quiz');
      const liveDiscussions = liveActivities.filter((activity) => activity.type === 'Discussion');
      const courseResponses = course?.catalogId
        ? studentCourseResponses[course.catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] }
        : { submissions: [], quizAttempts: [], discussionPosts: [] };
      const currentUnit = course?.units?.[selectedTopic.unitIndex];
      const currentModule = currentUnit?.modules?.[selectedTopic.moduleIndex];
      const topic = currentModule?.topics?.[selectedTopic.topicIndex];
      const topicTitle = typeof topic === 'string' ? topic : topic?.title || topic?.name || 'Untitled topic';
      const topicContent = typeof topic === 'object' && topic
        ? topic.content || topic.description || topic.text
        : '';
      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">COURSE CURRICULUM</span>
            <h1>{course?.title || 'Course modules'}</h1>
            <p>Choose a topic from a course unit and module to view its lesson content.</p>
            <button className="text-link course-back-link" onClick={() => setActiveSection('My courses')} type="button">
              <Icon name="arrow" size={14} /> Back to my courses
            </button>
          </div>
          <nav className="student-course-tabs" aria-label={`${course?.title || 'Course'} sections`}>
            {courseNavigation.map((tab) => tab === 'Activities' ? (
              <div className="student-course-tab-dropdown" key={tab}>
                <button
                  aria-current={activeCourseTab === tab ? 'page' : undefined}
                  aria-expanded={activityMenuOpen}
                  aria-haspopup="true"
                  className={`student-course-tab${activeCourseTab === tab ? ' is-active' : ''}`}
                  onClick={() => {
                    setActiveCourseTab('Activities');
                    setActivityMenuOpen((isOpen) => !isOpen);
                  }}
                  type="button"
                >
                  Activities <span className="student-course-tab-caret" aria-hidden="true" />
                </button>
                {activityMenuOpen && (
                  <div className="student-course-tab-menu" aria-label="Activity sections">
                    {['Assignments', 'Practical tasks', 'Quizzes', 'Discussions'].map((section) => (
                      <button
                        aria-current={activeActivitySection === section ? 'page' : undefined}
                        className={activeActivitySection === section ? 'is-active' : ''}
                        key={section}
                        onClick={() => {
                          setActiveActivitySection(section);
                          setActiveCourseTab('Activities');
                          setActivityMenuOpen(false);
                        }}
                        type="button"
                      >
                        {section}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <button
                aria-current={activeCourseTab === tab ? 'page' : undefined}
                className={`student-course-tab${activeCourseTab === tab ? ' is-active' : ''}`}
                key={tab}
                onClick={() => {
                  setActiveCourseTab(tab);
                  setActivityMenuOpen(false);
                }}
                type="button"
              >
                {tab}
              </button>
            ))}
          </nav>
          {activeCourseTab === 'Content' && (
            <div className="student-offline-download">
              <button
                type="button"
                className="action-button"
                disabled={!course?.catalogId || offlineSavingCourse}
                onClick={() => saveCourseForOffline(course)}
              >
                {offlineSavingCourse ? 'Saving…' : offlineSavedCourseIds.includes(course?.catalogId) ? 'Update offline copy' : 'Save lessons for offline'}
              </button>
              <span>{offlineSavedCourseIds.includes(course?.catalogId) ? 'Available on this device' : 'Saves course outline and text lessons; video streaming may require connectivity.'}</span>
            </div>
          )}
          {activeCourseTab === 'Content' && (course?.grade || course?.learningArea || course?.curriculum?.version || course?.curriculum?.sourceReference) && (
            <p className="student-curriculum-source">
              Course alignment details: {course.grade ? `Grade ${course.grade}` : ''}{course.learningArea ? ` · ${course.learningArea}` : ''}{course.curriculum?.framework ? ` · ${course.curriculum.framework}` : ''}{course.curriculum?.version ? ` · Version ${course.curriculum.version}` : ''}{course.curriculum?.sourceReference ? ` · Source: ${course.curriculum.sourceReference}` : ''}{course.curriculum?.license ? ` · License: ${course.curriculum.license}` : ''}. Source details are provided by the course publisher and may require school verification.
            </p>
          )}
          {activeCourseTab === 'Content' && (course?.units?.length ? (
            <div className="student-course-layout">
              <aside className="panel student-course-outline">
                <h2>Course units</h2>
                <nav aria-label={`${course.title} units, modules, and topics`}>
                  {course.units.map((unit, unitIndex) => (
                    <section className="student-outline-unit" key={`${unit.title}-${unitIndex}`}>
                      <h3><span>Unit {unitIndex + 1}</span>{unit.title}</h3>
                      {(unit.term || unit.strand || unit.subStrand) && (
                        <p className="student-outline-curriculum">
                          {[unit.term ? `Term ${unit.term}` : '', unit.strand, unit.subStrand].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {unit.specificLearningOutcomes?.some((outcome) => outcome.description?.trim()) && (
                        <div className="student-outline-outcomes">
                          <strong>What you will learn</strong>
                          <ul>
                            {unit.specificLearningOutcomes.filter((outcome) => outcome.description?.trim()).map((outcome) => (
                              <li key={outcome.id}>
                                <span>{outcome.description}</span>
                                {outcome.assessmentEvidence?.length > 0 && (
                                  <small>Evidence: {outcome.assessmentEvidence.map((item) => evidenceTypeLabels[item.type] || item.type).join(', ')}</small>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {unit.keyInquiryQuestions?.some((question) => question.trim()) && (
                        <div className="student-outline-inquiry">
                          <strong>Think about</strong>
                          <ul>
                            {unit.keyInquiryQuestions.filter((question) => question.trim()).map((question, questionIndex) => (
                              <li key={`${questionIndex}-${question}`}>{question}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {unit.modules?.length ? unit.modules.map((module, moduleIndex) => (
                        <section className="student-outline-module" key={`${module.title}-${moduleIndex}`}>
                          <h4><span>Module {unitIndex + 1}.{moduleIndex + 1}</span>{module.title}</h4>
                          {module.topics?.length ? (
                            <ul>
                              {module.topics.map((moduleTopic, topicIndex) => {
                                const title = typeof moduleTopic === 'string'
                                  ? moduleTopic
                                  : moduleTopic?.title || moduleTopic?.name || 'Untitled topic';
                                const isSelected = selectedTopic.unitIndex === unitIndex
                                  && selectedTopic.moduleIndex === moduleIndex
                                  && selectedTopic.topicIndex === topicIndex;
                                return (
                                  <li key={`${title}-${topicIndex}`}>
                                    <button
                                      aria-current={isSelected ? 'page' : undefined}
                                      className={`student-outline-topic${isSelected ? ' is-active' : ''}`}
                                      onClick={() => setSelectedTopic({ unitIndex, moduleIndex, topicIndex })}
                                      type="button"
                                    >
                                      {title}
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : <p className="student-outline-empty">No topics in this module yet.</p>}
                        </section>
                      )) : <p className="student-outline-empty">No modules in this unit yet.</p>}
                    </section>
                  ))}
                </nav>
              </aside>
              <article className="panel student-topic-content" aria-live="polite">
                {topic ? (
                  <>
                    <span className="eyebrow">UNIT {selectedTopic.unitIndex + 1} · MODULE {selectedTopic.moduleIndex + 1} · TOPIC {selectedTopic.topicIndex + 1}</span>
                    <h2>{topicTitle}</h2>
                    {topicContent ? (
                      <div className="student-topic-body">
                        {String(topicContent).split(/\n+/).filter(Boolean).map((paragraph, index) => (
                          <p key={`${index}-${paragraph}`}>{paragraph}</p>
                        ))}
                      </div>
                    ) : (
                      <p className="student-topic-empty">Learning content for this topic hasn’t been added yet.</p>
                    )}
                    {typeof topic === 'object' && topic?.contentUrl && (
                      <a className="action-button student-topic-resource" href={topic.contentUrl} target="_blank" rel="noreferrer">
                        Open lesson resource <Icon name="arrow" size={14} />
                      </a>
                    )}
                  </>
                ) : (
                  <p className="student-topic-empty">Select a topic from the course outline to get started.</p>
                )}
              </article>
            </div>
          ) : <div className="panel section-empty">No units have been added to this course yet.</div>)}
          {activeCourseTab === 'Home' && (
            <div className="panel student-course-home">
              <div className={`course-cover ${course?.color || 'purple'}`}><span>{course?.initials || 'C'}</span></div>
              <span className="course-category">{course?.category || 'Course'}</span>
              <h2>{course?.title || 'Course overview'}</h2>
              <p>Continue your learning or explore the course content, activities, and progress from the sections above.</p>
              <div className="course-progress-label"><span>{course?.progress || 0}% complete</span><span>{course?.units?.length || 0} units</span></div>
              <div className="progress-track"><span className={course?.color || 'purple'} style={{ width: `${course?.progress || 0}%` }} /></div>
              <button className="action-button" onClick={() => setActiveCourseTab('Content')} type="button">Continue learning</button>
            </div>
          )}
          {activeCourseTab === 'Activities' && (
            <div className="panel section-list-panel student-course-tab-panel">
              <h2 className="timeline-heading">{activeActivitySection}</h2>
              {studentCourseActivityLoading && <p role="status">Loading published activities…</p>}
              {studentCourseActivityError && <p className="course-storage-error" role="alert">{studentCourseActivityError}</p>}
              {studentCourseResponseLoading && <p role="status">Loading your saved responses…</p>}
              {studentCourseResponseError && <p className="course-storage-error" role="alert">{studentCourseResponseError}</p>}
              {course?.catalogId && !activeCourseServerEnrolled && (
                <p className="section-empty">Enroll in this course to view its published activities.</p>
              )}
              {activeActivitySection === 'Assignments' && (courseAssignments.length ? courseAssignments.map((assignment) => (
                <article className="section-list-item" key={assignment.id}>
                  <div className="stat-icon stat-purple"><Icon name="upload" size={18} /></div>
                  <div className="section-list-info"><h2>{assignment.title}</h2><p>Assignment · {assignment.due}</p></div>
                  <button className="action-button" onClick={() => setActiveSection('Submissions')} type="button">Open activity</button>
                </article>
              )) : null)}
              {['Assignments', 'Practical tasks'].includes(activeActivitySection) && visibleSubmissionActivities.map((activity) => {
                const submissionsForActivity = courseResponses.submissions.filter((submission) => submission.activityId === activity.serverId);
                return (
                  <article className="student-activity-card" key={activity.serverId}>
                    <div className="section-list-info">
                      <h2>{activity.title}</h2>
                      <p>{activity.type}{activity.dueDate ? ` · Due ${new Date(`${activity.dueDate}T00:00:00`).toLocaleDateString()}` : ''}</p>
                      <p>{activity.instructions}</p>
                      {activity.rubricCriteria?.length > 0 && (
                        <div className="student-activity-rubric">
                          <strong>How this will be assessed</strong>
                          <ul>{activity.rubricCriteria.map((criterion) => (
                            <li key={criterion.id}>{criterion.label}{criterion.performanceLevels?.length
                              ? ` · ${criterion.performanceLevels.map((level) => level.label).join(' / ')}`
                              : ` · up to ${criterion.maxScore} points`}{criterion.description ? `: ${criterion.description}` : ''}</li>
                          ))}</ul>
                        </div>
                      )}
                    </div>
                    <form className="student-activity-form" onSubmit={(event) => submitCourseAssignment(event, activity)}>
                      <label>Evidence format
                        <select name="evidenceType" defaultValue={activity.evidenceTypes?.[0] || 'written'}>
                          {(activity.evidenceTypes?.length ? activity.evidenceTypes : ['written', 'practical', 'project', 'oral', 'audio', 'observation', 'reflection', 'photo', 'video', 'portfolio'])
                            .map((type) => <option key={type} value={type}>{evidenceTypeLabels[type] || type}</option>)}
                        </select>
                      </label>
                      <label>{activity.type === 'Practical Task' ? 'Reflection or observations' : 'Written response'}<textarea name="responseText" rows="3" maxLength="20000" /></label>
                      <label>Attach evidence (documents, images, audio, or WebM; up to 15 MB)<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.zip,.jpg,.jpeg,.png,.webp,.mp3,.m4a,.wav,.ogg,.webm,audio/*" /></label>
                      <button className="action-button" type="submit">{activity.type === 'Practical Task' ? 'Submit evidence' : 'Submit assignment'}</button>
                    </form>
                    {studentActivityFeedback[activity.serverId]?.error && <p className="course-storage-error" role="alert">{studentActivityFeedback[activity.serverId].error}</p>}
                    {studentActivityFeedback[activity.serverId]?.message && <p role="status">{studentActivityFeedback[activity.serverId].message}</p>}
                    <div className="student-activity-records">
                      {submissionsForActivity.map((submission) => (
                        <article key={submission.id}>
                          <span><strong>Submitted {new Date(submission.submittedAt).toLocaleString()}</strong><small>{submission.status}{submission.grade !== undefined ? ` · ${submission.grade}%` : ''}</small></span>
                          {submission.rubricScores?.map((rubricScore) => {
                            const criterion = (submission.rubricCriteria || []).find((item) => item.id === rubricScore.criterionId);
                            const level = criterion?.performanceLevels?.find((item) => item.key === rubricScore.levelKey);
                            return criterion ? <small key={rubricScore.criterionId}>{criterion.label}: {level?.label || `${rubricScore.score}/${criterion.maxScore}`}{level?.description ? ` · ${level.description}` : ''}</small> : null;
                          })}
                          {submission.file && <button className="text-link" type="button" onClick={async () => {
                            try {
                              const { data } = await learningApi.get(submission.file.downloadUrl, { responseType: 'blob' });
                              const url = URL.createObjectURL(data);
                              const link = document.createElement('a');
                              link.href = url;
                              link.download = submission.file.originalName;
                              link.click();
                              URL.revokeObjectURL(url);
                            } catch (error) {
                              console.error('Could not download submitted assignment file.', error);
                              setStudentCourseResponseError(getLearningApiError(error, 'Submitted file could not be downloaded.'));
                            }
                          }}>{submission.file.originalName}</button>}
                          {submission.feedback && <p>{submission.feedback}</p>}
                        </article>
                      ))}
                    </div>
                  </article>
                );
              })}
              {['Assignments', 'Practical tasks'].includes(activeActivitySection)
                && !studentCourseActivityLoading
                && (activeActivitySection === 'Practical tasks' || !courseAssignments.length && !visibleSubmissionActivities.length)
                && !visibleSubmissionActivities.length && (
                <p className="section-empty">There are no {activeActivitySection.toLowerCase()} for this course yet.</p>
              )}
              {activeActivitySection === 'Quizzes' && liveQuizzes.map((activity) => {
                const attempts = courseResponses.quizAttempts.filter((attempt) => attempt.activityId === activity.serverId);
                return (
                  <article className="student-activity-card" key={activity.serverId}>
                    <div className="section-list-info">
                      <h2>{activity.title}</h2>
                      <p>Quiz{activity.dueDate ? ` · Due ${new Date(`${activity.dueDate}T00:00:00`).toLocaleDateString()}` : ''}</p>
                      <p>{activity.instructions}</p>
                    </div>
                    {activity.quizQuestions?.length ? (
                      <form className="student-activity-form" onSubmit={(event) => submitCourseQuiz(event, activity)}>
                        {activity.quizQuestions.map((question) => (
                          <fieldset className="quiz-question" key={question.id}>
                            <legend>{question.prompt}</legend>
                            {question.options.map((option) => (
                              <label className="quiz-option" key={option.id}>
                                <input
                                  type="radio"
                                  name={`question-${question.id}`}
                                  value={option.id}
                                  checked={studentQuizAnswers[activity.serverId]?.[question.id] === option.id}
                                  onChange={() => setStudentQuizAnswers((current) => ({
                                    ...current,
                                    [activity.serverId]: {
                                      ...(current[activity.serverId] || {}),
                                      [question.id]: option.id,
                                    },
                                  }))}
                                />
                                <span>{option.text}</span>
                              </label>
                            ))}
                          </fieldset>
                        ))}
                        <button className="action-button" type="submit">Submit quiz attempt</button>
                      </form>
                    ) : <p className="section-empty">This quiz has no questions configured yet.</p>}
                    {studentActivityFeedback[activity.serverId]?.error && <p className="course-storage-error" role="alert">{studentActivityFeedback[activity.serverId].error}</p>}
                    {studentActivityFeedback[activity.serverId]?.message && <p role="status">{studentActivityFeedback[activity.serverId].message}</p>}
                    {attempts.map((attempt) => <p className="student-activity-record" key={attempt.id}>Attempt {attempt.attemptNumber} · {attempt.score}% · {new Date(attempt.submittedAt).toLocaleString()}</p>)}
                  </article>
                );
              })}
              {activeActivitySection === 'Quizzes' && !studentCourseActivityLoading && !liveQuizzes.length && (
                <p className="section-empty">There are no quizzes for this course yet.</p>
              )}
              {activeActivitySection === 'Discussions' && liveDiscussions.map((activity) => {
                const posts = courseResponses.discussionPosts.filter((post) => post.activityId === activity.serverId);
                const rootPosts = posts.filter((post) => !post.parentPostId);
                return (
                  <article className="student-activity-card" key={activity.serverId}>
                    <div className="section-list-info">
                      <h2>{activity.title}</h2>
                      <p>Discussion{activity.dueDate ? ` · Closes ${new Date(`${activity.dueDate}T00:00:00`).toLocaleDateString()}` : ''}</p>
                      <p>{activity.instructions}</p>
                    </div>
                    <form className="student-activity-form" onSubmit={(event) => submitCourseDiscussionPost(event, activity)}>
                      <label>Ask a question<textarea name="message" rows="3" maxLength="10000" required /></label>
                      <button className="action-button" type="submit">Post question</button>
                    </form>
                    {studentActivityFeedback[activity.serverId]?.error && <p className="course-storage-error" role="alert">{studentActivityFeedback[activity.serverId].error}</p>}
                    {studentActivityFeedback[activity.serverId]?.message && <p role="status">{studentActivityFeedback[activity.serverId].message}</p>}
                    <div className="student-discussion-threads">
                      {rootPosts.map((post) => (
                        <article key={post.id}>
                          <strong>{post.author?.name || 'Learner'}</strong>
                          <small>{new Date(post.createdAt).toLocaleString()}</small>
                          <p>{post.message}</p>
                          {posts.filter((reply) => reply.parentPostId === post.id).map((reply) => (
                            <div className="student-discussion-reply" key={reply.id}>
                              <strong>{reply.author?.name || 'Learner'}</strong><small>{new Date(reply.createdAt).toLocaleString()}</small><p>{reply.message}</p>
                            </div>
                          ))}
                          <form className="student-activity-form" onSubmit={(event) => submitCourseDiscussionPost(event, activity, post.id)}>
                            <label>Reply<textarea name="message" rows="2" maxLength="10000" required /></label>
                            <button className="text-link" type="submit">Post reply</button>
                          </form>
                        </article>
                      ))}
                      {posts.filter((post) => post.status === 'resolved').map((post) => (
                        <p className="student-activity-record" key={`resolved-${post.id}`}>This discussion was marked resolved by the instructor.</p>
                      ))}
                    </div>
                  </article>
                );
              })}
              {activeActivitySection === 'Discussions' && !studentCourseActivityLoading && !liveDiscussions.length && (
                <p className="section-empty">There are no discussions for this course yet.</p>
              )}
            </div>
          )}
          {activeCourseTab === 'Learning materials' && (
            <div className="panel section-list-panel student-course-tab-panel">
              <h2 className="timeline-heading">Learning materials</h2>
              <p className="student-topic-empty">Download notes and offline modules for this course.</p>
              {courseMaterials.map((material) => (
                <article className="section-list-item material-item" key={material.id}>
                  <div className="stat-icon stat-purple"><Icon name={material.unavailable ? 'play' : 'book'} size={19} /></div>
                  <div className="section-list-info">
                    <h2>{material.title}</h2>
                    <p>{material.type} · {material.unavailable ? 'Not available yet' : 'Available offline after download'}</p>
                  </div>
                  {material.unavailable
                    ? <span className="material-unavailable">Recording unavailable</span>
                    : <button className="action-button" type="button" onClick={() => downloadMaterial(material)}>Download for offline</button>}
                </article>
              ))}
              {!courseMaterials.length && <p className="section-empty">No materials are listed for this course yet.</p>}
              <p className="demo-note">Only materials published by your instructor are available here.</p>
            </div>
          )}
          {activeCourseTab === 'Classlist' && (
            <div className="panel student-course-tab-panel student-course-notice">
              <span className="stat-icon stat-blue"><Icon name="people" size={19} /></span>
              <h2>Classlist</h2>
              <p>The class list for this course is not available yet.</p>
            </div>
          )}
          {activeCourseTab === 'Grades' && (
            <div className="panel section-list-panel student-course-tab-panel">
              <h2 className="timeline-heading">Course grades</h2>
              {courseAssignments.map((assignment) => {
                return (
                  <article className="section-list-item" key={assignment.id}>
                    <div className="stat-icon stat-purple"><Icon name="upload" size={18} /></div>
                    <div className="section-list-info"><h2>{assignment.title}</h2><p>Awaiting grading</p></div>
                    <span className="grade-status">Not graded</span>
                  </article>
                );
              })}
              {!courseAssignments.length && <p className="section-empty">No grades are available for this course yet.</p>}
            </div>
          )}
          {activeCourseTab === 'Help' && (
            <div className="panel student-course-tab-panel student-course-notice">
              <span className="help-icon">?</span>
              <h2>Need help with this course?</h2>
              <p>Contact the TusomeTec learning team for assistance.</p>
              <a className="action-button" href="mailto:support@tusometec.com">Contact support</a>
            </div>
          )}
        </section>
      );
    }

    if (activeSection === 'My courses') {
      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">YOUR ACTIVE LEARNING</span>
            <h1>My CBC subjects</h1>
            <p>Open the subjects you are enrolled in.</p>
          </div>
          {courseApiError && <p className="course-storage-error" role="alert">{courseApiError}</p>}
          {enrollmentApiError && <p className="course-storage-error" role="alert">{enrollmentApiError}</p>}
          {enrolledCbcSubjects.length ? (
            <div className="student-cbc-subject-grid">
              {enrolledCbcSubjects.map(({ band, subject, course }) => (
                <article className="student-cbc-subject" key={`${band.id}-${subject}`}>
                  <strong>{subject}</strong>
                  <small>{course.grade ? `Grade ${course.grade}` : band.gradeRange}</small>
                  <button className="action-button" onClick={() => openCourse(course.title)} type="button">Open subject</button>
                </article>
              ))}
            </div>
          ) : <div className="panel section-empty"><p>You are not enrolled in any CBC courses yet.</p><button className="action-button" onClick={() => setActiveSection('Explore courses')} type="button">Explore CBC subjects</button></div>}
        </section>
      );
    }

    if (activeSection === 'Explore courses') {
      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">KENYA CBC CURRICULUM</span>
            <h1>Explore CBC subjects</h1>
            <p>Browse your grade-band subjects and open courses published by your instructor.</p>
          </div>
          {courseApiError && <p className="course-storage-error" role="alert">{courseApiError}</p>}
          {enrollmentApiError && <p className="course-storage-error" role="alert">{enrollmentApiError}</p>}
          <section className="student-cbc-catalog" aria-label="CBC subjects">
            <div className="student-cbc-heading">
              <div><h2>Kenya CBC subjects</h2><p>{learnerBand ? `Subjects for Grade ${learnerGrade} · ${learnerBand.label}` : 'Browse subjects by grade band'}</p></div>
            </div>
            {studentCbcBands.map((band) => (
              <div className="student-cbc-band" key={band.id}>
                {!learnerBand && <h3>{band.label}<small>{band.gradeRange}</small></h3>}
                <div className="student-cbc-subject-grid">
                  {band.subjects.map((subject) => {
                    const offerings = getPublishedSubjectCourses(subject);
                    return (
                      <article className="student-cbc-subject" key={`${band.id}-${subject}`}>
                        <strong>{subject}</strong>
                        <small>{learnerGrade ? `Grade ${learnerGrade}` : band.gradeRange}</small>
                        {offerings.length ? offerings.map((course) => (
                          <div className="student-cbc-offering" key={course.catalogId || course.id}>
                            <small>{course.grade ? `Grade ${course.grade} course` : 'Published course'}</small>
                            <button className="text-link" type="button" onClick={() => openCourse(course.title)}>Open subject <Icon name="arrow" size={14} /></button>
                            <button className={`action-button${isEnrolledInCourse(course) ? ' secondary' : ''}`} type="button" onClick={() => toggleEnrollment(course)}>
                              {isEnrolledInCourse(course) ? 'Enrolled · Remove' : 'Enroll'}
                            </button>
                          </div>
                        )) : <span className="student-cbc-unavailable">No published course yet</span>}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        </section>
      );
    }

    if (activeSection === 'Class sessions') {
      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">YOUR LEARNING CALENDAR</span>
            <h1>Upcoming Classes</h1>
            <p>View your upcoming live classes and set reminders.</p>
          </div>
          <div className="panel section-list-panel">
            <h2 className="timeline-heading">Live classes</h2>
            {schedule.map((item) => {
              const hasReminder = sessionReminders.includes(item.title);
              return (
                <article className="section-list-item" key={item.title}>
                  <div className={`date-tile ${item.color}`}><strong>{item.day}</strong><span>{item.month}</span></div>
                  <div className="section-list-info">
                    <h2>{item.title}</h2>
                    <p><Icon name="clock" size={14} /> {item.time}</p>
                  </div>
                  <button className={`action-button${hasReminder ? ' secondary' : ''}`} onClick={() => toggleSessionReminder(item.title)} type="button">
                    {hasReminder ? 'Reminder set' : 'Remind me'}
                  </button>
                </article>
              );
            })}
            {!schedule.length && <p className="section-empty">No classes are scheduled yet.</p>}
          </div>
        </section>
      );
    }

    if (activeSection === 'My Portfolio') {
      const portfolioCourses = cbcEnrollmentCatalogIds.map((catalogId) => {
        const enrollment = serverEnrollments.find((item) => item.course?.catalogId === catalogId);
        const activities = studentCourseActivities[catalogId] || [];
        const activityById = new Map(activities.map((activity) => [activity.serverId, activity]));
        const outcomesById = new Map((enrollment?.course?.units || []).flatMap((unit) => (
          (unit.specificLearningOutcomes || []).map((outcome) => [outcome.id, outcome.description])
        )));
        const responses = studentCourseResponses[catalogId] || { submissions: [], quizAttempts: [] };
        const records = [
          ...responses.submissions.map((submission) => ({
            ...submission,
            recordType: 'submission',
            activity: activityById.get(submission.activityId),
          })),
          ...responses.quizAttempts.map((attempt) => ({
            ...attempt,
            recordType: 'quiz',
            activity: activityById.get(attempt.activityId),
          })),
        ].sort((first, second) => new Date(second.submittedAt) - new Date(first.submittedAt));
        return {
          catalogId,
          course: enrollment?.course,
          title: enrollment?.course?.title || 'Enrolled course',
          records: records.map((record) => {
            const outcomeIds = record.learningOutcomeIds || record.activity?.learningOutcomeIds || [];
            return {
              ...record,
              outcomeDescriptions: outcomeIds.map((id) => outcomesById.get(id)).filter(Boolean),
            };
          }),
        };
      });

      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">YOUR LEARNING JOURNEY</span>
            <h1>My Learning Portfolio</h1>
            <p>Review your submitted work, practical evidence, quiz results, and teacher feedback.</p>
          </div>
          {studentSubmissionPageLoading && <p role="status">Loading your learning portfolio…</p>}
          {studentCourseResponseError && <p className="course-storage-error" role="alert">{studentCourseResponseError}</p>}
          {!cbcEnrollmentCatalogIds.length && (
            <div className="panel section-empty">Enroll in a published CBC course to start building your learning portfolio.</div>
          )}
          {portfolioCourses.map((course) => (
            <section className="panel portfolio-course" key={course.catalogId}>
              <div className="portfolio-course-heading">
                <h2>{course.title}</h2>
                {(course.course?.grade || course.course?.learningArea) && (
                  <p>{[
                    course.course.grade ? `Grade ${course.course.grade}` : '',
                    course.course.learningArea,
                  ].filter(Boolean).join(' · ')}</p>
                )}
              </div>
              {course.records.map((record) => (
                <article className="portfolio-record" key={`${record.recordType}-${record.id}`}>
                  <div className="stat-icon stat-purple">
                    <Icon name={record.recordType === 'quiz' ? 'check' : 'upload'} size={18} />
                  </div>
                  <div className="portfolio-record-info">
                    <h3>{record.activity?.title || record.activityTitle || (record.recordType === 'quiz' ? 'Quiz' : 'Submission')}</h3>
                    <p>
                      {record.recordType === 'quiz'
                        ? `Quiz · ${record.score}% · Attempt ${record.attemptNumber}`
                        : `${record.type || record.activity?.type || 'Assignment'} · ${record.status}`}
                      {' · '}{record.submittedAt ? new Date(record.submittedAt).toLocaleDateString() : 'Date unavailable'}
                    </p>
                    {record.recordType === 'submission' && record.grade !== undefined && <p>Teacher grade: {record.grade}%</p>}
                    {record.outcomeDescriptions.length > 0
                      ? <p>Learning outcomes: {record.outcomeDescriptions.join('; ')}</p>
                      : <p>No learning outcomes linked to this activity.</p>}
                    {record.responseText && <p className="portfolio-evidence">{record.responseText}</p>}
                    {record.file && (
                      <button className="text-link portfolio-file-link" type="button" onClick={async () => {
                        try {
                          const { data } = await learningApi.get(record.file.downloadUrl, { responseType: 'blob' });
                          const url = URL.createObjectURL(data);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = record.file.originalName;
                          link.click();
                          URL.revokeObjectURL(url);
                        } catch (error) {
                          console.error('Could not download portfolio evidence.', error);
                          setStudentCourseResponseError(getLearningApiError(error, 'Portfolio evidence could not be downloaded.'));
                        }
                      }}>
                        View evidence: {record.file.originalName}
                      </button>
                    )}
                    {record.rubricScores?.map((rubricScore) => {
                      const criterion = (record.rubricCriteria || []).find((item) => item.id === rubricScore.criterionId);
                      return criterion
                        ? <p key={rubricScore.criterionId}>Rubric · {criterion.label}: {rubricScore.score}/{criterion.maxScore}</p>
                        : null;
                    })}
                    {record.feedback && <p className="portfolio-feedback">Teacher feedback: {record.feedback}</p>}
                  </div>
                </article>
              ))}
              {!studentSubmissionPageLoading && !course.records.length && (
                <p className="section-empty">Your submissions and quiz results for this course will appear here.</p>
              )}
            </section>
          ))}
        </section>
      );
    }

    if (activeSection === 'Submissions') {
      if (cbcEnrollmentCatalogIds.length) {
        const enrolledActivities = cbcEnrollmentCatalogIds.flatMap((catalogId) => {
          const enrollment = serverEnrollments.find((item) => item.course?.catalogId === catalogId);
          const activities = studentCourseActivities[catalogId] || [];
          const outcomesById = new Map((enrollment?.course?.units || []).flatMap((unit) => (
            (unit.specificLearningOutcomes || []).map((outcome) => [outcome.id, outcome.description])
          )));
          return activities.map((activity) => ({
            ...activity,
            catalogId,
            courseTitle: enrollment?.course?.title || 'Enrolled course',
            learningOutcomeDescriptions: (activity.learningOutcomeIds || [])
              .map((id) => outcomesById.get(id))
              .filter(Boolean),
          }));
        });
        return (
          <section className="section-page">
            <div className="section-intro">
              <span className="eyebrow">YOUR COURSEWORK</span>
              <h1>Course activity records</h1>
              <p>Open a published course activity to submit assignments or practical evidence, take quizzes, or join discussions.</p>
            </div>
            {studentSubmissionPageLoading && <p role="status">Loading your enrolled course activities…</p>}
            {studentCourseResponseError && <p className="course-storage-error" role="alert">{studentCourseResponseError}</p>}
            <div className="panel section-list-panel">
              {enrolledActivities.map((activity) => {
                const responses = studentCourseResponses[activity.catalogId] || { submissions: [], quizAttempts: [], discussionPosts: [] };
                const submissionsForActivity = responses.submissions.filter((item) => item.activityId === activity.serverId);
                const attemptsForActivity = responses.quizAttempts.filter((item) => item.activityId === activity.serverId);
                const postsForActivity = responses.discussionPosts.filter((item) => item.activityId === activity.serverId);
                const activitySection = activity.type === 'Practical Task' ? 'Practical tasks' : activity.type === 'Assignment' ? 'Assignments' : activity.type === 'Quiz' ? 'Quizzes' : 'Discussions';
                return (
                  <article className="section-list-item" key={activity.serverId}>
                    <div className="stat-icon stat-purple"><Icon name={activity.type === 'Assignment' || activity.type === 'Practical Task' ? 'upload' : activity.type === 'Quiz' ? 'check' : 'people'} size={18} /></div>
                    <div className="section-list-info">
                      <h2>{activity.title}</h2>
                      <p>{activity.courseTitle} · {activity.type}</p>
                      {activity.learningOutcomeDescriptions.length > 0 && (
                        <p>Learning outcomes: {activity.learningOutcomeDescriptions.join('; ')}</p>
                      )}
                      {activity.dueDate && <p>Due {new Date(`${activity.dueDate}T00:00:00`).toLocaleDateString()}</p>}
                      {(activity.type === 'Assignment' || activity.type === 'Practical Task') && <p>{submissionsForActivity.length ? `${submissionsForActivity.length} submission${submissionsForActivity.length === 1 ? '' : 's'} saved` : 'Not submitted'}</p>}
                      {activity.type === 'Quiz' && <p>{attemptsForActivity.length ? `Latest score: ${attemptsForActivity[0].score}% · ${attemptsForActivity.length} attempt${attemptsForActivity.length === 1 ? '' : 's'}` : 'Not attempted'}</p>}
                      {activity.type === 'Discussion' && <p>{postsForActivity.length} post{postsForActivity.length === 1 ? '' : 's'}</p>}
                    </div>
                    <button className="action-button" type="button" onClick={() => {
                      const courseTitle = activity.courseTitle;
                      openCourse(courseTitle, 'Activities');
                      setActiveActivitySection(activitySection);
                    }}>Open activity</button>
                  </article>
                );
              })}
              {!studentSubmissionPageLoading && !enrolledActivities.length && <p className="section-empty">There are no published activities in your enrolled courses yet.</p>}
            </div>
          </section>
        );
      }

      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">CBC COURSEWORK</span>
            <h1>Submissions</h1>
            <p>Activities published by your instructor for your CBC courses will appear here.</p>
          </div>
          <div className="panel section-list-panel">
            <p className="section-empty">There are no submissions or assignments in your CBC courses yet.</p>
          </div>
        </section>
      );
    }

    if (activeSection === 'Notifications & messages') {
      const unreadCount = studentMessages.filter((message) => !readMessages.includes(message.id)).length;
      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">STAY IN THE LOOP</span>
            <h1>Notifications &amp; messages</h1>
            <p>{unreadCount} unread update{unreadCount === 1 ? '' : 's'} from teachers, your institution, and the system.</p>
          </div>
          <div className="panel section-list-panel">
            {studentMessages.map((message) => {
              const isRead = readMessages.includes(message.id);
              return (
                <article className={`message-item${isRead ? ' is-read' : ''}`} key={message.id}>
                  <div className="message-indicator"><Icon name={message.type === 'System alert' ? 'bell' : 'people'} size={18} /></div>
                  <div className="message-content">
                    <div className="message-meta"><span>{message.type}</span><span>{isRead ? 'Read' : 'New'}</span></div>
                    <h2>{message.subject}</h2>
                    <p>{message.message}</p>
                    <small>{message.sender}</small>
                  </div>
                  <button className="action-button secondary" onClick={() => toggleMessageRead(message.id)} type="button">{isRead ? 'Mark unread' : 'Mark read'}</button>
                </article>
              );
            })}
          </div>
          <p className="demo-note">These sample inbox messages are stored in this dashboard preview; live direct messaging and alerts are not connected.</p>
        </section>
      );
    }

    if (activeSection === 'Group') {
      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">LEARN WITH YOUR PEERS</span>
            <h1>Study groups</h1>
            <p>Join a group to connect with other CBC learners.</p>
          </div>
          <div className="section-card-grid">
            {studyGroups.map((group) => {
              const isJoined = joinedGroups.includes(group.id);
              return (
                <article className="section-card group-card" key={group.id}>
                  <div className={`group-avatar ${group.color}`}><Icon name="people" size={22} /></div>
                  <span className="course-category">{group.topic}</span>
                  <h2>{group.name}</h2>
                  <p>{group.members + (isJoined ? 1 : 0)} learners sharing ideas and helping each other progress.</p>
                  <button
                    className={`action-button${isJoined ? ' secondary' : ''}`}
                    onClick={() => setJoinedGroups((current) => (
                      isJoined ? current.filter((groupId) => groupId !== group.id) : [...current, group.id]
                    ))}
                    type="button"
                  >
                    {isJoined ? 'Joined · Leave group' : 'Join group'}
                  </button>
                </article>
              );
            })}
            {!studyGroups.length && <p className="panel section-empty">No CBC study groups are available yet.</p>}
          </div>
        </section>
      );
    }

    if (activeSection === 'Payment') {
      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">SECURE CHECKOUT</span>
            <h1>Payment</h1>
            <p>Use the M-Pesa payment form to initiate a payment.</p>
          </div>
          <div className="panel payment-panel">
            <div className="payment-heading">
              <span className="stat-icon stat-green"><Icon name="payment" size={20} /></span>
              <div><h2>M-Pesa payment</h2><p>Your payment request will be sent to your phone.</p></div>
            </div>
            <PaymentForm />
          </div>
        </section>
      );
    }

    if (activeSection === 'Certificates') {
      return (
        <section className="section-page">
          <div className="section-intro">
            <span className="eyebrow">CELEBRATE YOUR PROGRESS</span>
            <h1>Certificates</h1>
            <p>Complete a course to earn a certificate of achievement.</p>
          </div>
          <div className="panel certificates-panel">
            <span className="certificate-placeholder"><Icon name="certificate" size={28} /></span>
            <h2>Your certificates will appear here</h2>
            <p>Finish all lessons in a CBC course to unlock its certificate. Your CBC courses are still in progress.</p>
            <button className="action-button" onClick={() => setActiveSection('Explore courses')} type="button">View CBC subjects</button>
          </div>
        </section>
      );
    }

    return null;
  };

  return (
    <div className={`student-dashboard student-band-${learningBand}`} id="overview">
      <aside className="dashboard-sidebar">
        <a className="dashboard-brand" href="#overview" aria-label="Tusome home">
          <span className="brand-mark">t</span>
          <span>Tusome<span className="brand-accent">Tec</span></span>
        </a>

        <div className="sidebar-label">LEARNING SPACE</div>
        <nav className="dashboard-nav" aria-label="Student dashboard">
          {navigation.map((item) => (
            <button
              aria-current={activeSection === item.label ? 'page' : undefined}
              className={`dashboard-nav-link${activeSection === item.label ? ' is-active' : ''}`}
              key={item.label}
              onClick={() => setActiveSection(item.label)}
              type="button"
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.label === 'Explore courses' && <span className="nav-count">{studentCbcBands.reduce((count, band) => count + band.subjects.length, 0)}</span>}
              {item.label === 'Notifications & messages' && <span className="nav-count">{studentMessages.filter((message) => !readMessages.includes(message.id)).length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-help">
          <div className="help-icon">?</div>
          <strong>Need a hand?</strong>
          <p>Our learning team is here to help you.</p>
          <a href="mailto:support@tusometec.com">Get support <Icon name="arrow" size={15} /></a>
        </div>

        <button className="sidebar-logout" onClick={handleLogout} type="button">
          <Icon name="logout" size={19} />
          <span>Log out</span>
        </button>
      </aside>
      <FloatingChatBot courseCount={enrolledCbcSubjects.length} />

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="mobile-brand">
            <span className="brand-mark">t</span>
            <span>Tusome<span className="brand-accent">Tec</span></span>
          </div>
          <div className="dashboard-search">
            <Icon name="search" size={18} />
            <input aria-label="Search courses" placeholder="Search courses, lessons..." />
            <kbd>⌘ K</kbd>
          </div>
          <div className="topbar-actions">
            <button className="icon-button notification-button" type="button" aria-label="Notifications">
              <Icon name="bell" size={20} />
              <span className="notification-dot" />
            </button>
            <div className="topbar-divider" />
            <ProfileEditor
              avatarClassName="avatar"
              className="profile-button"
              copyClassName="profile-name"
              onUpdated={setUser}
              roleLabel="Student"
              user={user}
            />
          </div>
        </header>

        <nav className="dashboard-mobile-nav" aria-label="Student dashboard sections">
          {navigation.map((item) => (
            <button
              aria-current={activeSection === item.label ? 'page' : undefined}
              className={`dashboard-mobile-nav-link${activeSection === item.label ? ' is-active' : ''}`}
              key={item.label}
              onClick={() => setActiveSection(item.label)}
              type="button"
            >
              <Icon name={item.icon} size={17} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="dashboard-content">
          {courseStorageError && <p className="course-storage-error" role="alert">{courseStorageError}</p>}
          <div className={`student-offline-status${isOnline ? '' : ' is-offline'}`} role="status">
            <strong>{isOnline ? 'Online' : 'Offline'}</strong>
            <span>{offlineQueueCount
              ? `${offlineQueueCount} learner submission${offlineQueueCount === 1 ? '' : 's'} saved on this device and waiting to sync.`
              : offlineSyncMessage || 'Saved lessons remain available on this device.'}</span>
            {offlineQueueCount > 0 && isOnline && (
              <button type="button" className="text-link" onClick={async () => {
                try {
                  const result = await syncQueuedSubmissions(learningApi, studentUserId);
                  setOfflineQueueCount(result.pending);
                  setOfflineSyncMessage(result.synced ? `${result.synced} item${result.synced === 1 ? '' : 's'} synced.` : '');
                } catch (error) {
                  console.error('Manual offline work synchronization failed.', error);
                  setOfflineSyncError('Work remains saved on this device. Try syncing again.');
                }
              }}>Sync now</button>
            )}
          </div>
          {offlineSyncError && <p className="course-storage-error" role="alert">{offlineSyncError}</p>}
          {activeSection !== 'Dashboard' ? (
            <>
              {renderSection()}
              <footer className="dashboard-footer">© 2026 TusomeTec <span>Made for curious minds.</span></footer>
            </>
          ) : (
            <>
          <section className="welcome-banner">
            <div className="welcome-copy">
              <span className="eyebrow">TUESDAY, OCTOBER 14, 2026</span>
              <h1>Good morning, {firstName} <span aria-hidden="true">✦</span></h1>
              <p>{learningBand === 'lower-primary'
                ? 'Choose a short activity and ask your teacher or caregiver when you need help.'
                : learningBand === 'upper-primary'
                  ? 'Explore your projects, share your ideas, and keep building your learning portfolio.'
                  : learningBand === 'junior-school'
                    ? 'Study independently, follow your learning outcomes, and review feedback on your work.'
                    : 'Your school will assign grade-level learning after your placement is set.'}</p>
              <button className="welcome-link" onClick={() => setActiveSection('Explore courses')} type="button">Explore CBC subjects <Icon name="arrow" size={17} /></button>
            </div>
            <div className="welcome-art" aria-hidden="true">
              <div className="art-sun" />
              <div className="art-book art-book-back" />
              <div className="art-book art-book-front"><span /><span /><span /></div>
              <div className="art-sparkle sparkle-one">✦</div>
              <div className="art-sparkle sparkle-two">✧</div>
            </div>
          </section>

          <section className="stats-grid" aria-label="Learning summary">
            <article className="stat-card">
              <span className="stat-icon stat-purple"><Icon name="book" size={19} /></span>
              <div><span className="stat-label">Enrolled CBC subjects</span><strong>{enrolledCbcSubjects.length}</strong><span className="stat-note">Keep exploring</span></div>
            </article>
            <article className="stat-card">
              <span className="stat-icon stat-blue"><Icon name="clock" size={19} /></span>
              <div><span className="stat-label">Learning hours</span><strong>24.5 <small>hrs</small></strong><span className="stat-note"><b>+3.5 hrs</b> this week</span></div>
            </article>
            <article className="stat-card">
              <span className="stat-icon stat-green"><Icon name="check" size={19} /></span>
              <div><span className="stat-label">Lessons completed</span><strong>18</strong><span className="stat-note"><b>4 lessons</b> this week</span></div>
            </article>
            <article className="stat-card">
              <span className="stat-icon stat-orange">✦</span>
              <div><span className="stat-label">Day streak</span><strong>5 <small>days</small></strong><span className="stat-note">You’re on a roll!</span></div>
            </article>
          </section>

          <div className="dashboard-columns">
            <section className="panel courses-panel" id="courses">
              <div className="panel-heading">
                <div><h2>My CBC subjects</h2><p>Pick up where you left off.</p></div>
                <button onClick={() => setActiveSection('My courses')} className="text-link" type="button">View all <Icon name="arrow" size={16} /></button>
              </div>
              <div className="student-cbc-subject-grid">
                {enrolledCbcSubjects.map(({ band, subject, course }) => (
                  <article className="student-cbc-subject" key={`${band.id}-${subject}`}>
                    <strong>{subject}</strong>
                    <small>{course.grade ? `Grade ${course.grade}` : band.gradeRange}</small>
                    <button className="text-link" onClick={() => resumeCourse(course.title)} type="button">Continue learning <Icon name="arrow" size={14} /></button>
                  </article>
                ))}
                {!enrolledCbcSubjects.length && <p className="section-empty">Enroll in a published CBC subject to see it here.</p>}
              </div>
            </section>

            <section className="panel schedule-panel" id="schedule">
              <div className="panel-heading">
                <div><h2>Coming up</h2><p>Don’t miss your next learning moment.</p></div>
                <button className="calendar-link" onClick={() => setActiveSection('Class sessions')} type="button" aria-label="Open learning calendar"><Icon name="calendar" size={18} /></button>
              </div>
              <div className="schedule-list">
                {schedule.map((item) => (
                  <article className="schedule-item" key={item.title}>
                    <div className={`date-tile ${item.color}`}><strong>{item.day}</strong><span>{item.month}</span></div>
                    <div className="schedule-info"><h3>{item.title}</h3><span><Icon name="clock" size={14} />{item.time}</span></div>
                  </article>
                ))}
                {!schedule.length && <p className="section-empty">No classes are scheduled yet.</p>}
              </div>
              <button onClick={() => setActiveSection('Class sessions')} className="schedule-footer" type="button">Open my schedule <Icon name="arrow" size={16} /></button>
            </section>
          </div>

          <section className="weekly-progress panel" id="progress">
            <div>
              <span className="eyebrow">YOUR WEEKLY ACTIVITY</span>
              <h2>A little progress every day adds up.</h2>
              <p>You’ve studied <strong>6.5 hours</strong> this week. Your weekly goal is 8 hours.</p>
            </div>
            <div className="weekly-chart" aria-label="Study hours by day: Monday 1.5, Tuesday 2, Wednesday 1, Thursday 0.5, Friday 1, Saturday 0.5, Sunday 0">
              {[{ day: 'Mon', height: 57 }, { day: 'Tue', height: 76 }, { day: 'Wed', height: 44 }, { day: 'Thu', height: 29 }, { day: 'Fri', height: 44 }, { day: 'Sat', height: 29 }, { day: 'Sun', height: 12 }].map((item) => (
                <div className="chart-day" key={item.day}>
                  <div className="chart-bar"><span style={{ height: `${item.height}%` }} /></div>
                  <span>{item.day}</span>
                </div>
              ))}
            </div>
          </section>
          <footer className="dashboard-footer">© 2026 TusomeTec <span>Made for curious minds.</span></footer>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default TestDashboard;
