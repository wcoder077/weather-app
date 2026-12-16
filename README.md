# Liquid Weather

A weather web page that shows the current weather, the next 12 hours and a 7-day forecast for any city.

**Live demo:** _TODO: add the link here_

**Screenshot:** _TODO: add an image here_

## The problem it solves

You can quickly check the weather for your own place or for another city, without an account and without an API key. The interface is in Uzbek.

## Features

- Current weather: temperature, "feels like", humidity, wind speed and direction, pressure, clouds, chance of rain and UV index
- Forecast for the next 12 hours
- Forecast for 7 days
- Sunrise and sunset times
- City search with suggestions while you type
- Quick buttons for Tashkent, Samarkand, London, Dubai and New York
- Your current location with browser GPS
- The last city you choose is saved in the browser (`localStorage`)
- Local clock and automatic refresh

## Tech stack

- HTML, CSS and JavaScript (no framework, no build step)
- [Open-Meteo](https://open-meteo.com/): weather data and city search
- [BigDataCloud](https://www.bigdatacloud.com/): turns GPS coordinates into a place name

## How to run

```bash
git clone https://github.com/wcoder077/weather-app.git
cd weather-app
```

Then open `index.html` in your browser. You need an internet connection.

If GPS does not work from a local file, start a small local server:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

## Environment variables

None. The APIs used here work without a key.

## Project structure

```text
index.html    Page structure
styles.css    All styles
script.js     API requests, state and rendering
```

## Status and roadmap

The main features are written.

Ideas for later:

- [ ] Refresh less often (now every 5 seconds; the weather does not change that fast)
- [ ] Split `script.js` into smaller modules
- [ ] Add English and Russian interface languages
