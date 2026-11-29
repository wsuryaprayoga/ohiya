import { clerkClient, getAuth } from "@clerk/express";
import type { RequestHandler } from "express";

const ADMIN_EMAILS_ENV = "OHIYA_ADMIN_EMAILS";
const CACHE_MS = 5 * 60 * 1000;

type CachedDecision = { authorized: boolean; expiresAt: number };
const decisions = new Map<string, CachedDecision>();

export function configuredAdminEmails(): Set<string> {
  return new Set(
    (process.env[ADMIN_EMAILS_ENV] ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function isConfiguredAdmin(userId: string): Promise<boolean> {
  const allowedEmails = configuredAdminEmails();
  if (!allowedEmails.size) return false;

  const cached = decisions.get(userId);
  if (cached && cached.expiresAt > Date.now()) return cached.authorized;

  const user = await clerkClient.users.getUser(userId);
  const primaryEmail = user.emailAddresses.find(
    (address) => address.id === user.primaryEmailAddressId,
  )?.emailAddress?.trim().toLowerCase();
  const authorized = Boolean(primaryEmail && allowedEmails.has(primaryEmail));
  decisions.set(userId, { authorized, expiresAt: Date.now() + CACHE_MS });
  return authorized;
}

export const requireOhiyaAdmin: RequestHandler = async (req, res, next): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Silakan masuk untuk membuka dashboard admin." });
    return;
  }

  if (!configuredAdminEmails().size) {
    res.status(403).json({ error: "Akses admin belum dikonfigurasi." });
    return;
  }

  try {
    if (!(await isConfiguredAdmin(userId))) {
      res.status(403).json({ error: "Akun ini tidak memiliki akses admin Ohiya." });
      return;
    }
  } catch (error) {
    req.log.error({ err: error }, "Ohiya admin access check failed");
    res.status(503).json({ error: "Pemeriksaan akses admin belum tersedia." });
    return;
  }

  res.locals.adminUserId = userId;
  next();
};
