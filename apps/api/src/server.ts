import { createServer } from "http";
import { app } from "./app.js";
import { auth } from "./lib/auth.js";
import { createApiCorsMiddleware } from "./lib/origins.js";
import { attachSocketServer } from "./lib/socket.js";
import { toNodeHandler } from "better-auth/node";
import { createRateLimiter } from "./middleware/rate-limit.js";

const authHandler = toNodeHandler(auth);
const authWriteLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: "auth",
  message: "Too many authentication attempts. Please try again later.",
});

const corsMiddleware = createApiCorsMiddleware();

const server = createServer(async (req, res) => {
  try {
    const url = req.url || "";

    if (url === "/api/auth" || url.startsWith("/api/auth/") || url.startsWith("/api/auth?")) {
      corsMiddleware(req, res, () => {
        const isAuthCredentialPost =
          req.method === "POST" &&
          (url.startsWith("/api/auth/sign-in") ||
            url.startsWith("/api/auth/sign-up") ||
            url.startsWith("/api/auth/request-password-reset") ||
            url.startsWith("/api/auth/reset-password"));

        const runAuth = () => {
          authHandler(req, res).catch((err) => {
            console.error("Auth handler error:", err);
            if (!res.headersSent) {
              res.writeHead(500, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ status: "error", message: "Internal server error" }));
            }
          });
        };

        if (isAuthCredentialPost) {
          authWriteLimiter(req as any, res as any, runAuth);
        } else {
          runAuth();
        }
      });
    } else {
      app(req, res);
    }
  } catch (err) {
    console.error("Request handler error:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "error", message: "Internal server error" }));
    }
  }
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
});

process.on("unhandledRejection", (err) => {
  console.error("Unhandled rejection:", err);
});

const port = Number(process.env.PORT || 4001);

// Real-time layer (Socket.IO) - shares the HTTP server so a single port
// serves both the REST API and the websocket.
attachSocketServer(server);

server.listen(port, "0.0.0.0", () => {
  console.log(`Server is running on port ${port}`);
});
