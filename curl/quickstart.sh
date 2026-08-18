#!/usr/bin/env bash
# TokPortal quickstart (curl + jq)
#
#   create bundle -> presigned upload -> configure account + video -> publish -> read account
#
# Requirements: curl, jq. Set TOKPORTAL_API_KEY (https://app.tokportal.com/developer/api-keys).
# NOTE: creating a bundle debits credits immediately. Not run against a sandbox —
# syntactically valid, endpoints and fields match https://developers.tokportal.com/openapi.json.

set -euo pipefail

: "${TOKPORTAL_API_KEY:?set TOKPORTAL_API_KEY}"
BASE="${TOKPORTAL_BASE_URL:-https://app.tokportal.com/api/ext}"
VIDEO_FILE="${1:-./launch.mp4}"
PUBLISH_DATE="${PUBLISH_DATE:-$(date -v+7d +%F 2>/dev/null || date -d '+7 days' +%F)}"

api() { curl -sS --fail-with-body -H "X-API-Key: $TOKPORTAL_API_KEY" "$@"; }

echo "1) Who am I / balance"
api "$BASE/me" | jq '.data.email'
api "$BASE/credits/balance" | jq '.data'

echo "2) Create bundle (TikTok, USA, 1 video)  -- debits credits"
BUNDLE_ID=$(api -X POST "$BASE/bundles" -H "Content-Type: application/json" -d '{
  "bundle_type": "account_and_videos",
  "platform": "tiktok",
  "country": "USA",
  "title": "US launch",
  "videos_quantity": 1
}' | jq -r '.data.id')
echo "   bundle_id=$BUNDLE_ID"

echo "3) Presigned upload: POST /upload/video -> PUT file -> public_url"
UPLOAD=$(api -X POST "$BASE/upload/video" -H "Content-Type: application/json" -d "{
  \"filename\": \"$(basename "$VIDEO_FILE")\",
  \"content_type\": \"video/mp4\",
  \"bundle_id\": \"$BUNDLE_ID\"
}")
UPLOAD_URL=$(echo "$UPLOAD" | jq -r '.data.upload_url')
PUBLIC_URL=$(echo "$UPLOAD" | jq -r '.data.public_url')
curl -sS --fail -X PUT "$UPLOAD_URL" -H "Content-Type: video/mp4" --data-binary "@$VIDEO_FILE"
echo "   public_url=$PUBLIC_URL"
# Alternative, single call:  api -X POST "$BASE/upload/video/direct" -F "file=@$VIDEO_FILE" -F "bundle_id=$BUNDLE_ID"

echo "4) Configure the account profile"
api -X PUT "$BASE/bundles/$BUNDLE_ID/account" -H "Content-Type: application/json" -d '{
  "username": "mybrand.us",
  "visible_name": "My Brand",
  "biography": "Official account"
}' | jq '.data.status'

echo "5) Configure video slot 1"
api -X PUT "$BASE/bundles/$BUNDLE_ID/videos/1" -H "Content-Type: application/json" -d "{
  \"video_type\": \"video\",
  \"video_url\": \"$PUBLIC_URL\",
  \"description\": \"Day 1 - launching in the US #launch\",
  \"target_publish_date\": \"$PUBLISH_DATE\"
}" | jq '.data.status'

echo "6) Publish readiness, then publish"
api "$BASE/bundles/$BUNDLE_ID/publish-readiness" | jq '.data'
api -X POST "$BASE/bundles/$BUNDLE_ID/publish" | jq '.data.status'

echo "7) Read the bundle back; once saved_account_id is set, fetch the delivered account"
BUNDLE=$(api "$BASE/bundles/$BUNDLE_ID")
echo "$BUNDLE" | jq '{status: .data.status, account_status: .data.account_status, saved_account_id: .data.saved_account_id}'
SAVED=$(echo "$BUNDLE" | jq -r '.data.saved_account_id // empty')
if [ -n "$SAVED" ]; then
  api "$BASE/accounts/$SAVED" | jq '{username: .data.username, profile_url: .data.profile_url, status: .data.status}'
else
  echo "   account not delivered yet - subscribe to the account.in_review / account.finalized webhooks or poll GET /bundles/$BUNDLE_ID"
fi
