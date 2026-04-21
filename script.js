const timeDisplay = document.getElementById("timeDisplay");
const dateDisplay = document.getElementById("dateDisplay");
const weekdayDisplay = document.getElementById("weekdayDisplay");
const weatherLocation = document.getElementById("weatherLocation");
const weatherSummary = document.getElementById("weatherSummary");
const weatherTemp = document.getElementById("weatherTemp");
const tempMax = document.getElementById("tempMax");
const tempMin = document.getElementById("tempMin");
const precipitation = document.getElementById("precipitation");
const windSpeed = document.getElementById("windSpeed");
const weatherStatus = document.getElementById("weatherStatus");
const refreshWeatherBtn = document.getElementById("refreshWeatherBtn");
const cityForm = document.getElementById("cityForm");
const cityInput = document.getElementById("cityInput");
const alarmForm = document.getElementById("alarmForm");
const alarmList = document.getElementById("alarmList");
const emptyState = document.getElementById("emptyState");
const notifyBtn = document.getElementById("notifyBtn");
const notifyStatus = document.getElementById("notifyStatus");
const alarmAudio = document.getElementById("alarmAudio");

const storageKey = "web-alarms";
const fallbackCity = { name: "Shanghai", latitude: 31.2304, longitude: 121.4737, country: "CN" };
let alarms = loadAlarms();
let ringingAlarmId = null;

const weatherCodeMap = {
  0: "晴朗",
  1: "大致晴",
  2: "局部多云",
  3: "阴天",
  45: "有雾",
  48: "雾凇",
  51: "小毛毛雨",
  53: "毛毛雨",
  55: "强毛毛雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  80: "阵雨",
  81: "较强阵雨",
  82: "暴雨阵雨",
  95: "雷暴"
};

function updateClock() {
  const now = new Date();
  timeDisplay.textContent = new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(now);

  dateDisplay.textContent = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric"
  }).format(now);

  weekdayDisplay.textContent = new Intl.DateTimeFormat("zh-CN", {
    weekday: "long"
  }).format(now);

  checkAlarms(now);
}

function loadAlarms() {
  try {
    const value = localStorage.getItem(storageKey);
    return value ? JSON.parse(value) : [];
  } catch {
    return [];
  }
}

function saveAlarms() {
  localStorage.setItem(storageKey, JSON.stringify(alarms));
}

function renderAlarms() {
  alarmList.innerHTML = "";
  emptyState.hidden = alarms.length > 0;

  alarms
    .slice()
    .sort((a, b) => a.time.localeCompare(b.time))
    .forEach((alarm) => {
      const item = document.createElement("li");
      item.className = "alarm-item";
      item.dataset.id = alarm.id;

      if (ringingAlarmId === alarm.id) {
        item.classList.add("ringing");
      }

      const textGroup = document.createElement("div");

      const timeNode = document.createElement("div");
      timeNode.className = "alarm-time";
      timeNode.textContent = alarm.time;

      const labelNode = document.createElement("div");
      labelNode.className = "alarm-label";
      labelNode.textContent = alarm.label || "默认提醒";

      textGroup.append(timeNode, labelNode);

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "alarm-delete";
      deleteBtn.textContent = ringingAlarmId === alarm.id ? "停止并删除" : "删除";
      deleteBtn.addEventListener("click", () => deleteAlarm(alarm.id));

      item.append(textGroup, deleteBtn);
      alarmList.appendChild(item);
    });
}

function deleteAlarm(id) {
  if (ringingAlarmId === id) {
    stopAlarmSound();
    ringingAlarmId = null;
  }

  alarms = alarms.filter((alarm) => alarm.id !== id);
  saveAlarms();
  renderAlarms();
}

function checkAlarms(now) {
  const currentTime = now.toTimeString().slice(0, 5);

  alarms.forEach((alarm) => {
    if (alarm.time !== currentTime || alarm.triggeredOn === currentDateStamp()) {
      return;
    }

    alarm.triggeredOn = currentDateStamp();
    saveAlarms();
    ringingAlarmId = alarm.id;
    renderAlarms();
    startAlarmSound();
    showAlarmNotification(alarm);
    alert(`闹钟提醒：${alarm.label || "到时间了"} (${alarm.time})`);
  });
}

function currentDateStamp() {
  return new Date().toISOString().slice(0, 10);
}

