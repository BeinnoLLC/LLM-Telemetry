import { createQaHandler } from "@/lib/qa/qa-report";

const handler = createQaHandler();

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ action: string }>;
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  return handler.GET(request, context);
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  return handler.POST(request, context);
}
