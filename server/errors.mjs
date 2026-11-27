export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.statusCode = status;
    this.code = code;
  }
}

export function errorResponse(error, reply) {
  if (error instanceof HttpError) {
    return reply
      .code(error.status)
      .send({
        success: false,
        error: { code: error.code, message: error.message },
      });
  }
  if (
    error?.name === "ZodError" ||
    error?.validation ||
    error?.statusCode === 400
  ) {
    return reply
      .code(400)
      .send({
        success: false,
        error: {
          code: "INVALID_INPUT",
          message: "提交内容有误，请检查后重试。",
        },
      });
  }
  if (error?.statusCode === 413) {
    return reply
      .code(413)
      .send({
        success: false,
        error: { code: "TOO_LARGE", message: "提交内容过大，请缩小后重试。" },
      });
  }
  if (error?.statusCode === 429) {
    return reply
      .code(429)
      .send({
        success: false,
        error: { code: "RATE_LIMITED", message: "操作过于频繁，请稍后重试。" },
      });
  }
  // Neither exception messages nor request bodies are exposed or logged.
  return reply
    .code(500)
    .send({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "服务暂时无法完成操作，请稍后重试。",
      },
    });
}
