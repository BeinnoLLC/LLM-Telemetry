import { createQaHandler } from "@/lib/qa/qa-report";

const handler = createQaHandler();

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handler.GET;
export const POST = handler.POST;
