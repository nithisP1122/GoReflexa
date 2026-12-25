import api from './api';

export const authService = {
  register: async (data: {
    name: string;
    username: string;
    email: string;
    password: string;
    termsAccepted?: boolean;
    privacyAccepted?: boolean;
  }) => {
    const res = await api.post('/auth/register', data);
    return res.data;
  },

  verifyEmail: async (email: string, otp: string) => {
    const res = await api.post('/auth/verify-email', { email, otp });
    return res.data;
  },

  resendVerificationOtp: async (email: string) => {
    const res = await api.post('/auth/resend-verification-otp', { email });
    return res.data;
  },

  login: async (data: { emailOrUsername?: string; email?: string; username?: string; password: string }) => {
    const res = await api.post('/auth/login', data);
    return res.data;
  },

  forgotPassword: async (email: string) => {
    const res = await api.post('/auth/forgot-password', { email });
    return res.data;
  },

  verifyOtp: async (email: string, otp: string) => {
    const res = await api.post('/auth/verify-otp', { email, otp });
    return res.data;
  },

  resetPassword: async (data: {
    email: string;
    resetToken?: string;
    otp?: string;
    newPassword: string;
  }) => {
    const res = await api.post('/auth/reset-password', data);
    return res.data;
  },

  getMe: async () => {
    const res = await api.get('/auth/me');
    return res.data;
  },

  updateProfile: async (formData: FormData | { name?: string; bio?: string }) => {
    const isFormData = formData instanceof FormData;
    const res = await api.put('/auth/profile', formData, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {},
    });
    return res.data;
  },

  changePassword: async (data: { currentPassword: string; newPassword: string; confirmPassword?: string }) => {
    const res = await api.put('/auth/change-password', data);
    const freshToken = res.data?.data?.token;
    if (typeof window !== 'undefined' && typeof freshToken === 'string' && freshToken.trim()) {
      localStorage.setItem('token', freshToken.trim());
    }
    return res.data;
  },

  logoutAllSessions: async () => {
    const res = await api.post('/auth/logout-all');
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
    return res.data;
  },
};
