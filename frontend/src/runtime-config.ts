// Generated public configuration; never put secrets here.
const config = {
  "stage": "production",
  "siteName": "FolkPlay",
  "siteOrigin": "https://folkplay.org",
  "launchGame": "TAOQUAN",
  "operator": "mileschen",
  "region": "Mainland China",
  "contactEmail": "support@folkplay.org",
  "analytics": {
    "measurementId": null,
    "enabled": false
  },
  "searchVerification": {
    "google": null,
    "bing": null
  },
  "contactEmailVerified": true,
  "contactEmailConfigured": true
} as const;
export default config as Omit<typeof config,'stage'> & {readonly stage:'frontend-preview'|'release-candidate'|'production'};
