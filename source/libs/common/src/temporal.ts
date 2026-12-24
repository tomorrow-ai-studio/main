// Tiện ích Temporal: mỗi module dùng namespace riêng (ideas, projects, ai).
import { Client, Connection } from "@temporalio/client";

export async function temporalClient(address: string, namespace: string) {
  const connection = await Connection.connect({ address });
  return new Client({ connection, namespace });
}
