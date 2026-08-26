import { describe, expect, it } from "vitest";
import {
  validateAudioFile,
  validateResumeFile,
  validateTextField,
} from "./validation";

describe("validateResumeFile", () => {
  it("accepts a non-empty PDF", () => {
    expect(validateResumeFile(new File(["pdf"], "resume.pdf", {
      type: "application/pdf",
    }))).toBeNull();
  });

  it("requires a File with a PDF type or extension", () => {
    expect(validateResumeFile("resume.pdf")).toBe("Resume file is required");
    expect(validateResumeFile(new File(["text"], "resume.txt", {
      type: "text/plain",
    }))).toBe("Resume file must be a PDF");
  });

  it("rejects empty and oversized files", () => {
    expect(validateResumeFile(new File([], "resume.pdf", {
      type: "application/pdf",
    }))).toBe("Resume file must not be empty");
    expect(validateResumeFile(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "resume.pdf", {
      type: "application/pdf",
    }))).toBe("Resume file must be 5 MB or smaller");
  });
});

describe("validateAudioFile", () => {
  it("accepts audio and webm video files", () => {
    expect(validateAudioFile(new File(["audio"], "answer.webm", {
      type: "audio/webm",
    }))).toBeNull();
    expect(validateAudioFile(new File(["audio"], "answer.webm", {
      type: "video/webm",
    }))).toBeNull();
  });

  it("rejects invalid, empty, and oversized audio", () => {
    expect(validateAudioFile(new File(["text"], "answer.txt", {
      type: "text/plain",
    }))).toBe("Audio file must use an audio MIME type");
    expect(validateAudioFile(new File([], "answer.webm", {
      type: "audio/webm",
    }))).toBe("Audio file must not be empty");
    expect(validateAudioFile(new File([new Uint8Array(25 * 1024 * 1024 + 1)], "answer.webm", {
      type: "audio/webm",
    }))).toBe("Audio file must be 25 MB or smaller");
  });
});

describe("validateTextField", () => {
  it("requires trimmed non-empty text", () => {
    expect(validateTextField(undefined, "Job description", 20_000))
      .toBe("Job description is required");
    expect(validateTextField("   ", "Job description", 20_000))
      .toBe("Job description is required");
  });

  it("enforces the configured maximum length", () => {
    expect(validateTextField("abcd", "Questions", 3))
      .toBe("Questions must be 3 characters or fewer");
    expect(validateTextField("abc", "Questions", 3)).toBeNull();
  });
});
