import { index, int, mysqlTable, timestamp, varchar } from "drizzle-orm/mysql-core";

/** Pseudonymous browser IDs recorded only after the visitor opts into analytics. */
export const guestVisitorsTable = mysqlTable("guest_visitors", {
  id: int("id").primaryKey().autoincrement(),
  visitorId: varchar("visitor_id", { length: 36 }).notNull().unique(),
  firstSeenAt: timestamp("first_seen_at").defaultNow().notNull(),
  lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
  lastPath: varchar("last_path", { length: 255 }).notNull().default("/"),
}, (table) => ({
  lastSeenAtIndex: index("guest_visitors_last_seen_at_idx").on(table.lastSeenAt),
}));
