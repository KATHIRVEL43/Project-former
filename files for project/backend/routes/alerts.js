const express = require('express');
const mongoose = require('mongoose');
const Farmer = require('../models/Farmer');
const auth = require('../middleware/auth');

const router = express.Router();

// Alert schema
const alertSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['weather', 'pest', 'disease', 'market', 'general'],
    required: true
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    required: true
  },
  title: {
    english: { type: String, required: true },
    malayalam: { type: String, required: true }
  },
  message: {
    english: { type: String, required: true },
    malayalam: { type: String, required: true }
  },
  targetLocation: {
    districts: [String],
    coordinates: {
      latitude: Number,
      longitude: Number,
      radius: Number // in kilometers
    }
  },
  targetCrops: [String],
  validUntil: {
    type: Date,
    required: true
  },
  actionRequired: {
    type: Boolean,
    default: false
  },
  recommendations: [{
    english: String,
    malayalam: String
  }],
  source: {
    type: String,
    default: 'System'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  sentTo: [{
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Farmer'
    },
    sentAt: {
      type: Date,
      default: Date.now
    },
    isRead: {
      type: Boolean,
      default: false
    },
    readAt: Date
  }]
}, {
  timestamps: true
});

const Alert = mongoose.model('Alert', alertSchema);

// Get active alerts for farmer
router.get('/', auth, async (req, res) => {
  try {
    const { type, severity, unreadOnly } = req.query;
    const farmer = await Farmer.findById(req.farmerId);
    
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    // Build query
    const query = {
      isActive: true,
      validUntil: { $gt: new Date() },
      $or: [
        { 'targetLocation.districts': farmer.location.district },
        { 'targetLocation.districts': { $size: 0 } }, // Global alerts
        {
          'targetLocation.coordinates': {
            $near: {
              $geometry: {
                type: 'Point',
                coordinates: [
                  farmer.location.coordinates.longitude,
                  farmer.location.coordinates.latitude
                ]
              },
              $maxDistance: 50000 // 50km radius
            }
          }
        }
      ]
    };

    // Apply filters
    if (type) query.type = type;
    if (severity) query.severity = severity;

    const alerts = await Alert.find(query).sort({ createdAt: -1 });

    // Filter by read status if requested
    let filteredAlerts = alerts;
    if (unreadOnly === 'true') {
      filteredAlerts = alerts.filter(alert => {
        const sentToFarmer = alert.sentTo.find(s => s.farmerId.toString() === req.farmerId);
        return !sentToFarmer || !sentToFarmer.isRead;
      });
    }

    // Add read status to each alert
    const alertsWithStatus = filteredAlerts.map(alert => {
      const sentToFarmer = alert.sentTo.find(s => s.farmerId.toString() === req.farmerId);
      return {
        ...alert.toObject(),
        isRead: sentToFarmer ? sentToFarmer.isRead : false,
        readAt: sentToFarmer ? sentToFarmer.readAt : null
      };
    });

    res.json({
      success: true,
      data: {
        alerts: alertsWithStatus,
        totalCount: alerts.length,
        unreadCount: alerts.filter(alert => {
          const sentToFarmer = alert.sentTo.find(s => s.farmerId.toString() === req.farmerId);
          return !sentToFarmer || !sentToFarmer.isRead;
        }).length
      }
    });
  } catch (error) {
    console.error('Get alerts error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch alerts',
      error: error.message
    });
  }
});

// Mark alert as read
router.post('/:alertId/read', auth, async (req, res) => {
  try {
    const { alertId } = req.params;
    
    const alert = await Alert.findById(alertId);
    if (!alert) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found'
      });
    }

    // Check if farmer is in sentTo list
    const sentToIndex = alert.sentTo.findIndex(s => s.farmerId.toString() === req.farmerId);
    
    if (sentToIndex === -1) {
      // Add farmer to sentTo list
      alert.sentTo.push({
        farmerId: req.farmerId,
        sentAt: new Date(),
        isRead: true,
        readAt: new Date()
      });
    } else {
      // Update existing entry
      alert.sentTo[sentToIndex].isRead = true;
      alert.sentTo[sentToIndex].readAt = new Date();
    }

    await alert.save();

    res.json({
      success: true,
      message: 'Alert marked as read'
    });
  } catch (error) {
    console.error('Mark alert read error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to mark alert as read',
      error: error.message
    });
  }
});

