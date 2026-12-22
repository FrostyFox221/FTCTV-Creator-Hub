import { mysqlTable, text, int, boolean, timestamp } from "drizzle-orm/mysql-core";
import { programsTable } from "./programs";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const scheduleTable = mysqlTable("schedule", {
  id: int("id").primaryKey().autoincrement(),
  dayOfWeek: int("day_of_week").notNull(), // 0=Mon, 6=Sun
  timeSlot: text("time_slot").notNull(), // "09:00"
  title: text("title").notNull(),
  description: text("description"),
  genre: text("genre"),
  programType: text("program_type"),
  date: text("date"), // optional display note / episode date
  scheduleDate: text("schedule_date"), // nullable YYYY-MM-DD; null keeps a weekly template
  programId: int("program_id").references(() => programsTable.id, { onDelete: "set null" }),
  isPremiere: boolean("is_premiere").notNull().default(false),
  isLiveShow: boolean("is_live_show").notNull().default(false),
  imageUrl: text("image_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertScheduleSchema = createInsertSchema(scheduleTable)
  .extend({
    scheduleDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    programId: z.number().int().positive().nullable().optional(),
  })
  .omit({ id: true, createdAt: true });
export type InsertSchedule = z.infer<typeof insertScheduleSchema>;
export type Schedule = typeof scheduleTable.$inferSelect;
