export class AIRequestError extends Error {
  constructor(message, status_code = 0, retry_after_ms = 0, body = "") {
    super(message);
    this.name = "AIRequestError";
    this.status_code = status_code;
    this.retry_after_ms = retry_after_ms;
    this.body = body;
  }

  toString() {
    if (!this.body) {
      return this.message;
    }

    return `${this.message}\n${this.body}`;
  }
}
