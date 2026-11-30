import type { BuildingType, ListingStatus } from '@homescope/shared';

export interface GroundingSourceChunk {
  url: string;
  title: string;
  domain: string;
}

export interface RawSearchCandidate {
  sourceUrl: string;
  sourceTitle: string | null;
  originalTitle: string | null;
  askingPriceWan: number | null;
  city: string | null;
  district: string | null;
  addressText: string | null;
  rooms: number | null;
  livingRooms: number | null;
  bathrooms: number | null;
  layoutRawText: string | null;
  totalPing: number | null;
  mainBuildingPing: number | null;
  attachedPing: number | null;
  parkingPing: number | null;
  buildingAgeYears: number | null;
  floorCurrent: number | null;
  floorTotal: number | null;
  floorRawText: string | null;
  buildingType: BuildingType | null;
  hasElevator: boolean | null;
  hasParking: boolean | null;
  parkingType: string | null;
  balcony: boolean | null;
  managementFeeMonthly: number | null;
  decorationDescriptionRaw: string | null;
  conditionDescriptionRaw: string | null;
  transportationRaw: string | null;
  photoUrls: string[];
  publishedAt: string | null;
  fetchedAt: string;
  matchedQueryId: string;
  groundingVerified: boolean;
}

export interface SearchQueryExecutionResult {
  queryId: string;
  candidates: RawSearchCandidate[];
  groundingChunks: GroundingSourceChunk[];
  filteredUnverifiedCount: number;
  error?: {
    code: 'RATE_LIMITED' | 'UPSTREAM_TIMEOUT' | 'UPSTREAM_ERROR';
    message: string;
  };
}

export interface ListingStatusCheckOutcome {
  url: string;
  status: ListingStatus;
  httpStatusCode: number | null;
  reason: string;
  checkedAt: string;
}
