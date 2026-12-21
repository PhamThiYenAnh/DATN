import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { AuthUser, useAuthStore } from '@/store/authStore';
import { ENDPOINTS } from '@/api/endpoints';

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errorCode?: string | null;
  errors?: Record<string, string[]> | null;
  timestamp: string;
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface RefreshPayload {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

const axiosClient = axios.create({
  baseURL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const refreshClient = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: Error) => void;
}> = [];

function processQueue(error: Error | null, token: string | null) {
  failedQueue.forEach((p) => {
    if (error || !token) {
      p.reject(error ?? new Error('Phiên đăng nhập đã hết hạn.'));
    } else {
      p.resolve(token);
    }
  });
  failedQueue = [];
}

axiosClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const originalRequest = error.config as RetryableConfig | undefined;
    const isAuthEndpoint =
      originalRequest?.url?.includes(ENDPOINTS.AUTH.LOGIN) ||
      originalRequest?.url?.includes(ENDPOINTS.AUTH.REGISTER) ||
      originalRequest?.url?.includes(ENDPOINTS.AUTH.REFRESH);

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      const currentRefresh = useAuthStore.getState().refreshToken;
      if (!currentRefresh) {
        useAuthStore.getState().logout();
        return Promise.reject(new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'));
      }

      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return axiosClient(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await refreshClient.post<ApiResponse<RefreshPayload>>(
          ENDPOINTS.AUTH.REFRESH,
          { refreshToken: currentRefresh }
        );
        const { accessToken, refreshToken, user } = data.data;
        useAuthStore.getState().setAuth(accessToken, refreshToken, user);
        processQueue(null, accessToken);
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return axiosClient(originalRequest);
      } catch {
        const err = new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        processQueue(err, null);
        useAuthStore.getState().logout();
        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }

    let payload = error.response?.data as ApiResponse<unknown> | Blob | undefined;
    if (
      payload instanceof Blob &&
      payload.type.toLowerCase().includes('json')
    ) {
      try {
        const text = await payload.text();
        payload = JSON.parse(text) as ApiResponse<unknown>;
      } catch {
        payload = undefined;
      }
    }

    const parsedApiError =
      payload && !(payload instanceof Blob) ? payload : undefined;

    const validationErrors = parsedApiError?.errors;
    const firstFieldError = validationErrors
      ? Object.values(validationErrors).flat()[0]
      : undefined;

    const message =
      firstFieldError ||
      parsedApiError?.message ||
      error.message ||
      'Không thể kết nối tới máy chủ. Vui lòng thử lại.';

    return Promise.reject(new Error(message));
  }
);

export default axiosClient;
