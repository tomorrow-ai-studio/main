// Kết nối dùng chung trong tiến trình (api hoặc worker).
import { connectDb, makeLogger, storageFromEnv } from "@studio/common";
import { config } from "./config";
import * as schema from "./db/schema";

export const log = makeLogger("projects");
export const { db, pool } = connectDb(config.DATABASE_URL, schema);
/** Bucket "projects": bản xuất đã chép về, thumbnail */
export const storage = storageFromEnv();
