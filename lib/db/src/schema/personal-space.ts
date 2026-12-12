import { mysqlTable, text, int, timestamp, varchar, index, uniqueIndex } from "drizzle-orm/mysql-core";
import { usersTable } from "./users";

export const userNotesTable = mysqlTable("user_notes", {
  id: int("id").primaryKey().autoincrement(),
  userId: int("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 160 }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [index("user_notes_user_id_idx").on(table.userId)]);

export const savedMaterialsTable = mysqlTable("saved_materials", {
  id: int("id").primaryKey().autoincrement(),
  userId: int("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull(),
  url: text("url").notNull(),
  urlHash: varchar("url_hash", { length: 64 }).notNull(),
  savedAt: timestamp("saved_at").defaultNow().notNull(),
}, (table) => [
  index("saved_materials_user_id_idx").on(table.userId),
  uniqueIndex("saved_materials_user_url_uq").on(table.userId, table.urlHash),
]);
