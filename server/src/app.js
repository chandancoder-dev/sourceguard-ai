import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import archiveRoutes from "./routes/archiveRoutes.js";
import consentRoutes from "./routes/consentRoutes.js";
import retrievalRoutes from "./routes/retrievalRoutes.js";
import cacheRoutes from "./routes/cacheRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
  }),
);

app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "error",
    service: "sourceguard-api",
    database: connected ? "connected" : "disconnected",
    dbName: connected ? mongoose.connection.name : null,
  });
});

app.use("/api", archiveRoutes);
app.use("/api", consentRoutes);
app.use("/api", retrievalRoutes);
app.use("/api", cacheRoutes);
app.use("/api", auditRoutes);
app.use("/api", chatRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
