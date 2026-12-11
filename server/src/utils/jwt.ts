import jwt, { SignOptions } from "jsonwebtoken";
import { AuthJwtPayload } from "../types/auth.types";

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not defined in environment variables.");
  }
  return secret;
};

/**
 * Generates a signed JWT with the user's ID in the `sub` claim.
 */
export const signToken = (userId: string): string => {
  const secret = getJwtSecret();
  const expiresIn = (process.env.JWT_EXPIRES_IN || "1d") as SignOptions["expiresIn"];

  return jwt.sign({}, secret, {
    subject: userId,
    expiresIn,
  });
};

/**
 * Verifies a JWT signature and expiration and returns the decoded payload.
 */
export const verifyToken = (token: string): AuthJwtPayload => {
  const secret = getJwtSecret();
  const decoded = jwt.verify(token, secret);

  if (typeof decoded === "string" || !decoded.sub) {
    throw new jwt.JsonWebTokenError("Invalid token payload");
  }

  return {
    sub: decoded.sub,
    iat: decoded.iat,
    exp: decoded.exp,
  };
};
