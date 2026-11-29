export type Weather = {
  id: number;
  temp: number;
  humidity: number;
  windspeed: number;
  conditions: string;
  fetched_at: string; // ISO string from backend
};
