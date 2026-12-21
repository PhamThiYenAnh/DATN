import axiosClient, { ApiResponse } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import { FacultyFollowResult, FacultyProfile } from './types';

export const facultiesApi = {
  async getProfile(id: string): Promise<FacultyProfile> {
    const { data } = await axiosClient.get<ApiResponse<FacultyProfile>>(
      ENDPOINTS.CATALOG.FACULTY_PROFILE(id)
    );
    return data.data;
  },

  async follow(id: string): Promise<FacultyFollowResult> {
    const { data } = await axiosClient.post<ApiResponse<FacultyFollowResult>>(
      ENDPOINTS.CATALOG.FACULTY_FOLLOW(id)
    );
    return data.data;
  },

  async unfollow(id: string): Promise<FacultyFollowResult> {
    const { data } = await axiosClient.delete<ApiResponse<FacultyFollowResult>>(
      ENDPOINTS.CATALOG.FACULTY_FOLLOW(id)
    );
    return data.data;
  },
};
