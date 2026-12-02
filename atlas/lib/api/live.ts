// AtlasRU Live (#832): live buses and schedule-derived class activity.
// Admin-only for now. The `admin-` key prefix keeps these out of the persisted
// cache: a bus position restored from yesterday would be a lie.

import { useQuery } from "@tanstack/react-query"
import { requestJson } from "./client"

export interface LiveBus {
  id: string
  label: string | null
  route: string | null
  lat: number
  lon: number
  bearing: number | null
  speedMph: number | null
  status: "INCOMING_AT" | "STOPPED_AT" | "IN_TRANSIT_TO" | null
  stopId: string | null
  occupancy: string | null
  reportAgeSec: number | null
}

export interface LiveBuses {
  buses: LiveBus[]
  fetchedAt: string
  stale: boolean
  source: string
}

export interface PlaceActivity {
  id: string
  building: string | null
  campus: string
  lat: number
  lon: number
  active: number
  startingSoon: number
  endingSoon: number
  examples: string[]
}

export interface CampusActivity {
  term: { year: string; term: string }
  date: string
  generatedAt: string
  basis: string
  places: PlaceActivity[]
}

export function useLiveBuses(enabled = true) {
  return useQuery({
    queryKey: ["admin-live-buses"],
    queryFn: () => requestJson<LiveBuses>("/live/buses"),
    enabled,
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
  })
}

export function useCampusActivity(enabled = true) {
  return useQuery({
    queryKey: ["admin-live-activity"],
    queryFn: () => requestJson<CampusActivity>("/live/activity"),
    enabled,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  })
}
