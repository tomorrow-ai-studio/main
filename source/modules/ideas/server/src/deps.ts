// Kết nối dùng chung trong tiến trình (api hoặc worker).
import { connectDb, makeLogger, storageFromEnv } from "@studio/common";
import { config } from "./config";
import * as schema from "./db/schema";

export const log = makeLogger("ideas");
export const { db, pool } = connectDb(config.DATABASE_URL, schema);
/** Bucket "ideas": dữ liệu trend thô theo lần quét */
export const storage = storageFromEnv();
