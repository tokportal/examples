// TokPortal quickstart with plain fetch (no SDK) — presigned upload flow.
//   create bundle -> POST /upload/video -> PUT file -> configure -> publish -> read account
//
// TOKPORTAL_API_KEY=sk_... node quickstart-fetch.mjs ./launch.mp4
// NOTE: creating a bundle debits credits immediately. Not run against a sandbox.

import { readFile } from "node:fs/promises";
import { basename } from "node:path";

const BASE = process.env.TOKPORTAL_BASE_URL ?? "https://app.tokportal.com/api/ext";
const KEY = process.env.TOKPORTAL_API_KEY;
if (!KEY) throw new Error("Set TOKPORTAL_API_KEY");
const videoFile = process.argv[2] ?? "./launch.mp4";
const publishDate = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);

async function api(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "X-API-Key": KEY, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json)} (request id ${res.headers.get("x-tokportal-request-id")})`);
  return json;
}

const bundle = await api("POST", "/bundles", {
  bundle_type: "account_and_videos", platform: "tiktok", country: "USA", title: "US launch", videos_quantity: 1,
});
const bundleId = bundle.data.id;

const presigned = await api("POST", "/upload/video", { filename: basename(videoFile), content_type: "video/mp4", bundle_id: bundleId });
const put = await fetch(presigned.data.upload_url, { method: presigned.data.method ?? "PUT", headers: { "Content-Type": "video/mp4" }, body: await readFile(videoFile) });
if (!put.ok) throw new Error(`upload failed ${put.status}`);

await api("PUT", `/bundles/${bundleId}/account`, { username: "mybrand.us", visible_name: "My Brand", biography: "Official account" });
await api("PUT", `/bundles/${bundleId}/videos/1`, {
  video_type: "video", video_url: presigned.data.public_url, description: "Day 1 #launch", target_publish_date: publishDate,
});
await api("POST", `/bundles/${bundleId}/publish`);

const current = await api("GET", `/bundles/${bundleId}`);
console.log(current.data.status, current.data.saved_account_id);
if (current.data.saved_account_id) {
  const account = await api("GET", `/accounts/${current.data.saved_account_id}`);
  console.log(account.data.username, account.data.profile_url);
}
