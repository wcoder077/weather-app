const REFRESH_INTERVAL = 5000;

const fallbackLocation = {
  name: "Toshkent, Uzbekistan",
  latitude: 41.2995,
  longitude: 69.2401,
  timezone: "Asia/Tashkent",
  source: "fallback"
};

const quickClassByCode = {
  0: ["Musaffo", "clear"],
  1: ["Asosan ochiq", "partly"],
  2: ["Qisman bulutli", "partly"],
  3: ["Bulutli", "cloud"],
  45: ["Tuman", "fog"],
  48: ["Qirovli tuman", "fog"],
  51: ["Mayda yomg'ir", "rain"],
  53: ["Yomg'ir", "rain"],
  55: ["Kuchli yomg'ir", "rain"],
  61: ["Yengil yomg'ir", "rain"],
  63: ["Yomg'irli", "rain"],
  65: ["Kuchli yomg'ir", "storm"],
  71: ["Yengil qor", "snow"],
  73: ["Qor", "snow"],
  75: ["Kuchli qor", "snow"],
  80: ["Qisqa yomg'ir", "rain"],
  81: ["Yomg'ir yog'ishi mumkin", "rain"],
  82: ["Kuchli jala", "storm"],
  95: ["Momaqaldiroq", "storm"],
  96: ["Do'l bilan momaqaldiroq", "storm"],
  99: ["Kuchli momaqaldiroq", "storm"]
};

const elements = {
  panel: document.querySelector(".weather-panel"),
  placeName: document.querySelector("#placeName"),
  locationMeta: document.querySelector("#locationMeta"),
  weatherVisual: document.querySelector("#weatherVisual"),
  currentTemp: document.querySelector("#currentTemp"),
  conditionText: document.querySelector("#conditionText"),
  todayRange: document.querySelector("#todayRange"),
  weatherModel: document.querySelector("#weatherModel"),
  statusText: document.querySelector("#statusText"),
  clock: document.querySelector("#clock"),
  todayDate: document.querySelector("#todayDate"),
  nextRefresh: document.querySelector("#nextRefresh"),
  refreshProgress: document.querySelector("#refreshProgress"),
  feelsLike: document.querySelector("#feelsLike"),
  humidity: document.querySelector("#humidity"),
  windSpeed: document.querySelector("#windSpeed"),
  windDirection: document.querySelector("#windDirection"),
  pressure: document.querySelector("#pressure"),
  cloudCover: document.querySelector("#cloudCover"),
  rainChance: document.querySelector("#rainChance"),
  uvIndex: document.querySelector("#uvIndex"),
  lastUpdated: document.querySelector("#lastUpdated"),
  sunTimes: document.querySelector("#sunTimes"),
  hourlyStrip: document.querySelector("#hourlyStrip"),
  forecastGrid: document.querySelector("#forecastGrid"),
  refreshBtn: document.querySelector("#refreshBtn"),
  currentLocationBtn: document.querySelector("#currentLocationBtn"),
  searchForm: document.querySelector("#searchForm"),
  searchInput: document.querySelector("#searchInput"),
  searchResults: document.querySelector("#searchResults"),
  quickLocations: document.querySelector(".quick-locations")
};

const state = {
  activeLocation: null,
  activeTimezone: fallbackLocation.timezone,
  nextRefreshAt: Date.now() + REFRESH_INTERVAL,
  refreshTimer: null,
  countdownTimer: null,
  searchTimer: null,
  isLoading: false
};

function weatherInfo(code) {
  return quickClassByCode[code] || ["O'zgaruvchan", "partly"];
}

function degree(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "--";
  }
  return `${Math.round(Number(value))}\u00b0`;
}

function numberText(value, suffix = "") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "--";
  }
  return `${Math.round(Number(value))}${suffix}`;
}

function formatDate(date, options = {}) {
  return new Intl.DateTimeFormat("uz-UZ", {
    timeZone: state.activeTimezone,
    ...options
  }).format(date);
}

function makeDateFromLocalISO(value) {
  const [datePart, timePart = "12:00"] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour, minute || 0));
}

// Open-Meteo already returns local times, so they must be shown without another time zone shift.
function formatLocalISO(value, options = {}) {
  return formatDate(makeDateFromLocalISO(value), { ...options, timeZone: "UTC" });
}

