export interface ValidationFieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly errors?: ValidationFieldError[];
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    errors?: ValidationFieldError[],
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface ErrorPayload {
  message?: string;
  errors?: ValidationFieldError[];
  retryAfterSeconds?: number;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: "include",
  });

  const payload = (await response.json().catch(() => ({}))) as T & ErrorPayload;

  if (!response.ok) {
    throw new ApiError(
      payload.message || `Request failed with status ${response.status}`,
      response.status,
      payload.errors,
      payload.retryAfterSeconds
    );
  }

  return payload;
}

export function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      let parsed: (T & ErrorPayload) | null = null;
      try {
        parsed = JSON.parse(xhr.responseText) as T & ErrorPayload;
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsed) {
        resolve(parsed);
        return;
      }

      reject(
        new ApiError(
          parsed?.message || `Upload failed with status ${xhr.status}`,
          xhr.status,
          parsed?.errors
        )
      );
    };

    xhr.onerror = () => {
      reject(new ApiError("Network error while uploading files.", 0));
    };

    xhr.send(formData);
  });
}
