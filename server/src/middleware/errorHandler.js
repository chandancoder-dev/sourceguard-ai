import mongoose from "mongoose";
import { AppError } from "../utils/errors.js";

export const notFoundHandler = (req, res) => {
  res.status(404).json({
    status: "error",
    code: "NOT_FOUND",
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      status: "error",
      code: err.code,
      message: err.message,
    });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      status: "error",
      code: "INVALID_ID",
      message: "The provided identifier is not a valid MongoDB ObjectId.",
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({
      status: "error",
      code: "VALIDATION_ERROR",
      message: "Request data failed schema validation.",
    });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      status: "error",
      code: "DUPLICATE_RESOURCE",
      message: "A record with the same unique key already exists.",
    });
  }

  console.error("Unhandled API error:", err.message);

  return res.status(500).json({
    status: "error",
    code: "INTERNAL_ERROR",
    message: "An unexpected server error occurred.",
  });
};
