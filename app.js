
// ==========================================
// ATMOS — Weather, beautifully.
// ==========================================

const WEATHER_API = "https://api.open-meteo.com/v1/forecast";
const GEO_API = "https://geocoding-api.open-meteo.com/v1/search";
const STORAGE_KEY = "atmos-weather-v1";

const $ = (id) => document.getElementById(id);

const mainWeather = $("mainWeather");
const citiesGrid = $("citiesGrid");
const refreshButton = $("refreshButton");
const geoButton = $("geoButton");
const locationFallback = $("locationFallback");

let toastTimer;
let renderVersion = 0;
let geoVersion = 0;

// ==========================================
// 1. Application state and localStorage
// ==========================================

function loadState() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

        return {
            mainLocation: saved?.mainLocation || null,
            cities: Array.isArray(saved?.cities) ? saved.cities : [],
            geoDenied: saved?.geoDenied === true
        };
    } catch {
        return {
            mainLocation: null,
            cities: [],
            geoDenied: false
        };
    }
}

const state = loadState();

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        showToast("Не удалось сохранить настройки");
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function temperature(value) {
    return `${Math.round(value)}°`;
}

function showToast(message) {
    const toast = $("toast");

    clearTimeout(toastTimer);

    toast.textContent = message;
    toast.hidden = false;

    toastTimer = setTimeout(() => {
        toast.hidden = true;
    }, 3500);
}

