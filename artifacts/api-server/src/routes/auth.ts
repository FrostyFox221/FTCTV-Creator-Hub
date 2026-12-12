import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { sendRegistrationNotification } from "../utils/mailer.js";
import { assertAuthTokenSecretConfigured, createUserToken } from "../lib/user-auth";

const router = Router();

function respondIfSessionSecretMissing(res: import("express").Response): boolean {
  try {
    assertAuthTokenSecretConfigured();
    return false;
  } catch {
    res.status(503).json({ message: "Регистрация и вход временно недоступны: сервер не настроил секрет сессий." });
    return true;
  }
}

router.post("/auth/register", async (req, res) => {
  const { username, displayName, password, email } = req.body ?? {};
  if (typeof username !== "string" || username.length < 3 || username.length > 30 || !/^[a-zA-Z0-9_]+$/.test(username)) {
    res.status(400).json({ message: "Логин: 3–30 символов, только латиница, цифры и _" });
    return;
  }
  if (typeof displayName !== "string" || displayName.length < 2 || displayName.length > 50) {
    res.status(400).json({ message: "Имя: 2–50 символов" });
    return;
  }
  if (typeof password !== "string" || password.length < 6) {
    res.status(400).json({ message: "Пароль: минимум 6 символов" });
    return;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (typeof email !== "string" || !emailRegex.test(email)) {
    res.status(400).json({ message: "Укажите корректный email" });
    return;
  }

  // Check session signing configuration before writing the account to the database.
  if (respondIfSessionSecretMissing(res)) return;

  try {
    const existing = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.username, username));
    if (existing.length > 0) {
      res.status(400).json({ message: "Этот логин уже занят" });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [{ id: newId }] = await db.insert(usersTable).values({ username, displayName, passwordHash, email }).$returningId();
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, newId));
    if (!user) {
      res.status(500).json({ message: "Не удалось завершить регистрацию. Попробуйте позже." });
      return;
    }

    const token = createUserToken({ userId: user.id, username: user.username, displayName: user.displayName });
    res.status(201).json({ token, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl });

    // Email notification failures must never turn a successful registration into an error.
    void sendRegistrationNotification({ username: user.username, displayName: user.displayName, email });
  } catch (error) {
    req.log.error({ err: error }, "Registration failed");
    const cause = error as { code?: string; cause?: { code?: string } };
    if (cause.code === "ER_DUP_ENTRY" || cause.cause?.code === "ER_DUP_ENTRY") {
      res.status(409).json({ message: "Этот логин уже занят" });
      return;
    }
    if (!res.headersSent) res.status(500).json({ message: "Не удалось завершить регистрацию. Попробуйте позже." });
  }
});

router.post("/auth/login", async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password) {
    res.status(400).json({ message: "Неверные данные" });
    return;
  }
  if (respondIfSessionSecretMissing(res)) return;

  try {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.username, username));
    if (!user) {
      res.status(401).json({ message: "Неверный логин или пароль" });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ message: "Неверный логин или пароль" });
      return;
    }

    const token = createUserToken({ userId: user.id, username: user.username, displayName: user.displayName });
    res.json({ token, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl });
  } catch (error) {
    req.log.error({ err: error }, "Login failed");
    if (!res.headersSent) res.status(500).json({ message: "Не удалось выполнить вход. Попробуйте позже." });
  }
});

export default router;