function updateClock() {
  const now = new Date();
  elements.clock.textContent = formatDate(now, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
  elements.todayDate.textContent = formatDate(now, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function updateRefreshMeter() {
  const remaining = Math.max(0, state.nextRefreshAt - Date.now());
  const seconds = Math.ceil(remaining / 1000);
  const progress = 1 - remaining / REFRESH_INTERVAL;

  elements.nextRefresh.textContent = `${seconds}s`;
  elements.refreshProgress.style.transform = `scaleX(${Math.min(1, Math.max(0, progress))})`;
}

function setLoading(isLoading, status = "") {
  state.isLoading = isLoading;
  elements.panel.classList.toggle("is-loading", isLoading);
  elements.refreshBtn.disabled = isLoading;
  if (status) {
    elements.statusText.textContent = status;
  }
}

function storeLocation(location) {
  localStorage.setItem("liquidWeatherLocation", JSON.stringify(location));
}

function getStoredLocation() {
  try {
    return JSON.parse(localStorage.getItem("liquidWeatherLocation"));
  } catch (error) {
    return null;
  }
}

function locationLabelFromGeo(data) {
  const city = data.city || data.locality || "";
  const stateName = data.principalSubdivision || "";
  const country = data.countryName || "";
  return [city, stateName, country].filter(Boolean).join(", ") || "Joriy joylashuv";
}

async function reverseCurrentLocation(coords) {
  const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  url.search = new URLSearchParams({
    latitude: coords.latitude,
    longitude: coords.longitude,
    localityLanguage: "uz"
  });

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Reverse geocode failed");
  }

  const data = await response.json();
  return {
    label: locationLabelFromGeo(data),
    lookupSource: data.lookupSource || "GPS"
  };
}

function getBrowserPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation unavailable"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      (error) => reject(error),
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 30000
      }
    );
  });
}

async function detectCurrentLocation({ allowFallback = true } = {}) {
  setLoading(true, "GPS aniqlanmoqda");

  try {
    const position = await getBrowserPosition();
    const coords = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude
    };

    let place = {
      label: "Joriy joylashuv",
      lookupSource: "GPS"
    };

    try {
      place = await reverseCurrentLocation(coords);
    } catch (error) {
      console.warn("Reverse geocode failed", error);
    }

    const location = {
      name: place.label,
      latitude: coords.latitude,
      longitude: coords.longitude,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || fallbackLocation.timezone,
      source: "gps",
      accuracy: position.coords.accuracy,
      lookupSource: place.lookupSource
    };

    await selectLocation(location, { save: false });
  } catch (error) {
    console.warn("GPS failed", error);
    const stored = getStoredLocation();
    const location = allowFallback ? (stored || fallbackLocation) : (state.activeLocation || fallbackLocation);
    await selectLocation(location, { save: Boolean(stored) });
    elements.statusText.textContent = "GPS ruxsati berilsa aniqroq ko'rsatadi";
  }
}

async function searchLocations(query) {
  const text = query.trim();
  if (text.length < 2) {
    return [];
  }

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({
    name: text,
    count: "8",
    language: "uz",
    format: "json"
  });

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Geocoding search failed");
  }

  const data = await response.json();
  return data.results || [];
}

function renderSearchResults(results) {
  elements.searchResults.innerHTML = "";

  if (!results.length) {
    elements.searchResults.classList.remove("is-open");
    return;
  }

  results.forEach((item) => {
    const button = document.createElement("button");
    const name = [item.name, item.admin1, item.country].filter(Boolean).join(", ");
    button.type = "button";
    button.className = "result-button";
    button.innerHTML = `<strong>${name}</strong><span>${Number(item.latitude).toFixed(3)}, ${Number(item.longitude).toFixed(3)} - ${item.timezone || "auto"}</span>`;
    button.addEventListener("click", () => {
      elements.searchInput.value = name;
      elements.searchResults.classList.remove("is-open");
      selectLocation({
        name,
        latitude: item.latitude,
        longitude: item.longitude,
        timezone: item.timezone || fallbackLocation.timezone,
        source: "search"
      });
    });
    elements.searchResults.appendChild(button);
  });

  elements.searchResults.classList.add("is-open");
}

async function handleSearchSubmit(event) {
  event.preventDefault();
  const query = elements.searchInput.value.trim();
  if (!query) {
    return;
  }

  setLoading(true, "Shahar qidirilmoqda");
  try {
    const results = await searchLocations(query);
    if (!results.length) {
      elements.statusText.textContent = "Shahar topilmadi";
      return;
    }

    const item = results[0];
    const name = [item.name, item.admin1, item.country].filter(Boolean).join(", ");
    elements.searchInput.value = name;
    elements.searchResults.classList.remove("is-open");
    await selectLocation({
      name,
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone || fallbackLocation.timezone,
      source: "search"
    });
  } catch (error) {
    console.error(error);
    elements.statusText.textContent = "Qidiruvda xatolik bor";
  } finally {
    setLoading(false);
  }
}

