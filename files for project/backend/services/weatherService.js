const axios = require('axios');
const WeatherData = require('../models/WeatherData');

class WeatherService {
  constructor() {
    this.apiKey = process.env.OPENWEATHER_API_KEY || 'your-openweather-api-key';
    this.baseURL = 'https://api.openweathermap.org/data/2.5';
  }

  async fetchWeatherData(latitude, longitude, district) {
    try {
      // Fetch current weather
      const currentResponse = await axios.get(
        `${this.baseURL}/weather`,
        {
          params: {
            lat: latitude,
            lon: longitude,
            appid: this.apiKey,
            units: 'metric'
          }
        }
      );

      // Fetch forecast
      const forecastResponse = await axios.get(
        `${this.baseURL}/forecast`,
        {
          params: {
            lat: latitude,
            lon: longitude,
            appid: this.apiKey,
            units: 'metric'
          }
        }
      );

      // Process and save weather data
      const weatherData = this.processWeatherData(
        currentResponse.data,
        forecastResponse.data,
        district,
        latitude,
        longitude
      );

      return await this.saveWeatherData(weatherData);
    } catch (error) {
      console.error('Weather API error:', error);
      throw new Error('Failed to fetch weather data');
    }
  }

  processWeatherData(current, forecast, district, latitude, longitude) {
    // Process current weather
    const currentWeather = {
      temperature: Math.round(current.main.temp),
      humidity: current.main.humidity,
      windSpeed: Math.round(current.wind.speed * 3.6), // Convert m/s to km/h
      windDirection: this.getWindDirection(current.wind.deg),
      pressure: current.main.pressure,
      visibility: current.visibility / 1000, // Convert to km
      uvIndex: 0, // Not available in free tier
      cloudCover: current.clouds.all,
      condition: current.weather[0].description,
      icon: current.weather[0].icon
    };

    // Process forecast data (5-day forecast with 3-hour intervals)
    const dailyForecasts = {};
    
    forecast.list.forEach(item => {
      const date = new Date(item.dt * 1000).toDateString();
      
      if (!dailyForecasts[date]) {
        dailyForecasts[date] = {
          date: new Date(item.dt * 1000),
          temps: [],
          humidity: [],
          rainfall: 0,
          windSpeeds: [],
          conditions: [],
          icons: []
        };
      }
      
      dailyForecasts[date].temps.push(item.main.temp);
      dailyForecasts[date].humidity.push(item.main.humidity);
      dailyForecasts[date].windSpeeds.push(item.wind.speed * 3.6);
      dailyForecasts[date].conditions.push(item.weather[0].description);
      dailyForecasts[date].icons.push(item.weather[0].icon);
      
      if (item.rain) {
        dailyForecasts[date].rainfall += item.rain['3h'] || 0;
      }
    });

    // Convert to daily forecasts
    const processedForecast = Object.values(dailyForecasts).map(day => ({
      date: day.date,
      maxTemp: Math.round(Math.max(...day.temps)),
      minTemp: Math.round(Math.min(...day.temps)),
      humidity: Math.round(day.humidity.reduce((a, b) => a + b) / day.humidity.length),
      chanceOfRain: day.rainfall > 0 ? Math.min(100, Math.round(day.rainfall * 20)) : 0,
      rainfall: Math.round(day.rainfall * 10) / 10,
      windSpeed: Math.round(day.windSpeeds.reduce((a, b) => a + b) / day.windSpeeds.length),
      condition: this.getMostFrequent(day.conditions),
      icon: this.getMostFrequent(day.icons)
    })).slice(0, 7); // Limit to 7 days

    return {
      location: {
        district,
        coordinates: {
          latitude,
          longitude
        }
      },
      current: currentWeather,
      forecast: processedForecast,
      lastUpdated: new Date(),
      source: 'OpenWeatherMap'
    };
  }

  async saveWeatherData(weatherData) {
    try {
      // Remove old weather data for this location
      await WeatherData.deleteMany({
        'location.district': weatherData.location.district,
        lastUpdated: { $lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } // Older than 24 hours
      });

      // Save new weather data
      const weather = new WeatherData(weatherData);
      return await weather.save();
    } catch (error) {
      console.error('Weather save error:', error);
      throw error;
    }
  }

  getWindDirection(degrees) {
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 
                       'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return directions[Math.round(degrees / 22.5) % 16];
  }

  getMostFrequent(array) {
    const frequency = {};
    array.forEach(item => {
      frequency[item] = (frequency[item] || 0) + 1;
    });
    
    return Object.keys(frequency).reduce((a, b) => 
      frequency[a] > frequency[b] ? a : b
    );
  }

