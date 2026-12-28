export function notFoundHandler(request, response) {
  response.status(404).json({ success: false, message: 'Resource not found.' });
}

export function errorHandler(error, request, response, next) {
  if (response.headersSent) return next(error);

  const status = error.status || (error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 500);
  if (status >= 500) console.error(error);
  response.status(status).json({
    success: false,
    message: status >= 500 ? 'An unexpected server error occurred.' : error.message,
    ...(error.details ? { errors: error.details } : {}),
  });
}
