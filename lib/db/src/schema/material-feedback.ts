import { mysqlTable, int, text, varchar, timestamp, unique, index } from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const materialCommentsTable = mysqlTable("material_comments", {
  id: int("id").primaryKey().autoincrement(),
  materialType: varchar("material_type", { length: 24 }).notNull(),
  materialId: varchar("material_id", { length: 64 }).notNull(),
  userId: int("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  parentId: int("parent_id").references((): any => materialCommentsTable.id, { onDelete: "cascade" }),
}, (table) => ({
  targetIndex: index("material_comments_target_idx").on(table.materialType, table.materialId, table.createdAt),
  parentIndex: index("material_comments_parent_idx").on(table.parentId),
}));

export const materialReactionsTable = mysqlTable("material_reactions", {
  id: int("id").primaryKey().autoincrement(),
  materialType: varchar("material_type", { length: 24 }).notNull(),
  materialId: varchar("material_id", { length: 64 }).notNull(),
  userId: int("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 16 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  oneReactionPerUser: unique("material_reactions_unique").on(table.materialType, table.materialId, table.userId),
  targetIndex: index("material_reactions_target_idx").on(table.materialType, table.materialId),
}));

export const insertMaterialCommentSchema = createInsertSchema(materialCommentsTable).omit({ id: true, createdAt: true });
export type InsertMaterialComment = z.infer<typeof insertMaterialCommentSchema>;
export type MaterialComment = typeof materialCommentsTable.$inferSelect;
