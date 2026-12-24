# Search, detail, and report response fields

Paid responses include top-level `requestId` and `billingRequestId` when the service returns an execution identity. Preserve both when a result is uncertain; never use them as a task ID.

## Search and similar results

Both `search_creators_ai` and `find_similar_creators` return `data.items` and `data.count`. There is no cursor or next page. `data.count` is the number of returned items, not the total inventory.

Each item is a creator card plus:

| Field | Type | Meaning |
|---|---|---|
| `platform` | `instagram`, `youtube`, `tiktok`, `twitter` | Platform of the card. |
| `score` | number | Internal ranking score for this search. It is not a 0–1 relevance percentage, not comparable across platforms, and not a promise of quality. Do not invent a threshold or re-sort without saying so. |

### Common creator-card fields

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Stable creator ID for this platform. Use `platform` + `id` for favorites. |
| `username` | string | Platform handle. |
| `fullName` | string or null | Display name. |
| `biography` | string or null | Public biography. |
| `email` | string or null | Stored public email. `null` means unknown or absent, not “no email exists”. Deliverability is unknown. |
| `emailSource` | string or null | Source of the stored email. The field may be absent on older deployments; absence is unknown, not `null` semantics for the user. |
| `avatarUrl` | string or null | Stored avatar URL. |
| `profileUrl` | string | Creator profile URL. |
| `followerCount` | number or null | Followers or subscribers. |
| `averagePlayCount`, `medianPlayCount` | number or null | Video-platform play metrics. For Twitter/X use the view fields below. |
| `averageEngagementRate` | number or null | Ratio; `0.045` means 4.5%. Do not relabel it as a percentage. |
| `region` | string or null | Stored creator region. |
| `language` | string or null | Primary content language. |
| `aiDescription` | string or null | Stored AI creator description, not a live summary. Folder member items name the same value `creatorDescription`; the Excel export column is `ai_description`. |
| `accountPositioning` | string[] | Stored positioning labels or roles. |
| `gender`, `ageRange`, `ethnicity` | string or null | Stored demographic classifications. |
| `creatorType`, `faceVisibility` | string or null | Stored classifications. |
| `content` | array | Bounded recent-content preview; not a full history. |
| `externalLinks` | string[] (optional) | Deduplicated public links when available. |

Platform-specific card fields:

- YouTube: `providerHasOfficialEmail` (`boolean | null`) indicates the official email button; unknown is `null`, not `false`.
- TikTok: `hasVideoCart` (`boolean | null`) is stored historical cart evidence. A stored `true` and a later live `false` can both be valid.
- Twitter/X: `accountBasedIn`, `hasPaidPartnership`, `latestPaidPartnership`, `bannerUrl`, `accountType`, `followingCount`, `averageViewCount`, `medianViewCount`, `canDm`, `isVerified`, `isBlueVerified`, `lastOriginalPublishedAt`, `lastActivityAt`, `capturedAt`, `contentVerticals`, `recurringTopics`, `contentStyles`. X `content` items may include `paidPartnership`, `possiblySensitive`, and `media`.

Search cards vary by platform and data source: fields such as `avatarUrl`, `content`, `emailSource`, and `externalLinks` can be absent entirely, not merely `null`. Missing or absent fields are unknown. Do not convert them to zero, `false`, or an empty string. Do not call a detail or email endpoint automatically just to fill card fields.

## Folder member items

`list_creators_in_folder` returns `items[].creator` using the stored product card, which is richer than a search card and uses different names:

- Identity: `id`, `username`, `fullName`, `biography`, `email`, `emailSource`, `avatarUrl`, `profileUrl`, `externalLinks`, `providerHasOfficialEmail`.
- Performance: `followerCount`, `averagePlayCount`, `medianPlayCount`, `averageEngagementRate`, `region`, `language`.
- Classification: `gender`, `ageRange`, `ethnicity`, `creatorType`, `faceVisibility`, `accountPositioning`, `creatorDescription` (not `aiDescription`), `contentVerticals`, `recurringTopics`, `productCategories`, `contentFormats`, `visualStyles`, `recurringScenes`.
- Optional: `translationZh` (`fields` carry translated copies of the classification text) and `content[]` with `id`, `code`, `caption`, `coverUrl`, `contentUrl`, `playCount`, `likeCount`, `commentCount`, `engagementRate`, `durationSeconds`, `publishedAt`, `isPinned`.

Each item also has `savedAt` and `ingestionStatus`; the response adds `total`, `platformCounts` (per-platform member counts), and `nextCursor`. Folder members are existing stored creators, so these cards may include fields a fresh search does not return.

## Creator detail

`data` contains `platform`, `canonicalUrl`, `retrievedAt`, and `creator`. Detail results are not saved or ingested and do not include contact email.

Common `data.creator` fields:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Stable platform user/channel ID. |
| `username` | string (optional) | Handle. |
| `displayName` | string (optional) | Display name. |
| `biography` | string (optional) | Public biography. |
| `avatarUrl` | string (optional) | Avatar URL. |
| `followerCount` | integer (optional) | Followers or subscribers. |
| `verified` | boolean (optional) | Platform verification flag. |
| `privateAccount` | boolean (optional) | Whether the account is private. |
| `platformDetails` | object | Platform-specific fields below. |

