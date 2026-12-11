import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

const matches = (given: string, expected: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

export const validateCvplaceKey = function (req: Request, res: Response, next: NextFunction) {
  const expected = process.env.CVPLACE_HANDOFF_SECRET?.trim();
  if (!expected) return res.status(503).json({ message: "CVplace handoff is not configured" });

  const given = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (!given || !matches(given, expected)) return res.status(401).json({ message: "Invalid partner key" });

  next();
};