function startAlarmSound() {
  const context = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = context.createOscillator();
  const gainNode = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(880, context.currentTime);
  gainNode.gain.setValueAtTime(0.0001, context.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.15, context.currentTime + 0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.55);

  oscillator.connect(gainNode);
  gainNode.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.6);

  alarmAudio.dataset.contextActive = "true";
  alarmAudio._context = context;
}

function stopAlarmSound() {
  const context = alarmAudio._context;
  if (context && context.state !== "closed") {
    context.close();
  }
}

function showAlarmNotification(alarm) {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  new Notification("网页闹钟提醒", {
    body: `${alarm.label || "到时间了"} (${alarm.time})`
  });
}

async function ensureNotificationPermission() {
  if (!("Notification" in window)) {
    notifyStatus.textContent = "当前浏览器不支持通知";
    return;
  }

  if (Notification.permission === "granted") {
    notifyStatus.textContent = "通知权限已开启";
    return;
  }

  const permission = await Notification.requestPermission();
  notifyStatus.textContent =
    permission === "granted" ? "通知权限已开启" : "通知权限未开启";
}

function buildWeatherUrl(latitude, longitude) {
  return `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`;
}

async function fetchWeatherByCoords(location) {
  weatherStatus.textContent = "正在获取天气...";

  const response = await fetch(buildWeatherUrl(location.latitude, location.longitude));
  if (!response.ok) {
    throw new Error("天气接口请求失败");
  }

  const data = await response.json();
  renderWeather(location.name, data, location.country);
}

function renderWeather(cityName, data, country) {
  const current = data.current;
  const daily = data.daily;
  const summary = weatherCodeMap[current.weather_code] || "天气稳定";

  weatherLocation.textContent = country ? `${cityName}, ${country}` : cityName;
  weatherSummary.textContent = `${summary}，适合安排今天的节奏。`;
  weatherTemp.textContent = `${Math.round(current.temperature_2m)}°`;
  tempMax.textContent = `${Math.round(daily.temperature_2m_max[0])}°`;
  tempMin.textContent = `${Math.round(daily.temperature_2m_min[0])}°`;
  precipitation.textContent = `${daily.precipitation_probability_max[0]}%`;
  windSpeed.textContent = `${Math.round(current.wind_speed_10m)} km/h`;
  weatherStatus.textContent = `天气已更新：${new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`;
}

async function searchCity(city) {
  const encoded = encodeURIComponent(city);
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encoded}&count=1&language=zh&format=json`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("城市查询失败");
  }

  const data = await response.json();
  const result = data.results?.[0];

  if (!result) {
    throw new Error("没有找到这个城市");
  }

  return {
    name: result.name,
    latitude: result.latitude,
    longitude: result.longitude,
    country: result.country_code
  };
}

async function updateWeatherFromGeolocation() {
  if (!navigator.geolocation) {
    weatherStatus.textContent = "浏览器不支持定位，已切换为默认城市。";
    await fetchWeatherByCoords(fallbackCity);
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const location = {
        name: "当前位置",
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      };

      try {
        await fetchWeatherByCoords(location);
      } catch (error) {
        weatherStatus.textContent = `自动定位成功，但天气获取失败：${error.message}`;
      }
    },
    async () => {
      weatherStatus.textContent = "定位失败，已切换到默认城市 Shanghai。";
      try {
        await fetchWeatherByCoords(fallbackCity);
      } catch (error) {
        weatherStatus.textContent = `默认城市天气获取失败：${error.message}`;
      }
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
  );
}

alarmForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const time = document.getElementById("alarmTime").value;
  const label = document.getElementById("alarmLabel").value.trim();

  if (!time) {
    return;
  }

  alarms.push({
    id: crypto.randomUUID(),
    time,
    label,
    triggeredOn: null
  });

  saveAlarms();
  renderAlarms();
  alarmForm.reset();
});

cityForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const city = cityInput.value.trim();

  if (!city) {
    weatherStatus.textContent = "请输入城市名后再查询。";
    return;
  }

  weatherStatus.textContent = `正在查询 ${city}...`;

  try {
    const location = await searchCity(city);
    await fetchWeatherByCoords(location);
  } catch (error) {
    weatherStatus.textContent = error.message;
  }
});

refreshWeatherBtn.addEventListener("click", updateWeatherFromGeolocation);
notifyBtn.addEventListener("click", ensureNotificationPermission);

renderAlarms();
updateClock();
setInterval(updateClock, 1000);
updateWeatherFromGeolocation();
