const express = require('express');
const jwt = require('jsonwebtoken');
const Farmer = require('../models/Farmer');
const auth = require('../middleware/auth');

const router = express.Router();

// Register farmer
router.post('/register', async (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      password,
      location,
      farmDetails,
      preferences
    } = req.body;

    // Check if farmer already exists
    const existingFarmer = await Farmer.findOne({ phone });
    if (existingFarmer) {
      return res.status(400).json({
        success: false,
        message: 'Farmer with this phone number already exists'
      });
    }

    // Create new farmer
    const farmer = new Farmer({
      name,
      phone,
      email,
      password,
      location,
      farmDetails,
      preferences
    });

    await farmer.save();

    // Generate JWT token
    const token = jwt.sign(
      { farmerId: farmer._id },
      process.env.JWT_SECRET || 'kerala_farming_secret',
      { expiresIn: '7d' }
    );

    res.status(201).json({
      success: true,
      message: 'Farmer registered successfully',
      data: {
        farmer: {
          id: farmer._id,
          name: farmer.name,
          phone: farmer.phone,
          location: farmer.location,
          farmDetails: farmer.farmDetails
        },
        token
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Registration failed',
      error: error.message
    });
  }
});

// Login farmer
router.post('/login', async (req, res) => {
  try {
    const { phone, password } = req.body;

    // Find farmer by phone
    const farmer = await Farmer.findOne({ phone });
    if (!farmer) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check password
    const isPasswordValid = await farmer.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Update last login
    farmer.lastLogin = new Date();
    await farmer.save();

    // Generate JWT token
    const token = jwt.sign(
      { farmerId: farmer._id },
      process.env.JWT_SECRET || 'kerala_farming_secret',
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        farmer: {
          id: farmer._id,
          name: farmer.name,
          phone: farmer.phone,
          location: farmer.location,
          farmDetails: farmer.farmDetails,
          preferences: farmer.preferences
        },
        token
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed',
      error: error.message
    });
  }
});

// Get farmer profile
router.get('/profile', auth, async (req, res) => {
  try {
    const farmer = await Farmer.findById(req.farmerId).select('-password');
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    res.json({
      success: true,
      data: { farmer }
    });
  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch profile',
      error: error.message
    });
  }
});

// Update farmer profile
router.put('/profile', auth, async (req, res) => {
  try {
    const updates = req.body;
    
    // Remove sensitive fields that shouldn't be updated directly
    delete updates.password;
    delete updates.phone;
    delete updates._id;

    const farmer = await Farmer.findByIdAndUpdate(
      req.farmerId,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password');

    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: { farmer }
    });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update profile',
      error: error.message
    });
  }
});

// Add crop to farm
router.post('/crops', auth, async (req, res) => {
  try {
    const { name, variety, area, plantingDate, expectedHarvestDate } = req.body;

    const farmer = await Farmer.findById(req.farmerId);
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    const newCrop = {
      name,
      variety,
      area,
      plantingDate,
      expectedHarvestDate,
      status: 'Planted'
    };

    farmer.farmDetails.crops.push(newCrop);
    await farmer.save();

    res.status(201).json({
      success: true,
      message: 'Crop added successfully',
      data: { crop: newCrop }
    });
  } catch (error) {
    console.error('Add crop error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add crop',
      error: error.message
    });
  }
});

// Update crop status
router.put('/crops/:cropId', auth, async (req, res) => {
  try {
    const { cropId } = req.params;
    const { status } = req.body;

    const farmer = await Farmer.findById(req.farmerId);
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    const crop = farmer.farmDetails.crops.id(cropId);
    if (!crop) {
      return res.status(404).json({
        success: false,
        message: 'Crop not found'
      });
    }

    crop.status = status;
    await farmer.save();

    res.json({
      success: true,
      message: 'Crop status updated successfully',
      data: { crop }
    });
  } catch (error) {
    console.error('Update crop error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update crop',
      error: error.message
    });
  }
});

// Get nearby farmers (for community features)
router.get('/nearby', auth, async (req, res) => {
  try {
    const { radius = 50 } = req.query; // radius in km
    
    const farmer = await Farmer.findById(req.farmerId);
    if (!farmer || !farmer.location.coordinates) {
      return res.status(400).json({
        success: false,
        message: 'Location not set for farmer'
      });
    }

    const nearbyFarmers = await Farmer.find({
      _id: { $ne: req.farmerId },
      'location.coordinates': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [
              farmer.location.coordinates.longitude,
              farmer.location.coordinates.latitude
            ]
          },
          $maxDistance: radius * 1000 // Convert km to meters
        }
      }
    }).select('name location.district location.village farmDetails.crops').limit(20);

    res.json({
      success: true,
      data: { nearbyFarmers }
    });
  } catch (error) {
    console.error('Nearby farmers error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch nearby farmers',
      error: error.message
    });
  }
});

module.exports = router;