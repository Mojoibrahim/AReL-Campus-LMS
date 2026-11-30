const databaseName = 'tusometec-offline-work';
const submissionStoreName = 'pending-submissions';
const courseStoreName = 'offline-courses';
export const offlineQueueChangeEvent = 'tusometec:offline-queue-change';
export const offlineSubmissionSyncedEvent = 'tusometec:offline-submission-synced';

let databaseRequest;
let syncInProgress = false;

const openDatabase = () => {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('Offline work storage is not available in this browser.'));
  }
  if (!databaseRequest) {
    databaseRequest = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(databaseName, 2);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(submissionStoreName)) request.result.createObjectStore(submissionStoreName, { keyPath: 'id' });
        if (!request.result.objectStoreNames.contains(courseStoreName)) request.result.createObjectStore(courseStoreName, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Offline work storage could not be opened.'));
    });
  }
  return databaseRequest;
};

const requestResult = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('Offline work storage request failed.'));
});

const withStore = async (storeName, mode, action) => {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, mode);
  const result = await action(transaction.objectStore(storeName));
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Offline work could not be saved.'));
    transaction.onabort = () => reject(transaction.error || new Error('Offline work storage was interrupted.'));
  });
  return result;
};

const emitQueueChange = async (userId) => {
  const count = await countQueuedSubmissions(userId);
  window.dispatchEvent(new CustomEvent(offlineQueueChangeEvent, { detail: { count, userId } }));
  return count;
};

export async function queueSubmission(submission) {
  if (!submission?.userId) throw new Error('Sign in before saving learner work offline.');
  await withStore(submissionStoreName, 'readwrite', store => requestResult(store.put({
    ...submission,
    attempts: submission.attempts || 0,
    queuedAt: submission.queuedAt || new Date().toISOString(),
    lastError: ''
  })));
  await emitQueueChange(submission.userId);
}

export async function countQueuedSubmissions(userId) {
  return (await readQueuedSubmissions(userId)).length;
}

export async function readQueuedSubmissions(userId) {
  const submissions = await withStore(submissionStoreName, 'readonly', store => requestResult(store.getAll()));
  return userId ? submissions.filter(submission => submission.userId === userId) : submissions;
}

const removeQueuedSubmission = id => withStore(submissionStoreName, 'readwrite', store => requestResult(store.delete(id)));

const updateQueuedSubmission = submission => withStore(submissionStoreName, 'readwrite', store => requestResult(store.put(submission)));

export async function cacheOfflineCourse(course, userId) {
  if (!course?.catalogId) throw new Error('Only a published course can be saved for offline learning.');
  if (!userId) throw new Error('Sign in before saving course content offline.');
  await withStore(courseStoreName, 'readwrite', store => requestResult(store.put({
    id: `course:${userId}:${course.catalogId}`,
    course,
    cachedAt: new Date().toISOString()
  })));
}

export async function readOfflineCourses(userId) {
  if (!userId) return [];
  const cached = await withStore(courseStoreName, 'readonly', store => requestResult(store.getAll()));
  const prefix = `course:${userId}:`;
  return cached.filter(entry => entry.id.startsWith(prefix)).map(entry => entry.course).filter(Boolean);
}

export async function cacheOfflineEnrollments(userId, enrollments) {
  if (!userId) return;
  await withStore(courseStoreName, 'readwrite', store => requestResult(store.put({
    id: `enrollments:${userId}`,
    enrollments,
    cachedAt: new Date().toISOString()
  })));
}

export async function readOfflineEnrollments(userId) {
  if (!userId) return [];
  const cached = await withStore(courseStoreName, 'readonly', store => requestResult(store.get(`enrollments:${userId}`)));
  return Array.isArray(cached?.enrollments) ? cached.enrollments : [];
}

export async function syncQueuedSubmissions(api, userId) {
  if (!userId) throw new Error('Sign in to synchronize saved learner work.');
  if (syncInProgress || !navigator.onLine) return { synced: 0, pending: await countQueuedSubmissions(userId) };
  syncInProgress = true;
  let synced = 0;
  try {
    const queued = (await withStore(submissionStoreName, 'readonly', store => requestResult(store.getAll())))
      .filter(submission => submission.userId === userId)
      .sort((left, right) => left.queuedAt.localeCompare(right.queuedAt));
    for (const submission of queued) {
      const formData = new FormData();
      formData.append('clientSubmissionId', submission.id);
      formData.append('responseText', submission.responseText || '');
      formData.append('evidenceType', submission.evidenceType || 'written');
      if (submission.file) formData.append('file', submission.file, submission.fileName || 'evidence');
      try {
        const { data } = await api.post(
          `/api/learning/courses/${encodeURIComponent(submission.catalogId)}/activities/${encodeURIComponent(submission.activityId)}/submissions`,
          formData,
        );
        await removeQueuedSubmission(submission.id);
        synced += 1;
        window.dispatchEvent(new CustomEvent(offlineSubmissionSyncedEvent, {
          detail: { catalogId: submission.catalogId, submission: data.submission }
        }));
      } catch (error) {
        await updateQueuedSubmission({
          ...submission,
          attempts: (submission.attempts || 0) + 1,
          lastError: error.response?.data?.message || error.message || 'Synchronization failed'
        });
        if (!error.response || error.response.status >= 500) break;
      }
    }
    return { synced, pending: await emitQueueChange(userId) };
  } finally {
    syncInProgress = false;
  }
}
