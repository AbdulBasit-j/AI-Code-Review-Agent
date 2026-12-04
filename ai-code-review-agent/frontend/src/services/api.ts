import axios from 'axios';
import type { ReviewRequest, ReviewResponse, HealthResponse } from '../types';

const api = axios.create({
  baseURL: '/api',
  timeout: 300000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.error || error.message || 'An error occurred';
    return Promise.reject(new Error(message));
  }
);

export const apiService = {
  async healthCheck(): Promise<HealthResponse> {
    const { data } = await api.get<HealthResponse>('/health');
    return data;
  },

  async reviewPR(request: ReviewRequest): Promise<ReviewResponse> {
    const { data } = await api.post<ReviewResponse>('/review', request);
    return data;
  },

  async getReview(id: string): Promise<ReviewResponse> {
    const { data } = await api.get<ReviewResponse>(`/review/${id}`);
    return data;
  },

  async getRecentReviews(limit = 20): Promise<{ reviews: ReviewResponse[] }> {
    const { data } = await api.get('/review', { params: { limit } });
    return data;
  },
};

export default apiService;