  // Get default coordinates for Kerala districts
  getDistrictCoordinates(district) {
    const coordinates = {
      'Thiruvananthapuram': { latitude: 8.5241, longitude: 76.9366 },
      'Kollam': { latitude: 8.8932, longitude: 76.6141 },
      'Pathanamthitta': { latitude: 9.2648, longitude: 76.7872 },
      'Alappuzha': { latitude: 9.4981, longitude: 76.3388 },
      'Kottayam': { latitude: 9.5916, longitude: 76.5222 },
      'Idukki': { latitude: 9.8560, longitude: 76.9774 },
      'Ernakulam': { latitude: 9.9312, longitude: 76.2673 },
      'Thrissur': { latitude: 10.5276, longitude: 76.2144 },
      'Palakkad': { latitude: 10.7867, longitude: 76.6548 },
      'Malappuram': { latitude: 11.0410, longitude: 76.0788 },
      'Kozhikode': { latitude: 11.2588, longitude: 75.7804 },
      'Wayanad': { latitude: 11.6054, longitude: 76.0950 },
      'Kannur': { latitude: 11.8745, longitude: 75.3704 },
      'Kasaragod': { latitude: 12.4996, longitude: 74.9869 }
    };

    return coordinates[district] || coordinates['Ernakulam']; // Default to Ernakulam
  }

  // Get crop recommendations based on weather
  async getCropRecommendations(weatherData, soilType, district) {
    const recommendations = [];
    
    const temp = weatherData.current.temperature;
    const humidity = weatherData.current.humidity;
    const season = this.getCurrentSeason();

    // Temperature-based recommendations
    if (temp >= 25 && temp <= 35 && humidity > 60) {
      recommendations.push({
        crop: 'Rice',
        malayalam: 'നെല്ല്',
        reason: 'Ideal temperature and humidity for rice cultivation',
        malayalamReason: 'നെല്ലിന് അനുയോജ്യമായ താപനിലയും ആർദ്രതയും',
        season: season
      });
    }

    if (temp >= 20 && temp <= 30) {
      recommendations.push({
        crop: 'Pepper',
        malayalam: 'കുരുമുളക്',
        reason: 'Good temperature for pepper growing',
        malayalamReason: 'കുരുമുളകിന് നല്ല താപനില',
        season: season
      });
    }

    if (temp >= 15 && temp <= 25 && this.isHillDistrict(district)) {
      recommendations.push({
        crop: 'Cardamom',
        malayalam: 'ഏലക്ക',
        reason: 'Cool temperature suitable for cardamom in hill areas',
        malayalamReason: 'മലമ്പ്രദേശങ്ങളിൽ ഏലക്കയ്ക്ക് അനുയോജ്യമായ തണുത്ത കാലാവസ്ഥ',
        season: season
      });
    }

    // Season-based recommendations
    if (season === 'monsoon') {
      recommendations.push({
        crop: 'Coconut',
        malayalam: 'തേങ്ങ',
        reason: 'Monsoon is good for coconut planting',
        malayalamReason: 'തേങ്ങ നടുന്നതിന് മൺസൂൺ അനുയോജ്യം',
        season: season
      });
    }

    // Soil type considerations
    if (soilType === 'Laterite') {
      recommendations.push({
        crop: 'Cashew',
        malayalam: 'കശുമാവ്',
        reason: 'Laterite soil is ideal for cashew',
        malayalamReason: 'ലാറ്ററൈറ്റ് മണ്ണ് കശുമാവിന് അനുയോജ്യം',
        season: season
      });
    }

    return recommendations.slice(0, 5); // Return top 5 recommendations
  }

  getCurrentSeason() {
    const month = new Date().getMonth() + 1;
    
    if (month >= 6 && month <= 9) {
      return 'monsoon';
    } else if (month >= 10 && month <= 2) {
      return 'post-monsoon';
    } else {
      return 'pre-monsoon';
    }
  }

  isHillDistrict(district) {
    const hillDistricts = ['Idukki', 'Wayanad', 'Palakkad'];
    return hillDistricts.includes(district);
  }

  // Get weather alerts based on conditions
  getWeatherAlerts(weatherData) {
    const alerts = [];
    
    const current = weatherData.current;
    const forecast = weatherData.forecast;

    // High temperature alert
    if (current.temperature > 35) {
      alerts.push({
        type: 'temperature',
        severity: 'high',
        message: {
          english: `High temperature of ${current.temperature}°C detected. Ensure adequate irrigation.`,
          malayalam: `${current.temperature}°C ഉയർന്ന താപനില കണ്ടെത്തി. മതിയായ ജലസേചനം ഉറപ്പാക്കുക.`
        }
      });
    }

    // Heavy rain alert
    const heavyRainDay = forecast.find(day => day.rainfall > 50);
    if (heavyRainDay) {
      alerts.push({
        type: 'rain',
        severity: 'medium',
        message: {
          english: `Heavy rainfall expected on ${heavyRainDay.date.toDateString()}. Prepare drainage systems.`,
          malayalam: `${heavyRainDay.date.toDateString()} ന് കനത്ത മഴ പ്രതീക്ഷിക്കുന്നു. ഡ്രെയിനേജ് സംവിധാനങ്ങൾ തയ്യാറാക്കുക.`
        }
      });
    }

    // High wind alert
    if (current.windSpeed > 25) {
      alerts.push({
        type: 'wind',
        severity: 'medium',
        message: {
          english: `Strong winds of ${current.windSpeed} km/h detected. Secure crops and avoid spraying.`,
          malayalam: `${current.windSpeed} km/h വേഗതയിൽ ശക്തമായ കാറ്റ്. വിളകൾ സുരക്ഷിതമാക്കി സ്പ്രേയിംഗ് ഒഴിവാക്കുക.`
        }
      });
    }

    return alerts;
  }
}

module.exports = new WeatherService();