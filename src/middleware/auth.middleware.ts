import type {
    Request,
    Response,
    NextFunction,
  } from "express";
  import type { JwtPayload } from "jsonwebtoken";
  import { verifyAccessToken } from "../utils/auth-token";
  
  declare global {
    namespace Express {
      interface Request {
        authUserId?: string;
      }
    }
  }
  
  export const requireAuth = (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    const authorization = req.headers.authorization;
  
    if (!authorization?.startsWith("Bearer ")) {
      res.status(401).json({
        message: "Access token required",
      });
      return;
    }
  
    const token = authorization.slice(7);
  
    try {
      const decoded = verifyAccessToken(token);
  
      if (
        typeof decoded === "string" ||
        typeof (decoded as JwtPayload).sub !== "string"
      ) {
        res.status(401).json({
          message: "Invalid access token",
        });
        return;
      }
  
      req.authUserId = (decoded as JwtPayload).sub;
  
      next();
    } catch {
      res.status(401).json({
        message: "Invalid or expired access token",
      });
    }
  };
  