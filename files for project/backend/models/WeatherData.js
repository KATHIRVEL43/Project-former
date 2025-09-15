const mongoose = require('mongoose');

const weatherDataSchema = new mongoose.Schema({
  location: {
    district: {
      type: String,
      required: true
    },
    coordinates: {
      latitude: {
        type: Number,
        required: true
      },
      longitude: {
        type: Number,
        required: true
      }
    }
  },
  current: {
    temperature: {
      type: Number,
      required: true
    },
    humidity: {
      type: Number,
      required: true
    },
    windSpeed: {
      type: Number,
      required: true
    },
    windDirection: {
      type: String,
      required: true
    },
    pressure: {
      type: Number,
      required: true
    },
    visibility: {
      type: Number,
      required: true
    },
    uvIndex: {
      type: Number,
      required: true
    },
    cloudCover: {
      type: Number,
      required: true
    },
    condition: {
      type: String,
      required: true
    },
    icon: {
      type: String,
      required: true
    }
  },
  forecast: [{
    date: {
      type: Date,
      required: true
    },
    maxTemp: {
      type: Number,
      required: true
    },
    minTemp: {
      type: Number,
      required: true
    },
    humidity: {
      type: Number,
      required: true
    },
    chanceOfRain: {
      type: Number,
      required: true
    },
    rainfall: {
      type: Number,
      default: 0
    },
    windSpeed: {
      type: Number,
      required: true
    },
    condition: {
      type: String,
      required: true
    },
    icon: {
      type: String,
      required: true
    }
  }],
  lastUpdated: {
    type: Date,
    default: Date.now
  },
  source: {
    type: String,
    default: 'OpenWeatherMap'
  }
}, {
  timestamps: true
});

// Index for location-based queries
weatherDataSchema.index({ 'location.district': 1, lastUpdated: -1 });
weatherDataSchema.index({ 'location.coordinates': '2dsphere' });

// Method to check if data is stale (older than 1 hour)
weatherDataSchema.methods.isStale = function() {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  return this.lastUpdated < oneHourAgo;
};

// Method to get farming recommendations based on weather
weatherDataSchema.methods.getFarmingRecommendations = function() {
  const recommendations = [];
  const current = this.current;
  const forecast = this.forecast;

  // Temperature-based recommendations
  if (current.temperature > 35) {
    recommendations.push({
      type: 'warning',
      message: 'High temperature detected. Ensure adequate irrigation and shade for sensitive crops.',
      malayalam: 'ഉയർന്ന താപനില കണ്ടെത്തി. സെൻസിറ്റീവ് വിളകൾക്ക് മതിയായ ജലസേചനവും തണലും ഉറപ്പാക്കുക.'
    });
  }

  if (current.temperature < 15) {
    recommendations.push({
      type: 'warning',
      message: 'Low temperature detected. Protect sensitive plants from cold stress.',
      malayalam: 'താഴ്ന്ന താപനില കണ്ടെത്തി. തണുപ്പ് സമ്മർദ്ദത്തിൽ നിന്ന് സെൻസിറ്റീവ് സസ്യങ്ങളെ സംരക്ഷിക്കുക.'
    });
  }

  // Humidity-based recommendations
  if (current.humidity > 85) {
    recommendations.push({
      type: 'alert',
      message: 'High humidity may promote fungal diseases. Monitor crops closely.',
      malayalam: 'ഉയർന്ന ആർദ്രത ഫംഗസ് രോഗങ്ങളെ പ്രോത്സാഹിപ്പിക്കും. വിളകൾ സൂക്ഷ്മമായി നിരീക്ഷിക്കുക.'
    });
  }

  // Rain forecast recommendations
  const nextRain = forecast.find(day => day.chanceOfRain > 70);
  if (nextRain) {
    recommendations.push({
      type: 'info',
      message: `Rain expected. Postpone spraying activities and ensure proper drainage.`,
      malayalam: 'മഴ പ്രതീക്ഷിക്കുന്നു. സ്പ്രേയിംഗ് പ്രവർത്തനങ്ങൾ മാറ്റിവയ്ക്കുകയും ശരിയായ ഡ്രെയിനേജ് ഉറപ്പാക്കുകയും ചെയ്യുക.'
    });
  }

  // Wind speed recommendations
  if (current.windSpeed > 15) {
    recommendations.push({
      type: 'warning',
      message: 'Strong winds detected. Avoid pesticide application and secure tall crops.',
      malayalam: 'ശക്തമായ കാറ്റ് കണ്ടെത്തി. കീടനാശിനി പ്രയോഗം ഒഴിവാക്കുകയും ഉയരമുള്ള വിളകൾ സുരക്ഷിതമാക്കുകയും ചെയ്യുക.'
    });
  }

  return recommendations;
};

module.exports = mongoose.model('WeatherData', weatherDataSchema);