import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import mongoose from "mongoose";
import { PortalError } from "@amicure/shared";
import { verifyPortalAccessToken } from "../../../../config/auth";
import { User } from "../../../users/model";

const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

/**
 * Authenticates Consumer V4 routes under `/api/v2/customer/v4/*`.
 *
 * Enforces `req.portal === "customer"` (set by `portalContext` / `createFacade("customer")`) and
 * accepts either a V2 Customer Portal JWT or a V1 Customer JWT (`role === "customer"`),
 * rejecting non-customer roles (`pharmacist`, `rider`, `admin`, `pharmacy_staff`) with 403.
 */
export async function authenticateV4Customer(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  if (req.portal !== "customer") {
    next(new PortalError("PORTAL_MISMATCH", "This endpoint serves the customer portal only."));
    return;
  }

  const token = req.header("authorization")?.match(BEARER_PATTERN)?.[1];
  if (!token) {
    next(new PortalError("UNAUTHENTICATED", "A valid customer bearer token is required."));
    return;
  }

  // 1. V2 Customer Portal JWT
  try {
    const claims = verifyPortalAccessToken(token, "customer");
    if (claims.role !== "customer") {
      next(new PortalError("FORBIDDEN", "Only customer accounts may access this resource."));
      return;
    }
    req.portalIdentity = {
      userId: claims.sub,
      role: claims.role,
      portal: "customer",
      sessionId: claims.sessionId,
    };
    next();
    return;
  } catch {
    // Fall through to V1 customer token check
  }

  // 2. V1 Customer JWT (`role === "customer"` strictly enforced)
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    next(new PortalError("UNAUTHENTICATED", "Invalid or expired customer access token."));
    return;
  }

  let payload: JwtPayload;
  try {
    const verified = jwt.verify(token, secret);
    if (typeof verified === "string") throw new Error("Token missing object payload");
    payload = verified;
  } catch {
    next(new PortalError("UNAUTHENTICATED", "Your session has expired. Please log in again."));
    return;
  }

  const userId = payload.sub ?? payload.userId;
  if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
    next(new PortalError("UNAUTHENTICATED", "Malformed customer token."));
    return;
  }

  try {
    const user = await User.findById(userId).select("_id role status").lean();
    if (!user || user.status !== "active") {
      next(new PortalError("UNAUTHENTICATED", "Customer account is unavailable."));
      return;
    }
    if (user.role !== "customer") {
      next(new PortalError("FORBIDDEN", "Non-customer roles cannot access consumer V4 routes."));
      return;
    }
    req.portalIdentity = {
      userId: user._id.toString(),
      role: "customer",
      portal: "customer",
      sessionId: `v1:${user._id.toString()}`,
    };
    next();
  } catch (error) {
    next(error);
  }
}