// Get alert statistics
router.get('/stats', auth, async (req, res) => {
  try {
    const farmer = await Farmer.findById(req.farmerId);
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Get alerts for the farmer's location
    const alertsQuery = {
      isActive: true,
      createdAt: { $gte: thirtyDaysAgo },
      $or: [
        { 'targetLocation.districts': farmer.location.district },
        { 'targetLocation.districts': { $size: 0 } }
      ]
    };

    const alerts = await Alert.find(alertsQuery);

    const stats = {
      total: alerts.length,
      byType: {
        weather: alerts.filter(a => a.type === 'weather').length,
        pest: alerts.filter(a => a.type === 'pest').length,
        disease: alerts.filter(a => a.type === 'disease').length,
        market: alerts.filter(a => a.type === 'market').length,
        general: alerts.filter(a => a.type === 'general').length
      },
      bySeverity: {
        low: alerts.filter(a => a.severity === 'low').length,
        medium: alerts.filter(a => a.severity === 'medium').length,
        high: alerts.filter(a => a.severity === 'high').length,
        critical: alerts.filter(a => a.severity === 'critical').length
      },
      unread: alerts.filter(alert => {
        const sentToFarmer = alert.sentTo.find(s => s.farmerId.toString() === req.farmerId);
        return !sentToFarmer || !sentToFarmer.isRead;
      }).length
    };

    res.json({
      success: true,
      data: {
        stats,
        period: '30 days',
        location: farmer.location.district
      }
    });
  } catch (error) {
    console.error('Alert stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch alert statistics',
      error: error.message
    });
  }
});

// Create alert (admin function - would typically require admin auth)
router.post('/', auth, async (req, res) => {
  try {
    const {
      type,
      severity,
      title,
      message,
      targetLocation,
      targetCrops,
      validUntil,
      actionRequired,
      recommendations
    } = req.body;

    const alert = new Alert({
      type,
      severity,
      title,
      message,
      targetLocation,
      targetCrops,
      validUntil,
      actionRequired,
      recommendations,
      source: 'Manual'
    });

    await alert.save();

    // Find farmers to notify
    let farmersQuery = {};
    
    if (targetLocation.districts && targetLocation.districts.length > 0) {
      farmersQuery['location.district'] = { $in: targetLocation.districts };
    }

    if (targetCrops && targetCrops.length > 0) {
      farmersQuery['farmDetails.crops.name'] = { $in: targetCrops };
    }

    const targetFarmers = await Farmer.find(farmersQuery).select('_id');
    
    // Add farmers to sentTo list
    alert.sentTo = targetFarmers.map(farmer => ({
      farmerId: farmer._id,
      sentAt: new Date(),
      isRead: false
    }));

    await alert.save();

    res.status(201).json({
      success: true,
      message: 'Alert created successfully',
      data: {
        alert,
        targetedFarmers: targetFarmers.length
      }
    });
  } catch (error) {
    console.error('Create alert error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create alert',
      error: error.message
    });
  }
});

// Delete alert
router.delete('/:alertId', auth, async (req, res) => {
  try {
    const { alertId } = req.params;
    
    const alert = await Alert.findByIdAndUpdate(
      alertId,
      { isActive: false },
      { new: true }
    );

    if (!alert) {
      return res.status(404).json({
        success: false,
        message: 'Alert not found'
      });
    }

    res.json({
      success: true,
      message: 'Alert deactivated successfully'
    });
  } catch (error) {
    console.error('Delete alert error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to deactivate alert',
      error: error.message
    });
  }
});

module.exports = router;