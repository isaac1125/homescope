import type { SearchApiRequest } from '@homescope/shared';
import { runPropertySearchPipeline } from '../server/src/index';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * GET /api/search
 * 僅回報後端搜尋服務就緒狀態，絕不回傳或暴露任何金鑰值。
 */
export async function GET(): Promise<Response> {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
  return jsonResponse({
    service: 'homescope-web-search',
    configured,
    mode: configured ? 'live_gemini_grounding' : 'demo_no_key',
    checkedAt: new Date().toISOString(),
  });
}

/**
 * POST /api/search
 * 薄層 Web Standard Serverless Function（相容 Cursor Hosting 與 Vercel Functions）
 */
export async function POST(request: Request): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(
      {
        mode: 'error',
        errorCode: 'INVALID_CRITERIA',
        notice: '請求格式錯誤，請傳送合法的 JSON 購屋條件。',
      },
      400,
    );
  }

  if (
    typeof payload !== 'object' ||
    payload === null ||
    typeof (payload as SearchApiRequest).criteria !== 'object' ||
    (payload as SearchApiRequest).criteria === null
  ) {
    return jsonResponse(
      {
        mode: 'error',
        errorCode: 'INVALID_CRITERIA',
        notice: '缺少必要的 criteria 購屋條件欄位。',
      },
      400,
    );
  }

  const searchRequest = payload as SearchApiRequest;
  const result = await runPropertySearchPipeline(searchRequest);

  const httpStatus =
    result.errorCode === 'INVALID_CRITERIA'
      ? 400
      : result.errorCode === 'RATE_LIMITED'
        ? 429
        : 200;

  return jsonResponse(result, httpStatus);
}
