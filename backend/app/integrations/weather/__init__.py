"""Weather provider abstraction. Open-Meteo is the default: free, keyless, no account required."""
import time
from typing import Protocol

from pydantic import BaseModel

from app.integrations import http


class DayForecast(BaseModel):
    date: str
    high: float
    low: float
    condition: str
    rain_probability: int | None


class Weather(BaseModel):
    location: str
    temperature: float
    feels_like: float | None
    condition: str
    code: int
    is_day: bool
    high: float
    low: float
    rain_probability: int | None
    wind: float | None
    units: str
    days: list[DayForecast]
    provider: str
    fetched_at: float


class Place(BaseModel):
    name: str
    lat: float
    lon: float


class WeatherProvider(Protocol):
    name: str

    def current(self, lat: float, lon: float, location: str, units: str) -> Weather: ...
    def geocode(self, query: str) -> list[Place]: ...


WMO = {
    0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog",
    51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
    61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
    71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
    80: "Showers", 81: "Showers", 82: "Violent showers", 85: "Snow showers", 86: "Snow showers",
    95: "Thunderstorm", 96: "Thunderstorm, hail", 99: "Thunderstorm, hail",
}


class OpenMeteo:
    name = "open-meteo"

    def current(self, lat: float, lon: float, location: str, units: str) -> Weather:
        params = {
            "latitude": lat, "longitude": lon, "timezone": "auto", "forecast_days": 4,
            "current": "temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m",
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
        }
        if units == "imperial":
            params |= {"temperature_unit": "fahrenheit", "wind_speed_unit": "mph"}
        with http.client() as c:
            r = c.get("https://api.open-meteo.com/v1/forecast", params=params)
            r.raise_for_status()
            d = r.json()
        cur, daily = d["current"], d["daily"]
        rain = daily.get("precipitation_probability_max") or [None] * len(daily["time"])
        days = [DayForecast(date=daily["time"][i], high=daily["temperature_2m_max"][i],
                            low=daily["temperature_2m_min"][i], rain_probability=rain[i],
                            condition=WMO.get(daily["weather_code"][i], "—"))
                for i in range(len(daily["time"]))]
        return Weather(
            location=location, temperature=cur["temperature_2m"], feels_like=cur.get("apparent_temperature"),
            code=cur["weather_code"], condition=WMO.get(cur["weather_code"], "—"), is_day=bool(cur.get("is_day", 1)),
            high=days[0].high, low=days[0].low, rain_probability=days[0].rain_probability,
            wind=cur.get("wind_speed_10m"), units=units, days=days[1:], provider=self.name, fetched_at=time.time(),
        )

    def geocode(self, query: str) -> list[Place]:
        with http.client() as c:
            r = c.get("https://geocoding-api.open-meteo.com/v1/search", params={"name": query, "count": 6})
            r.raise_for_status()
        out = []
        for p in r.json().get("results", []):
            label = ", ".join(x for x in (p.get("name"), p.get("admin1"), p.get("country")) if x)
            out.append(Place(name=label, lat=p["latitude"], lon=p["longitude"]))
        return out


provider: WeatherProvider = OpenMeteo()
