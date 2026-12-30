import { connection } from "next/server";
import { listAvailableModels } from "@/features/solving-workspace/server";

export async function GET() {
  await connection();
  return Response.json(listAvailableModels());
}
