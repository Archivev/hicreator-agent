# Search and similar-creator filters

`search_creators_ai` and `find_similar_creators` accept the same `filters` object and the same `limit` (1–100, default 40). Search uses `query`; similar search uses `target_account`.

Use `filters` for hard constraints. Keep `query` semantic: describe the niche, content format, audience, and style. Do not embed country codes, follower counts, or platform names in `query`; those belong in filters. A bare handle or profile URL has no semantic direction; use `find_similar_creators` instead of passing it as `query`.

## Common filters

| Filter | Values | Limits | Platforms | Notes |
|---|---|---|---|---|
| `regions` | ISO 3166-1 alpha-2 codes, such as `US`, `GB`, `BR` | Array max 250; default `[]` | All | Include-only. A country cannot also appear in `excludedRegions`. |
| `excludedRegions` | ISO 3166-1 alpha-2 codes | Array max 250; default `[]` | All | Exclude-only. Cannot overlap `regions`. |
| `languages` | Language codes advertised by the tool, such as `en`, `es`, `pt`, `fr`, `de`, `ko`, `ja`, `ar`, `ru`, `it`, `zh-Hans`, `zh-Hant` | Array max 100; default `[]` | All | Include-only. `excludedLanguages` exists inside the product's discovery service but is not exposed by the public Developer API or MCP. |
| `minFollowers` / `maxFollowers` | Non-negative integers | `min` must not exceed `max` | All | Followers or subscribers. |
| `genders` | `female`, `male` | Array max 2; default `[]` | All | Omit for no gender constraint. |
| `ageRanges` | `0_24`, `25_44`, `45_64`, `65_plus`, `unknown` | Array max 5; default `[]` | Instagram, YouTube, TikTok | Coarse age tiers (`unknown` also matches missing age). Twitter/X uses `filters.twitter.ageRanges` instead. |
| `ethnicities` | `white`, `black`, `asian`, `hispanic_latino`, `middle_eastern`, `indigenous`, `pacific_islander`, `multiracial`, `unknown` | Array max 9; default `[]` | All | Omit for no ethnicity constraint. |
| `creatorTypes` | `solo_creator`, `couple`, `family`, `group`, `product_only`, `brand_account`, `media_publisher`, `organization`, `content_aggregator`, `virtual_creator` | Array max 10; default `[]` | Instagram, YouTube, TikTok | Rejected for Twitter/X. |
| `faceVisibilities` | `clear_face`, `partial_face`, `no_face`, `mixed` | Array max 4; default `[]` | Instagram, YouTube, TikTok | Rejected for Twitter/X. |
| `minPlayCount` / `maxPlayCount` | Non-negative integers | `min` must not exceed `max` | Instagram, YouTube, TikTok | Twitter/X uses `twitter.minViewCount` / `maxViewCount` instead. |
| `playCountMetric` | `average` (default), `median` | — | Instagram, YouTube, TikTok | Selects which play metric `minPlayCount` / `maxPlayCount` filters on. |
| `emailOnly` | Boolean; default `false` | Adds 4 credits per returned creator | All | Returns only creators with a stored contact email. Read `data.items[].email`; deliverability is unknown. |
| `videoCartOnly` | Boolean; default `false` | Adds 1 credit per returned creator | TikTok only | Selects stored positive video-cart evidence. Read `data.items[].hasVideoCart`; this is historical evidence, not current TikTok Shop eligibility. Other platforms reject `true` before billing. |
| `workspaceDeduplicationEnabled` | Boolean; default `true` in the public API and MCP | — | All | Excludes creators already returned by earlier Workspace searches. Workspace exclusions still apply when this is `false`. |
| `twitter` | Nested object; see below | — | Twitter/X only | Do not send to Instagram, YouTube, or TikTok. |

## Twitter / X nested filters

Use `filters.twitter` for native X constraints. Do not combine it with video play-count, `creatorTypes`, or `faceVisibilities` filters.

