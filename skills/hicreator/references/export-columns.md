# Excel export columns

`export_creator_folder` creates an asynchronous Excel export for existing favorites. It supports `date_range` values `today`, `7_days`, and `30_days`; all-time export is unsupported. The range is by saved date, not by post date.

Optional `columns` selects fields in array order. Omit it to use the server's default columns. Keys must be unique. A custom `label` is used literally, must be 1–50 characters, and must not contain control characters. Chinese output uses `locale: "zh-CN"`; other requested languages use `en-US`. Export reads stored data and does not refresh creators or purchase email lookups.

## Available keys

| Key | Default label (en-US) | Group | Notes |
|---|---|---|---|
| `username` | Username | Identity | Platform handle. |
| `full_name` | Creator Name | Identity | Display name. |
| `platform` | Platform | Identity | `instagram`, `youtube`, `tiktok`, or `twitter`. |
| `recurring_topics` | Content Topics | Content | X recurring topics; may be empty. |
| `creator_biography` | Creator Bio | Content | Stored public biography. |
| `follower_count` | Followers | Performance | Followers or subscribers. |
| `region` | Region | Identity | Stored region. |
| `language` | Language | Identity | Primary content language. |
| `email` | Email | Identity | Stored public email. |
| `email_source` | Email source | Identity | Where the email was recorded; may be blank or unknown. |
| `youtube_has_official_email` | Has official email button | Identity | YouTube only; `true`, `false`, or blank when unknown. |
| `median_play_count` | Median Views | Performance | Median video plays. For X, this column contains post views, not video plays. |
| `average_play_count` | Average Views | Performance | Average video plays. For X, this column contains post views, not video plays. |
| `following_count` | Following | Performance | X following count. |
| `account_type` | Account Type | Profile | X account type. |
| `last_original_published_at` | Latest Original Post (UTC) | Content | X original-post time. Do not confuse it with activity time. |
| `last_activity_at` | Latest Activity (UTC) | Content | X activity time. |
| `captured_at` | Captured At (UTC) | Content | X profile capture time. |
| `average_engagement_rate` | Average Engagement Rate | Performance | Ratio; `0.045` means 4.5%. |
| `median_engagement_rate` | Median Engagement Rate | Performance | Ratio; `0.045` means 4.5%. |
| `gender` | Gender | Profile | Stored classification. |
| `age_range` | Age Range | Profile | Stored classification. |
| `ethnicity` | Ethnicity | Profile | Stored classification. |
| `face_visibility` | Face Visibility | Profile | Stored classification. |
| `account_positioning` | Account Positioning | Profile | Stored labels or roles. |
| `ai_description` | Creator Description | Content | Stored AI description. |
| `profile_url` | Profile URL | Identity | Creator profile URL. |
| `youtube_channel_url` | Profile URL 1 | Identity | YouTube channel-ID URL; blank for other platforms. |
| `youtube_handle_url` | Profile URL 2 | Identity | YouTube handle URL; blank for other platforms. |
| `creator_id` | Account ID | Identity | Stable creator ID; use with `platform` for identity. |
| `external_links` | External links | Identity | Public external links, when available. |

Missing platform-specific values remain blank. Do not invent values for unsupported fields. For example, `last_activity_at` is X-only and `youtube_has_official_email` is YouTube-only.

## Behavior and safeguards

- The export retains hiCreator's 100,000-row and file-size safeguards.
- The job is asynchronous. Save the returned job ID and poll `get_creator_folder_export` for the same folder and job. `queued` and `running` are pending, not failed.
- On success, return the temporary download URL and filename. On failure, report the error.
- Do not create a second export while the first is pending.
- An optional `request_id` replays the exact same export request. Never reuse it for changed parameters.
- Use the user's IANA time zone when known; otherwise use `UTC` and say so.
- Custom labels are literal and are not translated. Default labels follow the requested `locale`.
