import { NextRequest, NextResponse } from "next/server";
import { AnalyzeRequestSchema, AnalysisResultSchema } from "@/lib/schema";
import { analyzeWithProviders, AnalyzeProviderError } from "@/lib/providers";
import { verifyAndSanitizeAnalysis } from "@/lib/verifier";

export const runtime = "nodejs";
export const maxDuration = 45;

export async function POST(req: NextRequest) {
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_BODY",
          message: "Request body must be valid JSON containing requestText.",
          retryable: false,
        },
      },
      { status: 400 }
    );
  }

  const parsedInput = AnalyzeRequestSchema.safeParse(payload);
  if (!parsedInput.success) {
    const firstIssue = parsedInput.error.issues[0]?.message || "Please provide a valid client project request.";
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: firstIssue,
          retryable: false,
        },
      },
      { status: 400 }
    );
  }

  const { requestText } = parsedInput.data;

  try {
    const providerResult = await analyzeWithProviders(requestText);
    const verified = verifyAndSanitizeAnalysis(requestText, providerResult.raw);

    const responseBody = {
      ...verified,
      meta: {
        provider: providerResult.provider,
        model: providerResult.model,
        fallbackUsed: providerResult.fallbackUsed,
        analyzedAt: new Date().toISOString(),
      },
    };

    const finalCheck = AnalysisResultSchema.safeParse(responseBody);
    if (!finalCheck.success) {
      return NextResponse.json(
        {
          error: {
            code: "OUTPUT_VALIDATION_ERROR",
            message: "Verified brief failed output validation. Please retry.",
            retryable: true,
          },
        },
        { status: 502 }
      );
    }

    return NextResponse.json(finalCheck.data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof AnalyzeProviderError) {
      return NextResponse.json(
        {
          error: {
            code: err.code,
            message: err.message,
            retryable: err.retryable,
          },
        },
        { status: err.status, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Something went wrong while analysing the request. Please try again.",
          retryable: true,
        },
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