async function fetchWeather(location) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    timezone: "auto",
    forecast_days: "7",
    current: [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "is_day",
      "precipitation",
      "weather_code",
      "cloud_cover",
      "pressure_msl",
      "surface_pressure",
      "wind_speed_10m",
      "wind_direction_10m",
      "wind_gusts_10m"
    ].join(","),
    hourly: [
      "temperature_2m",
      "relative_humidity_2m",
      "precipitation_probability",
      "weather_code",
      "wind_speed_10m"
    ].join(","),
    daily: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_sum",
      "precipitation_probability_max",
      "sunrise",
      "sunset",
      "uv_index_max"
    ].join(",")
  });

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Weather API failed");
  }
  return response.json();
}

async function selectLocation(location, { save = true } = {}) {
  state.activeLocation = {
    ...location,
    latitude: Number(location.latitude),
    longitude: Number(location.longitude)
  };
  state.activeTimezone = location.timezone || fallbackLocation.timezone;

  if (save) {
    storeLocation(state.activeLocation);
  }

  await loadWeather({ silent: false });
  restartAutoRefresh();
}

async function loadWeather({ silent = false } = {}) {
  if (state.isLoading && silent) {
    return;
  }

  const location = state.activeLocation || fallbackLocation;
  let loaded = false;
  if (!silent) {
    setLoading(true, "Ma'lumotlar olinmoqda");
  }

  try {
    const data = await fetchWeather(location);
    state.activeTimezone = data.timezone || location.timezone || fallbackLocation.timezone;
    renderWeather(data, location);
    state.nextRefreshAt = Date.now() + REFRESH_INTERVAL;
    updateRefreshMeter();
    loaded = true;
  } catch (error) {
    console.error(error);
    elements.statusText.textContent = "API bilan aloqa uzildi";
    elements.locationMeta.textContent = "Internet ulanishini tekshiring";
  } finally {
    if (!silent) {
      setLoading(false, loaded ? "Auto refresh yoqilgan" : "");
    }
  }
}

function renderWeather(data, location) {
  const current = data.current;
  const daily = data.daily;
  const [description, visualClass] = weatherInfo(current.weather_code);
  const accuracy = location.accuracy ? ` - aniqlik ${Math.round(location.accuracy)} m` : "";
  const sourceLabels = {
    gps: "GPS",
    search: "Qidiruv",
    quick: "Tez tanlov",
    fallback: "Standart"
  };
  const source = sourceLabels[location.source] || "Standart";

  elements.placeName.textContent = location.name;
  elements.locationMeta.textContent = `${source}${accuracy} - ${Number(location.latitude).toFixed(3)}, ${Number(location.longitude).toFixed(3)}`;
  elements.currentTemp.textContent = Math.round(current.temperature_2m);
  elements.conditionText.textContent = description;
  elements.weatherVisual.className = `weather-visual ${visualClass}`;
  elements.todayRange.textContent = `Max ${degree(daily.temperature_2m_max[0])} / Min ${degree(daily.temperature_2m_min[0])}`;
  elements.weatherModel.textContent = `${data.timezone_abbreviation || "local"} - Open-Meteo`;

  elements.feelsLike.textContent = degree(current.apparent_temperature);
  elements.humidity.textContent = numberText(current.relative_humidity_2m, "%");
  elements.windSpeed.textContent = numberText(current.wind_speed_10m, " km/h");
  elements.windDirection.textContent = windDirection(current.wind_direction_10m);
  elements.pressure.textContent = numberText(current.pressure_msl, " hPa");
  elements.cloudCover.textContent = numberText(current.cloud_cover, "%");
  elements.rainChance.textContent = numberText(daily.precipitation_probability_max[0], "%");
  elements.uvIndex.textContent = Number(daily.uv_index_max[0] || 0).toFixed(1);

  elements.lastUpdated.textContent = `Yangilandi: ${formatDate(new Date(), {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "numeric",
    month: "short",
    hour12: false
  })}`;

  elements.sunTimes.textContent = `Quyosh chiqishi ${formatShortTime(daily.sunrise[0])} / botishi ${formatShortTime(daily.sunset[0])}`;

  renderHourly(data.hourly, current.time);
  renderForecast(daily);
  updateClock();
}

