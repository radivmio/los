export class ValidationError extends Error {
  readonly fields: Record<string, string>;

  constructor(fields: Record<string, string>, message = "Please fix the highlighted fields.") {
    super(message);
    this.name = "ValidationError";
    this.fields = fields;
  }
}

export class NotFoundError extends Error {
  constructor(message = "Not found.") {
    super(message);
    this.name = "NotFoundError";
  }
}
