import axios from 'axios';

const learningApi = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000',
});

learningApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('jwt_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const getLearningApiError = (error, fallback) => (
  error.response?.data?.message || fallback
);

export const getAllPages = async (url, collectionKey, config = {}) => {
  const items = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const { data } = await learningApi.get(url, {
      ...config,
      params: { ...config.params, page, limit: 100 },
    });
    if (!Array.isArray(data[collectionKey])) {
      throw new Error(`The paginated response did not include a ${collectionKey} list.`);
    }
    if (!Number.isSafeInteger(data.pagination?.totalPages) || data.pagination.totalPages < 0) {
      throw new Error('The paginated response did not include valid page metadata.');
    }

    items.push(...data[collectionKey]);
    totalPages = data.pagination.totalPages;
    page += 1;
  }

  return items;
};

const responseCollectionKeys = ['submissions', 'quizAttempts', 'discussionPosts'];

export const getAllActivityResponsePages = async (url, config = {}) => {
  const result = Object.fromEntries(responseCollectionKeys.map((key) => [key, []]));
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const { data } = await learningApi.get(url, {
      ...config,
      params: { ...config.params, page, limit: 100 },
    });
    if (responseCollectionKeys.some((key) => !Array.isArray(data[key]))) {
      throw new Error('The activity response did not include all response lists.');
    }
    const pageMetadata = responseCollectionKeys.map((key) => data.pagination?.[key]?.totalPages);
    if (pageMetadata.some((value) => !Number.isSafeInteger(value) || value < 0)) {
      throw new Error('The activity response did not include valid page metadata.');
    }

    for (const key of responseCollectionKeys) result[key].push(...data[key]);
    totalPages = Math.max(...pageMetadata);
    page += 1;
  }

  return result;
};

export default learningApi;
