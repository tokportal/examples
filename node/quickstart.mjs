// TokPortal quickstart with the official SDK (@tokportal/node)
//   create bundle -> upload -> configure account + video -> publish -> read account
//
// npm install && TOKPORTAL_API_KEY=sk_... node quickstart.mjs ./launch.mp4
//
// NOTE: creating a bundle debits credits immediately. Not run against a sandbox —
// syntactically valid; endpoints and fields match https://developers.tokportal.com/openapi.json.

import { TokPortal, TokPortalApiError } from "@tokportal/node";

const apiKey = process.env.TOKPORTAL_API_KEY;
if (!apiKey) throw new Error("Set TOKPORTAL_API_KEY (https://app.tokportal.com/developer/api-keys)");
const videoFile = process.argv[2] ?? "./launch.mp4";
const publishDate = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);

const tokportal = new TokPortal({ apiKey });

try {
  const me = await tokportal.me();
  console.log("1) authenticated as", me.data.email);

  const bundle = await tokportal.bundles.create({
    bundle_type: "account_and_videos",
    platform: "tiktok",
    country: "USA",
    title: "US launch",
    videos_quantity: 1,
  });
  const bundleId = bundle.data.id;
  console.log("2) bundle created", bundleId, "credits charged:", bundle.credits_charged);

  // Direct multipart upload from disk (one call). For the presigned flow see quickstart-fetch.mjs.
  const upload = await tokportal.uploads.videoDirectFile(videoFile, bundleId, "video/mp4");
  console.log("3) uploaded", upload.data.public_url);

  await tokportal.bundles.configureAccount(bundleId, {
    username: "mybrand.us",
    visible_name: "My Brand",
    biography: "Official account",
  });
  await tokportal.bundles.configureVideo(bundleId, 1, {
    video_type: "video",
    video_url: upload.data.public_url,
    description: "Day 1 — launching in the US #launch",
    target_publish_date: publishDate,
  });
  console.log("4) account + video configured");

  const readiness = await tokportal.bundles.readiness(bundleId);
  console.log("5) readiness", readiness.data);
  await tokportal.bundles.publish(bundleId);
  console.log("   published");

  const current = await tokportal.bundles.get(bundleId);
  console.log("6) bundle status", current.data.status, "saved_account_id", current.data.saved_account_id);
  if (current.data.saved_account_id) {
    const account = await tokportal.accounts.get(current.data.saved_account_id);
    console.log("   account", account.data.username, account.data.profile_url);
  } else {
    console.log("   account not delivered yet — subscribe to account.in_review / account.finalized webhooks or poll bundles.get()");
  }
} catch (error) {
  if (error instanceof TokPortalApiError) {
    console.error("API error", error.status, error.code, error.details, "request_id:", error.requestId);
    process.exit(1);
  }
  throw error;
}
