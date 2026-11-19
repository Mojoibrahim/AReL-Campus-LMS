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

export default learningApi;
