import { mysqlTable, text, int, boolean, timestamp } from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";

export const programsTable = mysqlTable("programs", {
  id: int("id").primaryKey().autoincrement(),
  title: text("title").notNull(),
  posterUrl: text("poster_url"),
  ageRating: text("age_rating"),
  genre: text("genre"),
  creators: text("creators"),
  cast: text("cast"),
  description: text("description"),
  country: text("country"),
  releaseYear: int("release_year"),
  durationMinutes: int("duration_minutes"),
  trailerUrl: text("trailer_url"),
  published: boolean("published").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at"),
});

export const insertProgramSchema = createInsertSchema(programsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertProgram = typeof programsTable.$inferInsert;
export type Program = typeof programsTable.$inferSelect;
