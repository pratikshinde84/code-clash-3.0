import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const API_ORIGIN = API_URL.replace(/\/api\/?$/, '');

const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('cc_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response && err.response.status === 401) {
      const path = window.location.pathname;
      localStorage.removeItem('cc_token');
      localStorage.removeItem('cc_user');
      if (!path.startsWith('/admin')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export const errorMessage = (err, fallback = 'Something went wrong.') =>
  (err.response && err.response.data && err.response.data.error) || fallback;

export const assetUrl = (p) => (p ? `${API_ORIGIN}${p}` : null);

export default api;
