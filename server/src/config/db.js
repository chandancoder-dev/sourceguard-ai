import mongoose from "mongoose";

const DB_NAME = "sourceguard";

const formatMongoError = (error) => {
  if (!error) {
    return "Unknown MongoDB connection error.";
  }

  if (
    error.code === 18 ||
    error.code === 8000 ||
    /authentication failed|bad auth/i.test(error.message)
  ) {
    return "MongoDB authentication failed. Verify the database username, URL-encoded password, and user permissions in MongoDB Atlas.";
  }

  if (
    error.name === "MongoParseError" ||
    error.name === "MongoAPIError"
  ) {
    return "Invalid MONGODB_URI format. Ensure it starts with mongodb:// or mongodb+srv:// and contains valid connection options.";
  }

  if (error.name === "MongooseServerSelectionError") {
    return "Could not reach MongoDB Atlas. Check your Network Access IP allowlist, cluster status, and internet/DNS connectivity.";
  }

  return error.message;
};

export const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI?.trim();

  if (!mongoURI) {
    const error = new Error(
      "MONGODB_URI is missing. Define it in server/.env or the repository root .env file.",
    );
    console.error("MongoDB connection failed:", error.message);
    throw error;
  }

  try {
    await mongoose.connect(mongoURI, {
      dbName: DB_NAME,
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MongoDB connected successfully!");
    console.log("Database:", mongoose.connection.name);
  } catch (error) {
    console.error("MongoDB connection failed:", formatMongoError(error));
    throw error;
  }
};
