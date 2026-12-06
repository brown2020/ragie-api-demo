import { indexDocument } from "@/actions/indexDocument";
import { actionFailure } from "@/lib/actionResult";
import { isFailure, jsonResult, readIdToken, readJson } from "../json";

export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readJson(request);
  if (isFailure(body)) return jsonResult(body);

  const idToken = readIdToken(body);
  if (typeof idToken !== "string") return jsonResult(idToken);

  const fileRef = body.fileRef;
  const fileName = body.fileName;
  const documentId = body.documentId;
  if (typeof fileRef !== "string" || typeof fileName !== "string" || typeof documentId !== "string") {
    return jsonResult(
      actionFailure(400, "INVALID_JSON", "fileRef, fileName, and documentId are required.")
    );
  }

  return jsonResult(await indexDocument(fileRef, fileName, documentId, idToken));
}
