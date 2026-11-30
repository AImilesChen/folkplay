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
    "measurementId": "G-D7TYKY7K59",
    "clarityId": "zloza3tjmn",
    "ahrefsKey": "6/Nff92H8Rk/z9etUibquQ",
    "enabled": true
  },
  "searchVerification": {
    "google": null,
    "bing": "5B3F27784F92AB167C79A47A4BC185D0"
  },
  "contactEmailVerified": true,
  "contactEmailConfigured": true
} as const;
export default config as Omit<typeof config,'stage'> & {readonly stage:'frontend-preview'|'release-candidate'|'production'};
