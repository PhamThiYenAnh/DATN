import axiosClient, { ApiResponse, PagedResult } from '@/api/axiosClient';
import { ENDPOINTS } from '@/api/endpoints';
import {
  AdjustReputationPayload,
  AdminCreateUserPayload,
  AdminDrlCategoryItem,
  AdminFacultyItem,
  AdminSemesterItem,
  AdminUpdateUserPayload,
  AdminUserFilterParams,
  AdminUserItem,
  CreateSemesterPayload,
  StudentImportResult,
  UpdateSemesterPayload,
  UpsertDrlCategoryPayload,
  UpsertFacultyPayload,
} from './types';

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const adminManagementApi = {
  // --- Faculties / University Units ---
  async listFaculties(): Promise<AdminFacultyItem[]> {
    const { data } = await axiosClient.get<ApiResponse<AdminFacultyItem[]>>(ENDPOINTS.ADMIN.FACULTIES);
    return data.data;
  },

  async createFaculty(payload: UpsertFacultyPayload): Promise<AdminFacultyItem> {
    const { data } = await axiosClient.post<ApiResponse<AdminFacultyItem>>(
      ENDPOINTS.ADMIN.FACULTIES,
      payload
    );
    return data.data;
  },

  async updateFaculty(id: string, payload: UpsertFacultyPayload): Promise<AdminFacultyItem> {
    const { data } = await axiosClient.put<ApiResponse<AdminFacultyItem>>(
      ENDPOINTS.ADMIN.FACULTY_DETAIL(id),
      payload
    );
    return data.data;
  },

  async toggleFacultyStatus(id: string, isActive: boolean): Promise<AdminFacultyItem> {
    const { data } = await axiosClient.patch<ApiResponse<AdminFacultyItem>>(
      ENDPOINTS.ADMIN.FACULTY_STATUS(id),
      { isActive }
    );
    return data.data;
  },

  async deleteFaculty(id: string): Promise<void> {
    await axiosClient.delete(ENDPOINTS.ADMIN.FACULTY_DETAIL(id));
  },

  // --- DRL Categories ---
  async listDrlCategories(): Promise<AdminDrlCategoryItem[]> {
    const { data } = await axiosClient.get<ApiResponse<AdminDrlCategoryItem[]>>(
      ENDPOINTS.ADMIN.DRL_CATEGORIES
    );
    return data.data;
  },

  async createDrlCategory(payload: UpsertDrlCategoryPayload): Promise<AdminDrlCategoryItem> {
    const { data } = await axiosClient.post<ApiResponse<AdminDrlCategoryItem>>(
      ENDPOINTS.ADMIN.DRL_CATEGORIES,
      payload
    );
    return data.data;
  },

  async updateDrlCategory(id: string, payload: UpsertDrlCategoryPayload): Promise<AdminDrlCategoryItem> {
    const { data } = await axiosClient.put<ApiResponse<AdminDrlCategoryItem>>(
      ENDPOINTS.ADMIN.DRL_CATEGORY_DETAIL(id),
      payload
    );
    return data.data;
  },

  async deleteDrlCategory(id: string): Promise<void> {
    await axiosClient.delete(ENDPOINTS.ADMIN.DRL_CATEGORY_DETAIL(id));
  },

  // --- Semesters ---
  async listSemesters(): Promise<AdminSemesterItem[]> {
    const { data } = await axiosClient.get<ApiResponse<AdminSemesterItem[]>>(ENDPOINTS.ADMIN.SEMESTERS);
    return data.data;
  },

  async createSemester(payload: CreateSemesterPayload): Promise<AdminSemesterItem> {
    const { data } = await axiosClient.post<ApiResponse<AdminSemesterItem>>(
      ENDPOINTS.ADMIN.SEMESTERS,
      payload
    );
    return data.data;
  },

  async updateSemester(id: string, payload: UpdateSemesterPayload): Promise<AdminSemesterItem> {
    const { data } = await axiosClient.put<ApiResponse<AdminSemesterItem>>(
      ENDPOINTS.ADMIN.SEMESTER_DETAIL(id),
      payload
    );
    return data.data;
  },

  async setCurrentSemester(id: string): Promise<AdminSemesterItem> {
    const { data } = await axiosClient.patch<ApiResponse<AdminSemesterItem>>(
      ENDPOINTS.ADMIN.SEMESTER_SET_CURRENT(id)
    );
    return data.data;
  },

  async toggleSemesterLock(id: string, isLocked: boolean): Promise<AdminSemesterItem> {
    const { data } = await axiosClient.patch<ApiResponse<AdminSemesterItem>>(
      ENDPOINTS.ADMIN.SEMESTER_LOCK(id),
      { isLocked }
    );
    return data.data;
  },

  // --- Users & Import ---
  async listUsers(params: AdminUserFilterParams = {}): Promise<PagedResult<AdminUserItem>> {
    const { data } = await axiosClient.get<ApiResponse<PagedResult<AdminUserItem>>>(
      ENDPOINTS.ADMIN.USERS,
      { params }
    );
    return data.data;
  },

  async createUser(payload: AdminCreateUserPayload): Promise<AdminUserItem> {
    const { data } = await axiosClient.post<ApiResponse<AdminUserItem>>(ENDPOINTS.ADMIN.USERS, payload);
    return data.data;
  },

  async updateUser(id: string, payload: AdminUpdateUserPayload): Promise<AdminUserItem> {
    const { data } = await axiosClient.put<ApiResponse<AdminUserItem>>(
      ENDPOINTS.ADMIN.USER_DETAIL(id),
      payload
    );
    return data.data;
  },

  async updateUserStatus(id: string, isActive: boolean): Promise<AdminUserItem> {
    const { data } = await axiosClient.patch<ApiResponse<AdminUserItem>>(
      ENDPOINTS.ADMIN.USER_STATUS(id),
      { isActive }
    );
    return data.data;
  },

  async downloadStudentImportTemplate(): Promise<void> {
    const res = await axiosClient.get<Blob>(ENDPOINTS.ADMIN.USER_IMPORT_TEMPLATE, {
      responseType: 'blob',
    });
    triggerBlobDownload(res.data, 'Mau_Import_SinhVien.xlsx');
  },

  async importStudentsExcel(file: File): Promise<StudentImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await axiosClient.post<ApiResponse<StudentImportResult>>(
      ENDPOINTS.ADMIN.USER_IMPORT_STUDENTS,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return data.data;
  },

  async adjustReputation(id: string, payload: AdjustReputationPayload): Promise<AdminUserItem> {
    const { data } = await axiosClient.post<ApiResponse<AdminUserItem>>(
      ENDPOINTS.ADMIN.USER_ADJUST_REPUTATION(id),
      payload
    );
    return data.data;
  },
};
