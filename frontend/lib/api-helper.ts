"use client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:1000';

interface FetchOptions extends RequestInit {
  requireAuth?: boolean;
}

type SessionExpiredCallback = () => void;

let sessionExpiredCallback: SessionExpiredCallback | null = null;
let lastSessionExpiredAt = 0;

export const setSessionExpiredCallback = (callback: SessionExpiredCallback | null) => {
  sessionExpiredCallback = callback;
};

export const clearAuthStorage = () => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('user');
};

export const getTokenExpirationMs = (token: string | null | undefined): number | null => {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));

    if (typeof payload.exp !== 'number') return null;
    return payload.exp * 1000;
  } catch {
    return null;
  }
};

export const isTokenExpired = (token: string | null | undefined): boolean => {
  if (!token) return true;
  const expMs = getTokenExpirationMs(token);
  if (expMs === null) return true;
  return Date.now() >= expMs;
};

export const notifySessionExpired = () => {
  clearAuthStorage();

  const now = Date.now();
  if (now - lastSessionExpiredAt < 1000) {
    return;
  }
  lastSessionExpiredAt = now;

  if (sessionExpiredCallback) {
    sessionExpiredCallback();
  }
};

export class ApiHelper {
  private static getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('token');
  }

  private static getHeaders(requireAuth: boolean = false): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    if (requireAuth) {
      const token = this.getToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    return headers;
  }

  static async fetch(
    endpoint: string,
    options: FetchOptions = {}
  ): Promise<Response> {
    const { requireAuth = false, headers = {}, ...restOptions } = options;

    if (requireAuth) {
      const token = this.getToken();
      if (token && isTokenExpired(token)) {
        notifySessionExpired();
        throw new Error('SESSION_EXPIRED');
      }
    }

    const defaultHeaders = this.getHeaders(requireAuth);
    const mergedHeaders = { ...defaultHeaders, ...headers };

    const url = endpoint.startsWith('http') ? endpoint : `${API_URL}${endpoint}`;

    console.log('API Request:', {
      url,
      method: options.method || 'GET',
      hasAuth: Object.prototype.hasOwnProperty.call(mergedHeaders, 'Authorization'),
    });

    const response = await fetch(url, {
      ...restOptions,
      headers: mergedHeaders,
    });

    console.log('API Response:', {
      url,
      status: response.status,
      ok: response.ok,
    });

    // Handle session expiry (401 Unauthorized)
    if (response.status === 401) {
      notifySessionExpired();
      throw new Error('SESSION_EXPIRED');
    }

    return response;
  }

  static async json<T>(
    endpoint: string,
    options: FetchOptions = {}
  ): Promise<T> {
    const response = await this.fetch(endpoint, options);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `HTTP Error: ${response.status}`);
    }

    return response.json();
  }

  static async uploadFile(
    endpoint: string,
    file: File,
    fieldName: string = 'image'
  ): Promise<any> {
    const formData = new FormData();
    formData.append(fieldName, file);

    const token = this.getToken();
    if (!token) {
      throw new Error('Authentication required. Please login again.');
    }

    if (isTokenExpired(token)) {
      notifySessionExpired();
      throw new Error('SESSION_EXPIRED');
    }

    const url = endpoint.startsWith('http') ? endpoint : `${API_URL}${endpoint}`;

    console.log('File Upload Request:', {
      url,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      hasToken: !!token,
    });

    const response = await fetch(url, {
      method: 'POST',
      body: formData,
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    console.log('Upload Response:', {
      status: response.status,
      ok: response.ok,
    });

    if (!response.ok) {
      if (response.status === 401) {
        notifySessionExpired();
        throw new Error('SESSION_EXPIRED');
      }

      const errorText = await response.text();
      console.error('Upload error response:', errorText);

      try {
        const error = JSON.parse(errorText);
        throw new Error(error.message || 'Upload failed');
      } catch {
        throw new Error(`Upload failed with status ${response.status}`);
      }
    }

    return response.json();
  }
}