| Platform | `platformDetails` fields |
|---|---|
| Instagram | `followingCount`, `mediaCount`, `businessAccount`, `category`, `externalUrl` |
| YouTube | `bannerUrl`, `joinedAt`, `country`, `videoCount`, `totalViewCount`, `links[]` with `title` and `url` |
| TikTok | `hasVideoCart`, `joinedAt`, `region`, `followingCount`, `videoCount`, `totalLikeCount`, `links[]`, `linkedProfiles` for Instagram, YouTube, and Twitter |
| Twitter/X | `followingCount`, `postCount`, `bannerUrl` |

`include_video_cart: true` is TikTok-only and adds `platformDetails.hasVideoCart` as `true`, `false`, or `null`. It samples one page of recent content; it does not prove current shop eligibility.

## Video detail

`data` contains `platform`, `canonicalUrl`, `retrievedAt`, and `video`. Twitter/X is not supported.

Common `data.video` fields:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Stable video/post ID. |
| `contentType` | string | Instagram: `post`, `reel`, `video`; YouTube: `video`, `short`, `live`; TikTok: `video`, `photo`. |
| `title`, `description` | string (optional) | Text supplied by the platform. |
| `thumbnailUrl` | string (optional) | Thumbnail URL. |
| `author` | object (optional) | `id`, `username`, `displayName`, `avatarUrl`, `profileUrl`. |
| `durationSeconds` | number (optional) | Duration. |
| `publishedAt` | string (optional) | ISO 8601 timestamp when available. |
| `metrics` | object | `viewCount`, `likeCount`, `commentCount`, `shareCount` when available. |
| `platformDetails` | object | Platform-specific fields below. |

| Platform | `platformDetails` fields |
|---|---|
| Instagram | Empty object. |
| YouTube | `category`, `keywords`, `hasCaption` |
| TikTok | `saveCount`, `downloadCount`, `region`, `pinned`, `advertisement` |

## Find creator email

`data` contains `platform`, `profile_url`, and `email`. A valid profile query costs 0.5 credits even when no public email is found.

A successful `data.email` is one of:

```json
{ "status": "found", "value": "contact@example.com", "source": "bio_email" }
```

```json
{ "status": "missing", "value": null }
```

| Field | Type | Meaning |
|---|---|---|
| `status` | `found` or `missing` | `found` means a public email was returned; `missing` means the lookup completed without one. |
| `value` | string or null | The public email on `found`; `null` on `missing`. |
| `source` | string or null (optional) | Where the email was recorded; present on `found` when known. |

If the lookup fails or is incomplete, the API returns an error (for example `DEVELOPER_API_EMAIL_LOOKUP_FAILED` or `DEVELOPER_API_EMAIL_LOOKUP_INCOMPLETE`) instead of a successful `data.email` object. Preserve `requestId` and `billingRequestId`, report the failure, and do not automatically retry. A `missing` result is still charged; a failed lookup follows the service's refund policy.

## Report envelope

`create_audience_analysis`, `create_fake_follower_check`, and `get_creator_report` return top-level `requestId`, `web_url` (direct HiCreator Web page for the report), and `data`.

`get_creator_report` returns `data` with:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Report/task ID. |
| `type` | `audience_analysis` or `fake_follower_check` | Report type. |
| `platform` | string or null | Creator platform; `null` when not yet resolved. |
| `canonicalUrl` | string or null | Canonical creator profile URL; `null` when not yet resolved. |
| `status` | string | `queued`, `running`, `succeeded`, `unavailable`, or `failed`. |
| `errorCode` | string or null | Terminal error code. |
| `createdAt` | string | Report creation timestamp. |
| `startedAt`, `finishedAt` | string or null | Execution timestamps. |
| `result` | object or null | Report-specific result; `null` until a successful result exists. |

## Audience report result

When `data.status` is `succeeded` and `data.result` is present, it contains distributions. Each item is `{ key, share }`, where `share` is a number from 0 to 1:

| `data.result` field | Keys |
|---|---|
| `countries` | ISO 3166-1 alpha-2 country codes |
| `ageRanges` | `13-17`, `18-34`, `35-64`, `65+` |
| `genders` | `male`, `female` |

Shares are not percentages. Do not invent sample sizes, confidence, or missing keys. A `standard` report uses the regular sample; a `flash` report is an Audience Snapshot with a smaller sample. Both have the same configured price by default (40 credits), and an eligible report is reused only in the same mode. The existing reuse window is 14 days; audience reuse also requires the same mode, and fake-follower reuse requires the same report generation. Server eligibility and returned billing are authoritative.

## Fake-follower report result

When `data.status` is `succeeded` and `data.result` is present:

| Platform | `data.result` fields |
|---|---|
| Instagram, TikTok | `platform`, `analyzedAt`, `classification` with `influencers`, `realPeople`, and `fakeAccounts`, each `{ share }` (`null` when unknown). |
| YouTube | `platform`, `analyzedAt`, `metrics` with `youngerThanSixMonths`, `youngerThanOneYear`, and `defaultAvatar`, each `{ share }`; optional `suspiciousAudience.estimatedShare`; optional `commentAnalysis` with `status` (`complete`, `partial`, `unavailable`), `suspiciousAccounts`, and up to four `signals` (`templated_comments`, `unsolicited_promotion`, `artificial_engagement`, `automated_pattern`). |

YouTube indicators can overlap and must not be added together. Suspicious commenters are not the share of fake subscribers. Missing metrics remain unknown; do not fill them with zero. Eligible fake-follower reports are reused within the existing 14-day window; do not submit a replacement just to check status.