function windDirection(degrees) {
  if (degrees === null || degrees === undefined || Number.isNaN(Number(degrees))) {
    return "--";
  }
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round(Number(degrees) / 45) % 8;
  return `${directions[index]} ${Math.round(Number(degrees))}\u00b0`;
}

function formatShortTime(value) {
  return formatLocalISO(value, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function renderHourly(hourly, currentTime) {
  elements.hourlyStrip.innerHTML = "";
  // Both values are local ISO strings ("2026-01-31T14:00"), so they can be compared as text.
  const currentHour = currentTime.slice(0, 13);
  const startIndex = Math.max(0, hourly.time.findIndex((item) => item >= currentHour));
  const hours = hourly.time.slice(startIndex, startIndex + 12);

  hours.forEach((time, offset) => {
    const index = startIndex + offset;
    const [description, visualClass] = weatherInfo(hourly.weather_code[index]);
    const card = document.createElement("article");
    card.className = "hour-card";
    card.innerHTML = `
      <div>
        <div class="hour-time">${offset === 0 ? "Hozir" : formatShortTime(time)}</div>
        <div class="hour-note">${description}</div>
      </div>
      <div class="mini-icon ${visualClass}" aria-hidden="true"><span></span></div>
      <div>
        <strong>${degree(hourly.temperature_2m[index])}</strong>
        <div class="hour-note">${numberText(hourly.precipitation_probability[index], "%")} - ${numberText(hourly.wind_speed_10m[index], " km/h")}</div>
      </div>
    `;
    elements.hourlyStrip.appendChild(card);
  });
}

function renderForecast(daily) {
  elements.forecastGrid.innerHTML = "";

  daily.time.forEach((dateText, index) => {
    const [description, visualClass] = weatherInfo(daily.weather_code[index]);
    const card = document.createElement("article");
    card.className = "forecast-card";
    card.innerHTML = `
      <div>
        <div class="forecast-day">${index === 0 ? "Bugun" : formatLocalISO(dateText, { weekday: "short" })}</div>
        <div class="forecast-note">${formatLocalISO(dateText, { day: "numeric", month: "short" })}</div>
      </div>
      <div class="mini-icon ${visualClass}" aria-hidden="true"><span></span></div>
      <div>
        <div class="forecast-temp">
          <span class="high">${degree(daily.temperature_2m_max[index])}</span>
          <span class="low">${degree(daily.temperature_2m_min[index])}</span>
        </div>
        <div class="forecast-note">${description} - ${numberText(daily.precipitation_probability_max[index], "%")} - UV ${Number(daily.uv_index_max[index] || 0).toFixed(1)}</div>
      </div>
    `;
    elements.forecastGrid.appendChild(card);
  });
}

function restartAutoRefresh() {
  clearInterval(state.refreshTimer);
  state.nextRefreshAt = Date.now() + REFRESH_INTERVAL;
  state.refreshTimer = setInterval(() => loadWeather({ silent: true }), REFRESH_INTERVAL);
  updateRefreshMeter();
}

function setupEvents() {
  elements.refreshBtn.addEventListener("click", () => {
    loadWeather({ silent: false });
    restartAutoRefresh();
  });

  elements.currentLocationBtn.addEventListener("click", () => {
    detectCurrentLocation({ allowFallback: false });
  });

  elements.searchForm.addEventListener("submit", handleSearchSubmit);

  elements.searchInput.addEventListener("input", () => {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(async () => {
      try {
        const results = await searchLocations(elements.searchInput.value);
        renderSearchResults(results);
      } catch (error) {
        console.warn("Search suggestions failed", error);
        elements.searchResults.classList.remove("is-open");
      }
    }, 350);
  });

  document.addEventListener("click", (event) => {
    if (!elements.searchForm.contains(event.target)) {
      elements.searchResults.classList.remove("is-open");
    }
  });

  elements.quickLocations.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-lat]");
    if (!button) {
      return;
    }

    selectLocation({
      name: button.dataset.name,
      latitude: button.dataset.lat,
      longitude: button.dataset.lon,
      timezone: button.dataset.timezone,
      source: "quick"
    });
  });
}

async function init() {
  setupEvents();
  updateClock();
  state.countdownTimer = setInterval(() => {
    updateClock();
    updateRefreshMeter();
  }, 1000);

  const stored = getStoredLocation();
  if (stored && stored.source !== "fallback") {
    await selectLocation(stored);
  } else {
    await detectCurrentLocation();
  }
}

init();