| Filter | Values | Limits |
|---|---|---|
| `accountTypes` | `person`, `brand`, `company`, `media`, `organization`, `community`, `aggregator`, `bot`, `unknown` | Array max 9; default `[]` |
| `ageRanges` | `0_17`, `18_24`, `25_34`, `35_44`, `45_54`, `55_64`, `65_plus`, `unknown`, `not_applicable` | Array max 9; default `[]` |
| `viewCountMetric` | `average` (default), `median` | Selects which post-view metric the min/max view filter uses. |
| `minViewCount` / `maxViewCount` | Non-negative integers | `min` must not exceed `max`. |
| `minFollowingCount` / `maxFollowingCount` | Non-negative integers | `min` must not exceed `max`. |
| `originalPublishedWithinDays` | Integer | 1–180. |
| `activeWithinDays` | Integer | 1–365. |
| `capturedWithinDays` | Integer | 1–365. |

X views are sampled original-post impressions, not video plays or unique viewers. Activity time, original-post publication time, and profile capture time are different signals; do not combine them into one freshness claim. A search may return fewer than the requested limit.

## Similar-creator input

`find_similar_creators` uses `target_account` instead of `query` and accepts the same filters and `limit`. Accepted reference forms:

| Platform | Accepted `target_account` |
|---|---|
| Instagram | Bare handle, `@handle`, or profile URL. |
| YouTube | Bare handle, `@handle`, channel ID such as `UC...`, or channel URL. |
| TikTok | Bare handle, `@handle`, numeric user ID, or direct profile URL. Short links that require redirect resolution are rejected. |
| Twitter/X | Bare handle, `@handle`, `x.com/...`, or `twitter.com/...` profile URL. |

For a bare identity, similar search is the correct operation. Do not pass the handle as `query`.

## Platform support matrix

| Filter | Instagram | YouTube | TikTok | Twitter/X |
|---|---|---|---|---|
| `regions`, `excludedRegions` | Yes | Yes | Yes | Yes |
| `languages` | Yes | Yes | Yes | Yes |
| `minFollowers` / `maxFollowers` | Yes | Yes | Yes | Yes |
| `genders`, `ethnicities` | Yes | Yes | Yes | Yes |
| `ageRanges` | Yes | Yes | Yes | No |
| `creatorTypes` | Yes | Yes | Yes | No |
| `faceVisibilities` | Yes | Yes | Yes | No |
| `minPlayCount` / `maxPlayCount` | Yes | Yes | Yes | No |
| `playCountMetric` | Yes | Yes | Yes | No |
| `emailOnly` | Yes | Yes | Yes | Yes |
| `videoCartOnly` | No | No | Yes | No |
| `workspaceDeduplicationEnabled` | Yes | Yes | Yes | Yes |
| `twitter` | No | No | No | Yes |

## Constraints and defaults

- `query` is 1–4,000 characters after trimming. `target_account` is 1–2,048 characters after trimming.
- `regions` and `excludedRegions` accept at most 250 codes each. A country cannot appear in both.
- `languages` accepts at most 100 codes. The public API and MCP do not accept `excludedLanguages`.
- `genders` accepts at most 2 values; `ageRanges` at most 5; `ethnicities` at most 9; `creatorTypes` at most 10; `faceVisibilities` at most 4.
- Minimum values must not exceed maximum values. Invalid include/exclude overlaps and invalid ranges are rejected before billing.
- Twitter/X rejects `ageRanges`, `minPlayCount`, `maxPlayCount`, `playCountMetric`, `creatorTypes`, and `faceVisibilities`. Video platforms reject `filters.twitter`.
- `limit` is reserved at the selected filter price; unused slots are refunded. Never silently increase `limit` or issue another paid search to fill a quota.
- Search and similar results may be fewer than the requested limit. Describe the actual result rather than running additional paid searches.
- Verify hard constraints against returned data and state which constraints remain unverified. Missing fields are unknown, not zero or false.
