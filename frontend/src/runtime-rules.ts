// Generated from design/handoff-v1/rules.json.
export default {
  "version": "ui-handoff-2026-11-25",
  "status": "design-contract-not-runtime",
  "displayName": "TAOQUAN",
  "locale": "en",
  "minimumAge": 18,
  "dayBoundary": "UTC",
  "coins": {
    "newPlayer": 100,
    "dailyLoginFree": 50,
    "dailyShare": 30,
    "dailyLoginVipTotal": 150,
    "upgradeAfterFreeClaimTopUp": 100,
    "missions": [
      {
        "id": "throws-10",
        "coins": 10
      },
      {
        "id": "rounds-1",
        "coins": 15
      },
      {
        "id": "rounds-2",
        "coins": 25
      }
    ],
    "missionDailyMax": 50,
    "weeklyExtraFree": 150,
    "weeklyExtraVipProvisional": 220,
    "weeklyDailyDistribution": [
      5,
      10,
      15,
      20,
      25,
      30,
      45
    ],
    "dailyCheckinFree": [
      5,
      10,
      15,
      20,
      25,
      30,
      45
    ],
    "dailyCheckinVipExtra": 10
  },
  "rings": {
    "packages": [
      {
        "id": "rings-20",
        "coins": 20,
        "rings": 20
      },
      {
        "id": "rings-100",
        "coins": 60,
        "rings": 100
      }
    ],
    "classicPerRound": 20,
    "dailyChallengeIndependentLater": 20,
    "inventoryDailyExpiry": false,
    "chargeCoinsAgainOnRoundStart": false
  },
  "round": {
    "restoreHours": 24,
    "oneUnsettledRing": true,
    "scoreOncePerRing": true,
    "abandonForfeitsAllocatedUnusedOnly": true
  },
  "refresh": {
    "phase": "V1.1",
    "coins": 10,
    "vipFreePerUtcDay": 3,
    "beforeClassicRoundOnly": true,
    "guaranteeNewOrRare": false
  },
  "vip": {
    "phase": "later",
    "currency": "USD",
    "monthly": "4.99",
    "renewalMonthly": "4.99",
    "promotion": false,
    "annual": null,
    "cashCoinPack": null,
    "cosmeticsStatus": "not-delivered-do-not-sell"
  },
  "scoreProvisional": {
    "front": 1,
    "middle": 2,
    "back": 3,
    "far": 5,
    "featured": 8,
    "vendorHead": 3,
    "vendorScoredHitsPerRoundMax": 5,
    "classicStreakBonuses": [
      0,
      1,
      2,
      2,
      3
    ],
    "dailyChallengeStreakBonus": false
  },
  "layoutProposal": {
    "positions": 30,
    "front": 12,
    "middle": 8,
    "back": 6,
    "far": 3,
    "featured": 1,
    "uniqueProductIdsAcrossBooth": true,
    "fixedFeaturedCharacter": false
  },
  "v1ReleaseFlags": {
    "classic": true,
    "localCollection": true,
    "localRewards": true,
    "accounts": false,
    "trustedWallet": false,
    "boothRefresh": false,
    "rankedDailyChallenge": true,
    "leaderboards": true,
    "vipPurchase": false,
    "ads": false,
    "clear": true,
    "shower": true,
    "magic": true
  },
  "uiStage": {
    "allNumbersAreExamples": true,
    "businessOperationsImplemented": false,
    "deploymentPerformed": false
  },
  "specialModes": {
    "clear": {
      "coins": 100,
      "vendorHits": 5
    },
    "shower": {
      "coins": 100,
      "rings": 300,
      "perThrow": 10
    },
    "magic": {
      "coins": 100,
      "vendorHits": 5,
      "minScale": 0.75,
      "maxScale": 3
    }
  }
} as const;
