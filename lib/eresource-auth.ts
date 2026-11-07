
import { NextRequest } from "next/server";
import mongoose from "mongoose";

import { verifyToken } from "@/lib/jwt";
import User from "@/models/User";

type JwtPayload = {
  userId?: string;
  id?: string;
  _id?: string;
};

export async function getAuthenticatedUser(request: NextRequest) {
  try {
    const token = request.cookies.get("token")?.value;

    if (!token) return null;

    const decoded = (await verifyToken(token)) as JwtPayload;

    const userId =
      decoded.userId || decoded.id || decoded._id;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return null;
    }

    const user = await User.findById(userId)
      .select("_id role")
      .lean();

    return user || null;
  } catch {
    return null;
  }
}

export function isLibrarian(user: { role?: string } | null) {
  if (!user) return false;

  return ["admin", "administrator", "librarian"].includes(
    user.role?.toLowerCase() || ""
  );
}

export function canDownload(user: { role?: string } | null) {
  if (!user) return false;

  return [
    "admin",
    "administrator",
    "librarian",
    "student",
    "staff",
  ].includes(user.role?.toLowerCase() || "");
}
