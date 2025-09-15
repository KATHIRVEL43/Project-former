const cron = require('node-cron');
const WeatherData = require('../models/WeatherData');
const Farmer = require('../models/Farmer');
const weatherService = require('./weatherService');

class AlertService {
  constructor() {
    this.startCronJobs();
  }

  startCronJobs() {
    // Check weather alerts every hour
    cron.schedule('0 * * * *', async () => {
      console.log('Running weather alert check...');
      await this.checkWeatherAlerts();
    });

    // Daily crop advisory at 6 AM
    cron.schedule('0 6 * * *', async () => {
      console.log('Sending daily crop advisories...');
      await this.sendDailyAdvisories();
    });

    // Weekly pest and disease alerts on Monday at 9 AM
    cron.schedule('0 9 * * 1', async () => {
      console.log('Sending weekly pest alerts...');
      await this.sendPestAlerts();
    });
  }

  async checkWeatherAlerts() {
    try {
      const districts = [
        'Thiruvananthapuram', 'Kollam', 'Pathanamthitta', 'Alappuzha', 
        'Kottayam', 'Idukki', 'Ernakulam', 'Thrissur', 'Palakkad', 
        'Malappuram', 'Kozhikode', 'Wayanad', 'Kannur', 'Kasaragod'
      ];

      for (const district of districts) {
        const weatherData = await WeatherData.findOne({
          'location.district': district
        }).sort({ lastUpdated: -1 });

        if (!weatherData) continue;

        const alerts = weatherService.getWeatherAlerts(weatherData);
        
        for (const alert of alerts) {
          await this.createAndSendAlert({
            type: 'weather',
            severity: alert.severity,
            title: {
              english: `Weather Alert - ${district}`,
              malayalam: `കാലാവസ്ഥാ മുന്നറിയിപ്പ് - ${district}`
            },
            message: alert.message,
            targetLocation: {
              districts: [district],
              coordinates: {
                latitude: weatherData.location.coordinates.latitude,
                longitude: weatherData.location.coordinates.longitude,
                radius: 50
              }
            },
            validUntil: new Date(Date.now() + 24 * 60 * 60 * 1000), // Valid for 24 hours
            actionRequired: alert.severity === 'high'
          });
        }
      }
    } catch (error) {
      console.error('Weather alert check error:', error);
    }
  }

  async sendDailyAdvisories() {
    try {
      const farmers = await Farmer.find({
        isActive: true,
        'preferences.notifications.weather': true
      });

      for (const farmer of farmers) {
        const weatherData = await WeatherData.findOne({
          'location.district': farmer.location.district
        }).sort({ lastUpdated: -1 });

        if (!weatherData) continue;

        const recommendations = await weatherService.getCropRecommendations(
          weatherData,
          farmer.farmDetails.soilType,
          farmer.location.district
        );

        if (recommendations.length > 0) {
          const advisory = this.buildDailyAdvisory(farmer, weatherData, recommendations);
          
          await this.createAndSendAlert({
            type: 'general',
            severity: 'low',
            title: {
              english: 'Daily Farm Advisory',
              malayalam: 'ദൈനംദിന കൃഷി ഉപദേശം'
            },
            message: advisory,
            targetLocation: {
              districts: [farmer.location.district]
            },
            validUntil: new Date(Date.now() + 24 * 60 * 60 * 1000),
            actionRequired: false
          });
        }
      }
    } catch (error) {
      console.error('Daily advisory error:', error);
    }
  }

  async sendPestAlerts() {
    try {
      const pestAlerts = [
        {
          crop: 'Rice',
          pest: 'Brown Planthopper',
          malayalamCrop: 'നെല്ല്',
          malayalamPest: 'തവിട്ട് ചാടൻ പുഴു',
          season: 'monsoon',
          districts: ['Alappuzha', 'Kottayam', 'Thrissur'],
          message: {
            english: 'Brown Planthopper outbreak reported in rice fields. Monitor your crops closely and apply recommended pesticides.',
            malayalam: 'നെൽകൃഷിയിൽ തവിട്ട് ചാടൻ പുഴുവിന്റെ വ്യാപനം റിപ്പോർട്ട് ചെയ്യപ്പെട്ടിട്ടുണ്ട്. നിങ്ങളുടെ വിളകൾ സൂക്ഷ്മമായി നിരീക്ഷിക്കുകയും ശുപാർശ ചെയ്യുന്ന കീടനാശിനികൾ പ്രയോഗിക്കുകയും ചെയ്യുക.'
          }
        },
        {
          crop: 'Coconut',
          pest: 'Red Palm Weevil',
          malayalamCrop: 'തേങ്ങ',
          malayalamPest: 'ചുവന്ന പാം കുത്തൻ പുഴു',
          season: 'all',
          districts: ['Kollam', 'Thiruvananthapuram', 'Ernakulam'],
          message: {
            english: 'Red Palm Weevil activity detected in coconut plantations. Inspect palm trees for entry holes and take immediate action.',
            malayalam: 'തേങ്ങാത്തോട്ടങ്ങളിൽ ചുവന്ന പാം കുത്തൻ പുഴുവിന്റെ പ്രവർത്തനം കണ്ടെത്തി. പനകളിൽ കുഴികൾ ഉണ്ടോ എന്ന് പരിശോധിച്ച് ഉടനടി നടപടി സ്വീകരിക്കുക.'
          }
        }
      ];

      for (const alert of pestAlerts) {
        await this.createAndSendAlert({
          type: 'pest',
          severity: 'medium',
          title: {
            english: `Pest Alert: ${alert.pest} in ${alert.crop}`,
            malayalam: `കീട മുന്നറിയിപ്പ്: ${alert.malayalamCrop}യിൽ ${alert.malayalamPest}`
          },
          message: alert.message,
          targetLocation: {
            districts: alert.districts
          },
          targetCrops: [alert.crop.toLowerCase()],
          validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Valid for 7 days
          actionRequired: true,
          recommendations: [
            {
              english: `Monitor ${alert.crop.toLowerCase()} crops regularly for signs of ${alert.pest.toLowerCase()}`,
              malayalam: `${alert.malayalamPest} ന്റെ ലക്ഷണങ്ങൾക്കായി ${alert.malayalamCrop} വിളകൾ പതിവായി നിരീക്ഷിക്കുക`
            },
            {
              english: 'Contact local agriculture officer for recommended treatment',
              malayalam: 'ശുപാർശ ചെയ്യുന്ന ചികിത്സയ്ക്കായി പ്രാദേശിക കൃഷി ഉദ്യോഗസ്ഥനെ ബന്ധപ്പെടുക'
            }
          ]
        });
      }
    } catch (error) {
      console.error('Pest alert error:', error);
    }
  }

