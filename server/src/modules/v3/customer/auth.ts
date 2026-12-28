import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import mongoose from "mongoose";
import { PortalError } from "@amicure/shared";
import { verifyPortalAccessToken } from "../../../config/auth";
import { User } from "../../users/model";

export interface V3CustomerIdentity {
  patientId: string;
  authMode: "v2_portal" | "v1_customer";
  role: "customer";
}

declare global {
  namespace Express {
    interface Request {
      v3Customer?: V3CustomerIdentity;
    }
  }
}

const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

/**
 * Authenticates V3 customer requests against BOTH:
 *  - V2 Customer Portal JWT (`verifyPortalAccessToken(token, "customer")`)
 *  - V1 Customer JWT (`role === "customer"` strictly enforced)
 *
 * Non-customer roles (pharmacist, rider, admin, pharmacy_staff) are unconditionally rejected so
 * V3 patient routes can never be accessed by another portal token or staff role.
 */
export async function authenticateV3Customer(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.header("authorization")?.match(BEARER_PATTERN)?.[1];
  if (!token) {
    next(new PortalError("UNAUTHENTICATED", "A valid customer bearer token is required."));
    return;
  }

  // 1. Try V2 Customer Portal JWT first
  try {
    const claims = verifyPortalAccessToken(token, "customer");
    if (claims.role !== "customer") {
      next(new PortalError("FORBIDDEN", "Only customer accounts may access patient resources."));
      return;
    }
    req.v3Customer = {
      patientId: claims.sub,
      authMode: "v2_portal",
      role: "customer",
    };
    next();
    return;
  } catch {
    // Fall through cleanly to verify if this is a V1 customer token
  }

  // 2. Try V1 JWT restricted strictly to active `customer` users
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    next(new PortalError("UNAUTHENTICATED", "Customer authentication token is invalid."));
    return;
  }

  let payload: JwtPayload;
  try {
    const verified = jwt.verify(token, secret);
    if (typeof verified === "string") {
      throw new Error("Invalid token payload");
    }
    payload = verified;
  } catch {
    next(new PortalError("UNAUTHENTICATED", "Your session token is invalid or expired."));
    return;
  }

  const userId = payload.sub ?? payload.userId;
  if (typeof userId !== "string" || !mongoose.isValidObjectId(userId)) {
    next(new PortalError("UNAUTHENTICATED", "The session token is malformed."));
    return;
  }

  try {
    const user = await User.findById(userId).select("_id role status").lean();
    if (!user || user.status !== "active") {
      next(new PortalError("UNAUTHENTICATED", "Account is unavailable."));
      return;
    }
    if (user.role !== "customer") {
      next(new PortalError("FORBIDDEN", "Only customer sessions may access V3 customer endpoints."));
      return;
    }
    req.v3Customer = {
      patientId: user._id.toString(),
      authMode: "v1_customer",
      role: "customer",
    };
    next();
  } catch (error) {
    next(error);
  }
}
