export const cbcLearningBands = [
  {
    id: 'lower-primary',
    label: 'Lower Primary',
    gradeRange: 'Grades 1–3',
    grades: [1, 2, 3],
    subjects: [
      'English',
      'Kiswahili',
      'Kenya Sign Language (KSL)',
      'Mathematics',
      'Environmental Activities',
      'Creative Activities',
      'CRE',
      'IRE',
      'HRE',
      'Indigenous Language',
    ],
  },
  {
    id: 'upper-primary',
    label: 'Upper Primary',
    gradeRange: 'Grades 4–6',
    grades: [4, 5, 6],
    subjects: [
      'English',
      'Kiswahili',
      'Science & Technology',
      'Agriculture & Nutrition',
      'Mathematics',
      'Social Studies',
      'KSL',
      'CRE',
      'IRE',
      'HRE',
      'Creative Arts',
    ],
  },
  {
    id: 'junior-secondary',
    label: 'Junior Secondary',
    gradeRange: 'Grades 7–9',
    grades: [7, 8, 9],
    subjects: [
      'Kiswahili',
      'English',
      'Mathematics',
      'Integrated Science',
      'Social Studies',
      'IRE',
      'CRE',
      'HRE',
      'Agriculture & Nutrition',
      'Pre-Technical Studies',
      'Creative Arts & Sports',
      'KSL',
    ],
  },
];

export function getCbcBandForGrade(grade) {
  const numericGrade = Number(grade);
  return cbcLearningBands.find((band) => band.grades.includes(numericGrade)) || null;
}

export function isCbcSubjectCourse(course) {
  const learningArea = typeof course?.learningArea === 'string' ? course.learningArea.trim().toLowerCase() : '';
  const title = typeof course?.title === 'string' ? course.title.trim().toLowerCase() : '';

  return cbcLearningBands.some((band) => band.subjects.some((subject) => {
    const normalizedSubject = subject.toLowerCase();
    return learningArea === normalizedSubject
      || title === normalizedSubject
      || title.startsWith(`${normalizedSubject} - grade `)
      || (/^grade [1-9] /.test(title) && title.endsWith(` ${normalizedSubject}`));
  }));
}
