/** The ones that other services answer. For our own answers, AdonisJS has a method for each. */
export const HttpStatus = {
  Ok: 200,
  Unauthorized: 401,
  Forbidden: 403,
  NotFound: 404,
  TooManyRequests: 429,
  InternalServerError: 500,
} as const
