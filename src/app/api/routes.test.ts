import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as evaluate } from "./evaluate/route";
import { POST as generateQuestions } from "./generate-questions/route";
import { POST as transcribe } from "./transcribe/route";

let requestNumber = 0;

function request(path: string, fields: Record<string, string | File>): NextRequest {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    formData.append(key, value);
  }
  requestNumber += 1;
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    body: formData,
    headers: { "x-forwarded-for": `test-${requestNumber}` },
  });
}

const pdf = () => new File(["pdf"], "resume.pdf", { type: "application/pdf" });

async function expectBadRequest(response: Response) {
  expect(response.status).toBe(400);
  expect((await response.json()).error).toBeTruthy();
}

describe("generate-questions route validation", () => {
  it("rejects a missing resume", async () => {
    await expectBadRequest(await generateQuestions(request("/api/generate-questions", {
      jd: "A job description",
    })));
  });

  it("rejects a non-PDF resume", async () => {
    await expectBadRequest(await generateQuestions(request("/api/generate-questions", {
      resume: new File(["text"], "resume.txt", { type: "text/plain" }),
      jd: "A job description",
    })));
  });

  it("rejects an oversized resume", async () => {
    await expectBadRequest(await generateQuestions(request("/api/generate-questions", {
      resume: new File([new Uint8Array(5 * 1024 * 1024 + 1)], "resume.pdf", {
        type: "application/pdf",
      }),
      jd: "A job description",
    })));
  });

  it("rejects a missing job description", async () => {
    await expectBadRequest(await generateQuestions(request("/api/generate-questions", {
      resume: pdf(),
    })));
  });
});

describe("transcribe route validation", () => {
  it("rejects a missing audio file", async () => {
    await expectBadRequest(await transcribe(request("/api/transcribe", {})));
  });

  it("rejects a non-audio file", async () => {
    await expectBadRequest(await transcribe(request("/api/transcribe", {
      audio: new File(["text"], "answer.txt", { type: "text/plain" }),
    })));
  });
});

describe("evaluate route validation", () => {
  it("rejects a missing resume", async () => {
    await expectBadRequest(await evaluate(request("/api/evaluate", {
      jd: "A job description",
      questions: "A question",
      transcript: "An answer",
    })));
  });

  it("rejects missing questions", async () => {
    await expectBadRequest(await evaluate(request("/api/evaluate", {
      resume: pdf(),
      jd: "A job description",
      transcript: "An answer",
    })));
  });

  it("rejects a missing transcript", async () => {
    await expectBadRequest(await evaluate(request("/api/evaluate", {
      resume: pdf(),
      jd: "A job description",
      questions: "A question",
    })));
  });
});
