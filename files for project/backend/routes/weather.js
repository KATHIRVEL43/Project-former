const express = require('express');
const WeatherData = require('../models/WeatherData');
const Farmer = require('../models/Farmer');
const auth = require('../middleware/auth');
const weatherService = require('../services/weatherService');

const router = express.Router();

// Get current weather for farmer's location
router.get('/current', auth, async (req, res) => {
  try {
    const farmer = await Farmer.findById(req.farmerId);
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    // Check for cached weather data
    let weatherData = await WeatherData.findOne({
      'location.district': farmer.location.district
    }).sort({ lastUpdated: -1 });

    // If no data or data is stale, fetch new data
    if (!weatherData || weatherData.isStale()) {
      try {
        const newWeatherData = await weatherService.fetchWeatherData(
          farmer.location.coordinates.latitude,
          farmer.location.coordinates.longitude,
          farmer.location.district
        );
        weatherData = newWeatherData;
      } catch (error) {
        console.error('Weather API error:', error);
        // Return cached data if API fails
        if (weatherData) {
          return res.json({
            success: true,
            data: { weather: weatherData },
            note: 'Showing cached weather data due to API unavailability'
          });
        }
        throw error;
      }
    }

    // Get farming recommendations
    const recommendations = weatherData.getFarmingRecommendations();

    res.json({
      success: true,
      data: {
        weather: weatherData,
        recommendations
      }
    });
  } catch (error) {
    console.error('Current weather error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch current weather',
      error: error.message
    });
  }
});

// Get weather forecast for farmer's location
router.get('/forecast', auth, async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const farmer = await Farmer.findById(req.farmerId);
    
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    // Get weather data
    let weatherData = await WeatherData.findOne({
      'location.district': farmer.location.district
    }).sort({ lastUpdated: -1 });

    if (!weatherData || weatherData.isStale()) {
      weatherData = await weatherService.fetchWeatherData(
        farmer.location.coordinates.latitude,
        farmer.location.coordinates.longitude,
        farmer.location.district
      );
    }

    // Filter forecast for requested days
    const forecast = weatherData.forecast.slice(0, parseInt(days));

    res.json({
      success: true,
      data: {
        location: weatherData.location,
        forecast,
        lastUpdated: weatherData.lastUpdated
      }
    });
  } catch (error) {
    console.error('Weather forecast error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch weather forecast',
      error: error.message
    });
  }
});

// Get weather for specific district
router.get('/district/:district', auth, async (req, res) => {
  try {
    const { district } = req.params;
    
    // Validate district
    const validDistricts = [
      'Thiruvananthapuram', 'Kollam', 'Pathanamthitta', 'Alappuzha', 
      'Kottayam', 'Idukki', 'Ernakulam', 'Thrissur', 'Palakkad', 
      'Malappuram', 'Kozhikode', 'Wayanad', 'Kannur', 'Kasaragod'
    ];

    if (!validDistricts.includes(district)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid district name'
      });
    }

    let weatherData = await WeatherData.findOne({
      'location.district': district
    }).sort({ lastUpdated: -1 });

    if (!weatherData || weatherData.isStale()) {
      // Use default coordinates for the district
      const districtCoordinates = weatherService.getDistrictCoordinates(district);
      weatherData = await weatherService.fetchWeatherData(
        districtCoordinates.latitude,
        districtCoordinates.longitude,
        district
      );
    }

    const recommendations = weatherData.getFarmingRecommendations();

    res.json({
      success: true,
      data: {
        weather: weatherData,
        recommendations
      }
    });
  } catch (error) {
    console.error('District weather error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch district weather',
      error: error.message
    });
  }
});

// Get weather history for analytics
router.get('/history', auth, async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const farmer = await Farmer.findById(req.farmerId);
    
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const weatherHistory = await WeatherData.find({
      'location.district': farmer.location.district,
      createdAt: { $gte: startDate }
    })
    .select('current.temperature current.humidity current.condition forecast createdAt')
    .sort({ createdAt: -1 })
    .limit(parseInt(days));

    res.json({
      success: true,
      data: {
        history: weatherHistory,
        period: `${days} days`,
        district: farmer.location.district
      }
    });
  } catch (error) {
    console.error('Weather history error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch weather history',
      error: error.message
    });
  }
});

// Get weather-based crop recommendations
router.get('/crop-recommendations', auth, async (req, res) => {
  try {
    const farmer = await Farmer.findById(req.farmerId);
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    const weatherData = await WeatherData.findOne({
      'location.district': farmer.location.district
    }).sort({ lastUpdated: -1 });

    if (!weatherData) {
      return res.status(404).json({
        success: false,
        message: 'Weather data not available'
      });
    }

    const cropRecommendations = await weatherService.getCropRecommendations(
      weatherData,
      farmer.farmDetails.soilType,
      farmer.location.district
    );

    res.json({
      success: true,
      data: {
        recommendations: cropRecommendations,
        weatherContext: {
          temperature: weatherData.current.temperature,
          humidity: weatherData.current.humidity,
          condition: weatherData.current.condition
        },
        location: farmer.location.district
      }
    });
  } catch (error) {
    console.error('Crop recommendations error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch crop recommendations',
      error: error.message
    });
  }
});

// Manual weather data refresh
router.post('/refresh', auth, async (req, res) => {
  try {
    const farmer = await Farmer.findById(req.farmerId);
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    // Force fetch new weather data
    const weatherData = await weatherService.fetchWeatherData(
      farmer.location.coordinates.latitude,
      farmer.location.coordinates.longitude,
      farmer.location.district
    );

    res.json({
      success: true,
      message: 'Weather data refreshed successfully',
      data: { weather: weatherData }
    });
  } catch (error) {
    console.error('Weather refresh error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to refresh weather data',
      error: error.message
    });
  }
});

module.exports = router;