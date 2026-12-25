import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { completeMediaUpload } from "@/modules/media";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id, assetId } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);

    let buffer: Buffer | undefined;
    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (file instanceof File) {
        buffer = Buffer.from(await file.arrayBuffer());
      }
    } else if (contentType.includes("application/octet-stream")) {
      buffer = Buffer.from(await req.arrayBuffer());
    }

    const updated = await completeMediaUpload(scope, assetId, buffer, { requestId });
    return ok(updated);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
