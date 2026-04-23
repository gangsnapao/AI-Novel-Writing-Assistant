import axios, { AxiosError } from "axios";
import type { ApiResponse } from "@ai-novel/shared/types/api";
import { API_BASE_URL, API_TIMEOUT_MS } from "@/lib/constants";
import { toast } from "@/components/ui/toast";

export interface ApiHttpError extends Error {
  status?: number;
  details?: unknown;
}

declare module "axios" {
  interface AxiosRequestConfig {
    silentErrorStatuses?: number[];
  }
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
});

const ERROR_TOAST_DEDUPE_WINDOW_MS = 8_000;
const recentErrorToastAtByKey = new Map<string, number>();

const AUTO_DISMISS_SERVER_ERROR_TOAST = {
  duration: 4000,
  closeButton: false,
} as const;

function shouldShowErrorToast(title: string, description?: string): boolean {
  const now = Date.now();
  const key = `${title}::${description ?? ""}`;
  const previousAt = recentErrorToastAtByKey.get(key) ?? 0;
  if (now - previousAt < ERROR_TOAST_DEDUPE_WINDOW_MS) {
    return false;
  }
  recentErrorToastAtByKey.set(key, now);
  if (recentErrorToastAtByKey.size > 100) {
    for (const [entryKey, entryAt] of recentErrorToastAtByKey.entries()) {
      if (now - entryAt > ERROR_TOAST_DEDUPE_WINDOW_MS * 2) {
        recentErrorToastAtByKey.delete(entryKey);
      }
    }
  }
  return true;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse<unknown>>) => {
    const status = error.response?.status;
    const backendError = error.response?.data?.error;
    const backendMessage = error.response?.data?.message;
    const silentErrorStatuses = error.config?.silentErrorStatuses ?? [];
    let title = backendError ?? error.message ?? "请求失败。";
    let description = backendMessage && backendMessage !== backendError ? backendMessage : undefined;

    if (!status) {
      title = "网络连接失败，请检查网络后重试。";
      description = undefined;
    } else if (status >= 500) {
      title = backendError ?? "服务器错误，请稍后重试。";
      description = backendMessage && backendMessage !== title ? backendMessage : undefined;
    }

    if (!status || !silentErrorStatuses.includes(status)) {
      const shouldToast = shouldShowErrorToast(title, description);
      if (!shouldToast) {
        const message = description ? `${title} ${description}` : title;
        const normalizedError = new Error(
          message,
        ) as ApiHttpError;
        normalizedError.status = status;
        normalizedError.details = error.response?.data;
        return Promise.reject(normalizedError);
      }
      const isGenericServerErrorToast = title === "服务器错误，请稍后重试。";

      if (description) {
        toast.error(
          title,
          isGenericServerErrorToast
            ? {
                description,
                ...AUTO_DISMISS_SERVER_ERROR_TOAST,
              }
            : { description },
        );
      } else {
        toast.error(title, isGenericServerErrorToast ? AUTO_DISMISS_SERVER_ERROR_TOAST : undefined);
      }
    }

    const message = description ? `${title} ${description}` : title;

    const normalizedError = new Error(
      message,
    ) as ApiHttpError;
    normalizedError.status = status;
    normalizedError.details = error.response?.data;
    return Promise.reject(normalizedError);
  },
);
