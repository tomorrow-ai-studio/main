import { connectDb, makeLogger, storageFromEnv } from "@studio/common";
import { config } from "./config";
import * as schema from "./db/schema";

export const log = makeLogger("ai");
export const { db, pool } = connectDb(config.DATABASE_URL, schema);
/** Bucket "ai": artifact, ảnh, video render, bản xuất */
export const storage = storageFromEnv();
