import { askDocuments } from "@/actions/askDocuments";
import { actionFailure } from "@/lib/actionResult";
import { isFailure, jsonResult, readIdToken, readJson } from "../json";

export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await readJson(request);
  if (isFailure(body)) return jsonResult(body);

  const idToken = readIdToken(body);
  if (typeof idToken !== "string") return jsonResult(idToken);

  const query = body.query;
  if (typeof query !== "string") {
    return jsonResult(actionFailure(400, "INVALID_JSON", "query is required."));
  }

  return jsonResult(await askDocuments(query, idToken));
}
