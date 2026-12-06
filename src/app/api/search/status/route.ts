import { indexStatus } from "@/actions/indexStatus";
import { actionFailure } from "@/lib/actionResult";
import { isFailure, jsonResult, readIdToken, readJson } from "../json";

export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readJson(request);
  if (isFailure(body)) return jsonResult(body);

  const idToken = readIdToken(body);
  if (typeof idToken !== "string") return jsonResult(idToken);

  const documentId = body.documentId;
  if (typeof documentId !== "string") {
    return jsonResult(actionFailure(400, "INVALID_JSON", "documentId is required."));
  }

  return jsonResult(await indexStatus(documentId, idToken));
}