  buildDailyAdvisory(farmer, weatherData, recommendations) {
    const current = weatherData.current;
    const forecast = weatherData.forecast[0];
    
    const englishAdvisory = `Good morning ${farmer.name}! 

Today's Weather:
- Temperature: ${current.temperature}°C
- Humidity: ${current.humidity}%
- Condition: ${current.condition}

Tomorrow's Forecast:
- Max: ${forecast.maxTemp}°C, Min: ${forecast.minTemp}°C
- Rain Chance: ${forecast.chanceOfRain}%

Recommended Actions:
${recommendations.slice(0, 3).map(r => `• ${r.reason}`).join('\n')}

Have a productive farming day!`;

    const malayalamAdvisory = `സുപ്രഭാതം ${farmer.name}!

ഇന്നത്തെ കാലാവസ്ഥ:
- താപനില: ${current.temperature}°C
- ആർദ്രത: ${current.humidity}%
- അവസ്ഥ: ${current.condition}

നാളത്തെ പ്രവചനം:
- ഏറ്റവും കൂടിയത്: ${forecast.maxTemp}°C, കുറഞ്ഞത്: ${forecast.minTemp}°C
- മഴയുടെ സാധ്യത: ${forecast.chanceOfRain}%

ശുപാർശിത പ്രവർത്തനങ്ങൾ:
${recommendations.slice(0, 3).map(r => `• ${r.malayalamReason}`).join('\n')}

ഉത്പാദനക്ഷമമായ കൃഷിദിനം ആശംസിക്കുന്നു!`;

    return {
      english: englishAdvisory,
      malayalam: malayalamAdvisory
    };
  }

  async createAndSendAlert(alertData) {
    try {
      // Import Alert model (we need to define it in routes/alerts.js)
      const mongoose = require('mongoose');
      const Alert = mongoose.model('Alert');
      
      // Check if similar alert already exists in last 24 hours
      const existingAlert = await Alert.findOne({
        type: alertData.type,
        'targetLocation.districts': { $in: alertData.targetLocation.districts },
        createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      });

      if (existingAlert) {
        console.log('Similar alert already exists, skipping...');
        return;
      }

      // Create new alert
      const alert = new Alert(alertData);
      await alert.save();

      // Find target farmers
      let farmersQuery = {
        isActive: true
      };

      if (alertData.targetLocation.districts.length > 0) {
        farmersQuery['location.district'] = { $in: alertData.targetLocation.districts };
      }

      if (alertData.targetCrops && alertData.targetCrops.length > 0) {
        farmersQuery['farmDetails.crops.name'] = { 
          $in: alertData.targetCrops.map(crop => new RegExp(crop, 'i'))
        };
      }

      const targetFarmers = await Farmer.find(farmersQuery);

      // Add farmers to alert's sentTo list
      alert.sentTo = targetFarmers.map(farmer => ({
        farmerId: farmer._id,
        sentAt: new Date(),
        isRead: false
      }));

      await alert.save();

      console.log(`Alert sent to ${targetFarmers.length} farmers`);
      return alert;
    } catch (error) {
      console.error('Create alert error:', error);
    }
  }

  // Manual alert sending method
  async sendCustomAlert(alertData, targetFarmerIds = []) {
    try {
      const alert = await this.createAndSendAlert(alertData);
      
      if (targetFarmerIds.length > 0) {
        // Override with specific farmers
        alert.sentTo = targetFarmerIds.map(farmerId => ({
          farmerId,
          sentAt: new Date(),
          isRead: false
        }));
        await alert.save();
      }

      return alert;
    } catch (error) {
      console.error('Custom alert error:', error);
      throw error;
    }
  }

  // Market price alerts
  async checkMarketPrices() {
    try {
      // This would integrate with market price APIs
      // For now, it's a placeholder for future implementation
      
      const marketAlerts = [
        {
          crop: 'Rice',
          malayalam: 'നെല്ല്',
          priceChange: '+15%',
          currentPrice: '₹2,850/quintal',
          message: {
            english: 'Rice prices have increased by 15% this week. Good time to sell if you have stock.',
            malayalam: 'ഈ ആഴ്ച നെല്ലിന്റെ വില 15% വർദ്ധിച്ചു. സ്റ്റോക്ക് ഉണ്ടെങ്കിൽ വിൽക്കാൻ നല്ല സമയം.'
          }
        }
      ];

      // Implementation for market alerts would go here
      console.log('Market price check completed');
    } catch (error) {
      console.error('Market price check error:', error);
    }
  }
}

// Start the alert service
const alertService = new AlertService();

module.exports = alertService;