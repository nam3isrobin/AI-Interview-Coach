const MAX_RESUME_SIZE = 5 * 1024 * 1024;
const MAX_AUDIO_SIZE = 25 * 1024 * 1024;

export function validateResumeFile(value: unknown): string | null {
  if (!(value instanceof File)) {
    return "Resume file is required";
  }

  const isPdf = value.type.toLowerCase() === "application/pdf"
    || value.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    return "Resume file must be a PDF";
  }
  if (value.size === 0) {
    return "Resume file must not be empty";
  }
  if (value.size > MAX_RESUME_SIZE) {
    return "Resume file must be 5 MB or smaller";
  }

  return null;
}

export function validateAudioFile(value: unknown): string | null {
  if (!(value instanceof File)) {
    return "Audio file is required";
  }

  const mimeType = value.type.toLowerCase();
  if (!mimeType.startsWith("audio/") && mimeType !== "video/webm") {
    return "Audio file must use an audio MIME type";
  }
  if (value.size === 0) {
    return "Audio file must not be empty";
  }
  if (value.size > MAX_AUDIO_SIZE) {
    return "Audio file must be 25 MB or smaller";
  }

  return null;
}

export function validateTextField(
  value: unknown,
  fieldName: string,
  maxLength: number
): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return `${fieldName} is required`;
  }
  if (value.length > maxLength) {
    return `${fieldName} must be ${maxLength} characters or fewer`;
  }

  return null;
}
