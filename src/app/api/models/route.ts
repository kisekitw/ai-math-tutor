import { connection } from "next/server";
import { listAvailableModels } from "@/lib/tutor/provider";

export async function GET() {
  await connection();
  return Response.json(listAvailableModels());
}