function updateDate() {
    const date = new Date().toLocaleDateString("ru-RU", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    $("currentDate").textContent =
        date.charAt(0).toUpperCase() + date.slice(1);
}

// ==========================================
// 2. HTTP requests
// ==========================================

async function requestJSON(url, signal) {
    const response = await fetch(url, {
        signal,
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    return await response.json();
}

async function getWeather(location) {
    const params = new URLSearchParams({
        latitude: location.latitude,
        longitude: location.longitude,

        current: [
            "temperature_2m",
            "relative_humidity_2m",
            "apparent_temperature",
            "is_day",
            "weather_code",
            "wind_speed_10m"
        ].join(","),

        daily: [
            "weather_code",
            "temperature_2m_max",
            "temperature_2m_min",
            "precipitation_probability_max",
            "sunrise",
            "sunset"
        ].join(","),

        timezone: "auto",
        forecast_days: "3"
    });

    return await requestJSON(`${WEATHER_API}?${params}`);
}

async function searchCities(query, signal) {
    const params = new URLSearchParams({
        name: query,
        count: "8",
        language: "ru",
        format: "json"
    });

    const data = await requestJSON(
        `${GEO_API}?${params}`,
        signal
    );

    return (data.results || []).map(city => ({
        id: String(city.id),
        name: city.name,
        country: city.country || "",
        region: city.admin1 || "",
        latitude: city.latitude,
        longitude: city.longitude,
        type: "city"
    }));
}

// ==========================================
// 3. Weather conditions
// ==========================================

function getCondition(code, isDay = 1) {
    if (code === 0) {
        return {
            text: "Ясно",
            icon: isDay ? "sun" : "moon",
            theme: isDay ? "clear" : "night"
        };
    }

    if (code === 1 || code === 2) {
        return {
            text: "Переменная облачность",
            icon: isDay ? "partly-cloudy" : "cloud",
            theme: isDay ? "clear" : "night"
        };
    }

    if (code === 3) {
        return {
            text: "Пасмурно",
            icon: "cloud",
            theme: "cloudy"
        };
    }

    if ([45, 48].includes(code)) {
        return {
            text: "Туман",
            icon: "fog",
            theme: "cloudy"
        };
    }

    if ([51, 53, 55, 56, 57].includes(code)) {
        return {
            text: "Морось",
            icon: "rain",
            theme: "rain"
        };
    }

    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
        return {
            text: "Дождь",
            icon: "rain",
            theme: "rain"
        };
    }

    if ([71, 73, 75, 77, 85, 86].includes(code)) {
        return {
            text: "Снег",
            icon: "snow",
            theme: "snow"
        };
    }

    if ([95, 96, 99].includes(code)) {
        return {
            text: "Гроза",
            icon: "storm",
            theme: "storm"
        };
    }

    return {
        text: "Облачно",
        icon: "cloud",
        theme: "cloudy"
    };
}

// ==========================================
// 4. Custom SVG weather icons
// ==========================================

function weatherIcon(type) {
    const sun = `
        <g stroke="#FFE4A3" stroke-width="2.8"
           stroke-linecap="round">
            <circle cx="32" cy="32" r="13"
                    fill="#FFE4A3" stroke="none"/>
            <path d="M32 6v8 M32 50v8
                     M6 32h8 M50 32h8
                     M13 13l6 6 M45 45l6 6
                     M13 51l6-6 M45 19l6-6"/>
        </g>`;

    const cloud = `
        <path d="M17 48a12 12 0 0 1-1-24
                 17 17 0 0 1 32-2
                 13 13 0 0 1-1 26Z"
              fill="#E4EDF8"/>`;

    const smallCloud = `
        <path d="M19 45a11 11 0 0 1 1-22
                 15 15 0 0 1 28-1
                 12 12 0 0 1-1 23Z"
              fill="#E4EDF8"/>`;

    const icons = {
        sun,

        moon: `
            <path d="M43 8a25 25 0 1 0 13 40
                     A24 24 0 0 1 43 8Z"
                  fill="#E6E9FF"/>
            <g fill="#D5DFFF">
                <circle cx="49" cy="13" r="2"/>
                <circle cx="56" cy="25" r="1.5"/>
            </g>`,

        cloud,

        "partly-cloudy": `
            <g transform="translate(-6 -7) scale(.8)">
                ${sun}
            </g>
            <g transform="translate(6 10)">
                ${smallCloud}
            </g>`,

        rain: `
            <g transform="translate(0 -7)">
                ${cloud}
            </g>
            <g stroke="#8DCBFF" stroke-width="3"
               stroke-linecap="round">
                <path d="M20 46l-4 9
                         M33 46l-4 9
                         M46 46l-4 9"/>
            </g>`,

        snow: `
            <g transform="translate(0 -7)">
                ${cloud}
            </g>
            <g fill="#D8EDFF">
                <circle cx="19" cy="48" r="3"/>
                <circle cx="32" cy="55" r="3"/>
                <circle cx="45" cy="48" r="3"/>
                <circle cx="17" cy="60" r="2"/>
                <circle cx="47" cy="60" r="2"/>
            </g>`,

        fog: `
            <g transform="translate(0 -12)">
                ${cloud}
            </g>
            <g stroke="#D8E4F3" stroke-width="3"
               stroke-linecap="round">
                <path d="M12 43h40
                         M18 51h34
                         M10 59h35"/>
            </g>`,

        storm: `
            <g transform="translate(0 -8)">
                ${cloud}
            </g>
            <path d="M33 36L22 51h10l-3 13
                     17-21H34l6-7Z"
                  fill="#FFE09A"/>`
    };

    return `
        <div class="weather-icon" aria-hidden="true">
            <svg viewBox="0 0 64 64"
                 xmlns="http://www.w3.org/2000/svg">
                ${icons[type] || cloud}
            </svg>
        </div>`;
}

// ==========================================
// 5. Weather interface rendering
// ==========================================

function forecastHTML(data) {
    const daily = data.daily;

    const min = Math.min(...daily.temperature_2m_min);
    const max = Math.max(...daily.temperature_2m_max);
    const range = Math.max(max - min, 1);

    const rows = daily.time.map((date, index) => {
        const low = daily.temperature_2m_min[index];
        const high = daily.temperature_2m_max[index];

        const condition = getCondition(
            daily.weather_code[index]
        );

        let day = index === 0
            ? "Сегодня"
            : new Date(date + "T12:00:00")
                .toLocaleDateString("ru-RU", {
                    weekday: "long"
                });

        day = day.charAt(0).toUpperCase() + day.slice(1);

        const left = (low - min) / range * 100;
        const width = Math.min(
            100 - left,
            Math.max((high - low) / range * 100, 4)
        );

        return `
            <div class="forecast-row">
                <span class="forecast-day">${day}</span>

                ${weatherIcon(condition.icon)}

                <span class="forecast-low">
                    ${temperature(low)}
                </span>

                <div class="temp-track">
                    <div class="temp-fill"
                         style="left:${left}%;width:${width}%">
                    </div>
                </div>

                <span class="forecast-high">
                    ${temperature(high)}
                </span>
            </div>`;
    }).join("");

    return `
        <div class="forecast-panel glass-panel">
            <p class="panel-title">Прогноз на 3 дня</p>
            ${rows}
        </div>`;
}

function metricsHTML(data) {
    const current = data.current;

    const metrics = [
        {
            label: "Ощущается как",
            value: temperature(current.apparent_temperature),
            unit: ""
        },
        {
            label: "Влажность",
            value: current.relative_humidity_2m,
            unit: "%"
        },
        {
            label: "Ветер",
            value: Math.round(current.wind_speed_10m),
            unit: "км/ч"
        },
        {
            label: "Осадки сегодня",
            value: data.daily.precipitation_probability_max[0] ?? "—",
            unit: "%"
        }
    ];

    return `
        <div class="metrics-grid">
            ${metrics.map(metric => `
                <div class="metric-card glass-panel">
                    <p class="metric-label">${metric.label}</p>
                    <div class="metric-value">
                        ${metric.value}
                        <span class="metric-unit">
                            ${metric.unit}
                        </span>
                    </div>
                </div>
            `).join("")}
        </div>`;
}

function renderMainWeather(location, data) {
    const current = data.current;

    const condition = getCondition(
        current.weather_code,
        current.is_day
    );

    mainWeather.innerHTML = `
        <article class="weather-hero weather-${condition.theme}">
            <div class="weather-top">
                <div>
                    <p class="weather-label">
                        ${location.type === "geo"
                            ? "Моя геопозиция"
                            : escapeHTML(location.country || "Мой город")}
                    </p>

                    <h3 class="weather-location">
                        ${escapeHTML(location.name)}
                    </h3>
                </div>

                ${weatherIcon(condition.icon)}
            </div>

            <div class="temperature">
                ${temperature(current.temperature_2m)}
            </div>

            <p class="weather-description">
                ${condition.text}
            </p>

            <div class="temperature-range">
                <span>
                    Макс. ${temperature(data.daily.temperature_2m_max[0])}
                </span>
                <span>
                    Мин. ${temperature(data.daily.temperature_2m_min[0])}
                </span>
            </div>
        </article>

        <div class="weather-details">
            ${forecastHTML(data)}
            ${metricsHTML(data)}
        </div>`;

    mainWeather.setAttribute("aria-busy", "false");
    document.body.dataset.weather = condition.theme;
}

function renderCityWeather(location, data, container) {
    const current = data.current;

    const condition = getCondition(
        current.weather_code,
        current.is_day
    );

    container.className =
        `city-card weather-${condition.theme}`;

    container.innerHTML = `
        <div class="weather-top">
            <div>
                <p class="weather-label">
                    ${escapeHTML(location.country)}
                </p>

                <h3 class="weather-location">
                    ${escapeHTML(location.name)}
                </h3>
            </div>

            <button class="remove-city"
                    type="button"
                    aria-label="Удалить город"
                    title="Удалить город">
                ×
            </button>
        </div>

        <div class="weather-top">
            <div class="temperature">
                ${temperature(current.temperature_2m)}
            </div>

            ${weatherIcon(condition.icon)}
        </div>

        <p class="weather-description">
            ${condition.text}
        </p>

        <div class="temperature-range">
            <span>
                Макс. ${temperature(data.daily.temperature_2m_max[0])}
            </span>
            <span>
                Мин. ${temperature(data.daily.temperature_2m_min[0])}
            </span>
        </div>

        ${forecastHTML(data)}`;

    container.querySelector(".remove-city")
        .addEventListener("click", () => {
            removeCity(location.id);
        });
}

function loadingHTML(message = "Загружаем прогноз погоды...") {
    return `
        <div class="loading-state">
            <div class="loader"></div>
            <p>${escapeHTML(message)}</p>
        </div>`;
}

function renderError(container, title, message, retry, remove) {
    container.innerHTML = `
        <div class="error-state">
            <h3>${escapeHTML(title)}</h3>
            <p>${escapeHTML(message)}</p>
            <button class="retry-button" type="button">
                Повторить
            </button>
            ${remove ? `
                <button class="retry-button delete-error"
                        type="button">
                    Удалить город
                </button>
            ` : ""}
        </div>`;

    container.querySelector(".retry-button")
        .addEventListener("click", retry);

    if (remove) {
        container.querySelector(".delete-error")
            .addEventListener("click", remove);
    }
}

// ==========================================
// 6. Loading weather
// ==========================================

async function loadMainWeather(version) {
    if (!state.mainLocation) {
        mainWeather.innerHTML = "";
        mainWeather.setAttribute("aria-busy", "false");
        locationFallback.hidden = false;
        return null;
    }

    const location = state.mainLocation;

    locationFallback.hidden = true;
    mainWeather.innerHTML = loadingHTML();
    mainWeather.setAttribute("aria-busy", "true");

    try {
        const data = await getWeather(location);

        if (version !== renderVersion) return null;

        renderMainWeather(location, data);

        return true;
    } catch (error) {
        if (version !== renderVersion) return null;

        mainWeather.setAttribute("aria-busy", "false");

        renderError(
            mainWeather,
            "Не удалось загрузить погоду",
            "Проверьте интернет-соединение и повторите запрос.",
            refreshAll
        );

        locationFallback.hidden = false;

        return false;
    }
}

async function loadCityWeather(location, container, version) {
    container.innerHTML = loadingHTML(
        `Загружаем: ${location.name}`
    );

    try {
        const data = await getWeather(location);

        if (version !== renderVersion) return null;

        renderCityWeather(location, data, container);

        return true;
    } catch (error) {
        if (version !== renderVersion) return null;

        renderError(
            container,
            location.name,
            "Прогноз временно недоступен.",
            refreshAll,
            () => removeCity(location.id)
        );

        return false;
    }
}

function updateCityCount() {
    const count = state.cities.length;

    const word = count % 100 >= 11 && count % 100 <= 14
        ? "городов"
        : count % 10 === 1
            ? "город"
            : [2, 3, 4].includes(count % 10)
                ? "города"
                : "городов";

    $("cityCount").textContent = `${count} ${word}`;
    $("emptyState").hidden = count > 0;
}

async function refreshAll(notify = false) {
    const version = ++renderVersion;

    refreshButton.disabled = true;
    refreshButton.classList.add("refreshing");

    updateDate();
    updateCityCount();

    citiesGrid.innerHTML = "";

    const tasks = [loadMainWeather(version)];

    state.cities.forEach(location => {
        const container = document.createElement("article");

        container.className = "city-card glass-panel";
        citiesGrid.appendChild(container);

        tasks.push(
            loadCityWeather(location, container, version)
        );
    });

    try {
        const results = await Promise.all(tasks);

        if (version !== renderVersion) return;

        const hasErrors = results.includes(false);
        const hasSuccess = results.includes(true);

        if (hasSuccess) {
            $("lastUpdated").textContent =
                "Обновлено в " +
                new Date().toLocaleTimeString("ru-RU", {
                    hour: "2-digit",
                    minute: "2-digit"
                }) +
                (hasErrors ? " · частично" : "");
        } else {
            $("lastUpdated").textContent =
                hasErrors
                    ? "Не удалось обновить данные"
                    : "Ожидание данных";
        }

        if (notify === true) {
            showToast(
                hasErrors
                    ? "Не все прогнозы удалось обновить"
                    : hasSuccess
                        ? "Прогнозы успешно обновлены"
                        : "Сначала выберите город"
            );
        }
    } finally {
        if (version === renderVersion) {
            refreshButton.disabled = false;
            refreshButton.classList.remove("refreshing");
        }
    }
}

// ==========================================
// 7. Geolocation
// ==========================================

function requestGeolocation() {
    const version = ++geoVersion;

    geoButton.disabled = true;

    if (!state.mainLocation) {
        mainWeather.innerHTML = loadingHTML(
            "Определяем ваше местоположение..."
        );

        mainWeather.setAttribute("aria-busy", "true");
    }

    function handleError() {
        if (version !== geoVersion) return;

        state.geoDenied = true;
        saveState();

        geoButton.disabled = false;
        locationFallback.hidden = false;

        if (!state.mainLocation) {
            mainWeather.innerHTML = "";
            mainWeather.setAttribute("aria-busy", "false");
        }

        showToast(
            "Геопозиция недоступна. Выберите город вручную."
        );
    }

    if (!navigator.geolocation) {
        handleError();
        return;
    }

    navigator.geolocation.getCurrentPosition(
        position => {
            if (version !== geoVersion) return;

            state.mainLocation = {
                id: "current-location",
                name: "Текущее местоположение",
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                type: "geo"
            };

            state.geoDenied = false;

            saveState();

            geoButton.disabled = false;
            locationFallback.hidden = true;

            refreshAll();
        },

        handleError,

        {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 300000
        }
    );
}

// ==========================================
// 8. Adding and removing cities
// ==========================================

function removeCity(id) {
    state.cities = state.cities.filter(
        city => city.id !== id
    );

    saveState();
    refreshAll();

    showToast("Город удалён");
}

function setMainCity(city) {
    ++geoVersion;
    geoButton.disabled = false;

    state.mainLocation = city;

    state.cities = state.cities.filter(
        item => item.id !== city.id
    );

    saveState();

    locationFallback.hidden = true;

    refreshAll();

    showToast(`Выбран город: ${city.name}`);
}

function addCity(city) {
    const exists = state.cities.some(
        item => item.id === city.id
    );

    if (exists || state.mainLocation?.id === city.id) {
        throw new Error("Этот город уже добавлен.");
    }

    state.cities.push(city);

    saveState();
    refreshAll();

    showToast(`${city.name} — город добавлен`);
}

// ==========================================
// 9. Autocomplete and city validation
// ==========================================

function setupCitySearch({
    formId,
    inputId,
    suggestionsId,
    errorId,
    onSelect
}) {
    const form = $(formId);
    const input = $(inputId);
    const suggestions = $(suggestionsId);
    const error = $(errorId);

    const submitButton = form.querySelector(
        'button[type="submit"]'
    );

    let selectedCity = null;
    let timer;
    let controller;
    let requestId = 0;

    function hideSuggestions() {
        suggestions.hidden = true;
        suggestions.innerHTML = "";
    }

    function cancelSearch() {
        clearTimeout(timer);
        controller?.abort();
        ++requestId;
    }

    function setError(message) {
        error.textContent = message;

        input.setAttribute(
            "aria-invalid",
            message ? "true" : "false"
        );
    }

    function showSuggestions(cities) {
        suggestions.innerHTML = "";

        cities.forEach(city => {
            const item = document.createElement("li");
            const button = document.createElement("button");

            button.type = "button";

            button.innerHTML = `
                <span class="suggestion-name">
                    ${escapeHTML(city.name)}
                </span>

                <span class="suggestion-region">
                    ${escapeHTML(
                        [city.region, city.country]
                            .filter(Boolean)
                            .join(", ")
                    )}
                </span>`;

            button.addEventListener("click", () => {
                cancelSearch();

                selectedCity = city;
                input.value = city.name;

                hideSuggestions();
                setError("");
            });

            item.appendChild(button);
            suggestions.appendChild(item);
        });

        suggestions.hidden = cities.length === 0;
    }

    input.addEventListener("input", () => {
        selectedCity = null;

        cancelSearch();
        hideSuggestions();
        setError("");

        const query = input.value.trim();

        if (query.length < 2) return;

        const id = requestId;

        timer = setTimeout(async () => {
            controller = new AbortController();

            try {
                const cities = await searchCities(
                    query,
                    controller.signal
                );

                if (id !== requestId) return;

                if (!cities.length) {
                    setError("Город не найден.");
                    return;
                }

                showSuggestions(cities);
            } catch (err) {
                if (
                    err.name !== "AbortError" &&
                    id === requestId
                ) {
                    setError(
                        "Ошибка поиска. Попробуйте ещё раз."
                    );
                }
            }
        }, 350);
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();

        cancelSearch();
        setError("");

        const query = input.value.trim();

        if (query.length < 2) {
            setError("Введите название города.");
            return;
        }

        submitButton.disabled = true;
        input.disabled = true;

        try {
            let city = selectedCity;

            if (!city || city.name !== query) {
                const cities = await searchCities(query);

                const exactMatches = cities.filter(
                    item => item.name.toLowerCase() ===
                        query.toLowerCase()
                );

                if (exactMatches.length !== 1) {
                    showSuggestions(cities);

                    setError(
                        cities.length
                            ? "Выберите город из выпадающего списка."
                            : "Такой город не найден."
                    );

                    return;
                }

                city = exactMatches[0];
            }

            onSelect(city);

            input.value = "";
            selectedCity = null;

            hideSuggestions();
        } catch (err) {
            setError(
                err.message === "Этот город уже добавлен."
                    ? err.message
                    : "Не удалось выполнить поиск. Повторите попытку."
            );
        } finally {
            submitButton.disabled = false;
            input.disabled = false;
        }
    });

    input.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            cancelSearch();
            hideSuggestions();
        }

        if (event.key === "ArrowDown" && !suggestions.hidden) {
            event.preventDefault();
            suggestions.querySelector("button")?.focus();
        }
    });

    document.addEventListener("click", event => {
        if (!form.contains(event.target)) {
            cancelSearch();
            hideSuggestions();
        }
    });
}

// ==========================================
// 10. Application initialization
// ==========================================

function init() {
    updateDate();

    setupCitySearch({
        formId: "mainCityForm",
        inputId: "mainCityInput",
        suggestionsId: "mainSuggestions",
        errorId: "mainCityError",
        onSelect: setMainCity
    });

    setupCitySearch({
        formId: "addCityForm",
        inputId: "cityInput",
        suggestionsId: "citySuggestions",
        errorId: "cityError",
        onSelect: addCity
    });

    refreshButton.addEventListener("click", () => {
        refreshAll(true);
    });

    geoButton.addEventListener("click", requestGeolocation);

    refreshAll();

    if (!state.mainLocation && !state.geoDenied) {
        requestGeolocation();
    }
}

init();
