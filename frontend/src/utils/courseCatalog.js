export const courseCatalogStorageKey = 'tusometec_course_catalog';
export const studentEnrollmentsStorageKey = 'tusometec_student_enrollments';
export const courseCatalogUpdatedEvent = 'tusometec:course-catalog-updated';

export const academyCourses = [
  { title: 'Full-stack Development', initials: 'FS', color: 'purple', description: 'Build modern web applications from front end to back end.' },
  { title: 'AI Engineering', initials: 'AI', color: 'blue', description: 'Design and build practical AI-powered applications.' },
  { title: 'Cyber Security', initials: 'CS', color: 'green', description: 'Learn to protect systems, data, and digital identities.' },
  { title: 'Data Annotation', initials: 'DA', color: 'orange', description: 'Prepare high-quality data for machine learning projects.' },
  { title: 'Data Analysis', initials: 'AN', color: 'blue', description: 'Turn datasets into clear insights and useful decisions.' },
  { title: 'Machine Learning', initials: 'ML', color: 'purple', description: 'Train models to learn patterns from data.' },
];

export function isAcademyCourse(course) {
  const title = typeof course === 'string' ? course : course?.title;
  return typeof title === 'string'
    && academyCourses.some((academyCourse) => academyCourse.title.toLowerCase() === title.trim().toLowerCase());
}

const createLearningOutcomeId = () => `outcome-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const normalizeTopic = (topic, index) => {
  const topicObject = typeof topic === 'string'
    ? { title: topic }
    : topic && typeof topic === 'object' && !Array.isArray(topic) ? topic : {};
  const type = ['lesson', 'reading', 'video', 'audio', 'activity', 'download'].includes(topicObject.type)
    ? topicObject.type
    : 'lesson';
  return {
    title: typeof topicObject.title === 'string' && topicObject.title.trim()
      ? topicObject.title
      : typeof topicObject.name === 'string' && topicObject.name.trim()
        ? topicObject.name
        : `Topic ${index + 1}`,
    type,
    content: [topicObject.content, topicObject.description, topicObject.text]
      .find((value) => typeof value === 'string') || '',
    contentUrl: typeof topicObject.contentUrl === 'string'
      ? topicObject.contentUrl
      : typeof topicObject.resourceUrl === 'string' ? topicObject.resourceUrl : '',
    language: typeof topicObject.language === 'string' ? topicObject.language : '',
    estimatedMinutes: Number.isInteger(topicObject.estimatedMinutes) ? topicObject.estimatedMinutes : null,
    downloadable: Boolean(topicObject.downloadable),
  };
};

export function normalizeCourseHierarchy(course) {
  if (!course || typeof course !== 'object' || Array.isArray(course)) return course;

  const { modules: legacyModules = [], units: storedUnits = [], ...courseDetails } = course;
  const availableLegacyModules = Array.isArray(legacyModules) ? [...legacyModules] : [];
  const units = (Array.isArray(storedUnits) ? storedUnits : []).map((unit, unitIndex) => {
    const unitDetails = unit && typeof unit === 'object' && !Array.isArray(unit) ? unit : {};
    const { topics: legacyUnitTopics, ...unitContent } = unitDetails;
    const unitTitle = typeof unitContent.title === 'string' && unitContent.title.trim()
      ? unitContent.title
      : `Unit ${unitIndex + 1}`;
    const legacyUnitModules = Array.isArray(unitContent.modules)
      ? unitContent.modules
      : availableLegacyModules.filter((module) => module?.title === unitTitle);

    if (!Array.isArray(unitContent.modules)) {
      legacyUnitModules.forEach((module) => {
        const moduleIndex = availableLegacyModules.indexOf(module);
        if (moduleIndex !== -1) availableLegacyModules.splice(moduleIndex, 1);
      });
    }

    const modules = legacyUnitModules.length
      ? legacyUnitModules
      : Array.isArray(unitContent.modules) ? unitContent.modules : [{ title: unitTitle, topics: legacyUnitTopics }];

    return {
      ...unitContent,
      title: unitTitle,
      specificLearningOutcomes: (Array.isArray(unitContent.specificLearningOutcomes)
        ? unitContent.specificLearningOutcomes
        : []).map((outcome) => (
        typeof outcome === 'string'
          ? { id: createLearningOutcomeId(), description: outcome }
          : {
            id: typeof outcome?.id === 'string' && outcome.id.trim() ? outcome.id : createLearningOutcomeId(),
            description: typeof outcome?.description === 'string' ? outcome.description : '',
            assessmentEvidence: Array.isArray(outcome?.assessmentEvidence) ? outcome.assessmentEvidence : [],
          }
      )),
      suggestedLearningExperiences: Array.isArray(unitContent.suggestedLearningExperiences)
        ? unitContent.suggestedLearningExperiences.filter((experience) => typeof experience === 'string')
        : [],
      keyInquiryQuestions: Array.isArray(unitContent.keyInquiryQuestions)
        ? unitContent.keyInquiryQuestions.filter((question) => typeof question === 'string')
        : [],
      modules: modules.map((module, moduleIndex) => ({
        ...module,
        title: typeof module?.title === 'string' && module.title.trim()
          ? module.title
          : `Module ${moduleIndex + 1}`,
        prerequisite: typeof module?.prerequisite === 'string' ? module.prerequisite : 'None',
        topics: (
          Array.isArray(module?.topics)
            ? module.topics
            : !Array.isArray(unitContent.modules) && legacyUnitModules.length ? (legacyUnitTopics || []) : []
        ).map(normalizeTopic),
      })),
    };
  });

  if (availableLegacyModules.length) {
    const normalizedModules = availableLegacyModules.map((module, moduleIndex) => ({
      ...module,
      title: typeof module?.title === 'string' && module.title.trim() ? module.title : `Module ${moduleIndex + 1}`,
      prerequisite: typeof module?.prerequisite === 'string' ? module.prerequisite : 'None',
      topics: Array.isArray(module?.topics) ? module.topics : [],
    }));
    if (units.length) {
      units[0].modules.push(...normalizedModules);
    } else {
      units.push({ title: 'Existing content', modules: normalizedModules });
    }
  }

  return { ...courseDetails, units };
}

export function readStoredArray(key, fallback = []) {
  try {
    const storedValue = localStorage.getItem(key);
    if (!storedValue) return fallback;
    const parsedValue = JSON.parse(storedValue);
    return Array.isArray(parsedValue) ? parsedValue : fallback;
  } catch (error) {
    console.error(`Could not read ${key} from browser storage.`, error);
    return fallback;
  }
}

export function writeStoredArray(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
  if (key === courseCatalogStorageKey) {
    window.dispatchEvent(new Event(courseCatalogUpdatedEvent));
  }
}
