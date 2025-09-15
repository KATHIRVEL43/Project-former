const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const farmerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    unique: true,
    match: [/^[6-9]\d{9}$/, 'Please enter a valid Indian phone number']
  },
  email: {
    type: String,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters long']
  },
  location: {
    district: {
      type: String,
      required: [true, 'District is required'],
      enum: [
        'Thiruvananthapuram', 'Kollam', 'Pathanamthitta', 'Alappuzha', 
        'Kottayam', 'Idukki', 'Ernakulam', 'Thrissur', 'Palakkad', 
        'Malappuram', 'Kozhikode', 'Wayanad', 'Kannur', 'Kasaragod'
      ]
    },
    taluk: {
      type: String,
      required: [true, 'Taluk is required']
    },
    village: {
      type: String,
      required: [true, 'Village is required']
    },
    coordinates: {
      latitude: {
        type: Number,
        min: [8, 'Invalid latitude for Kerala'],
        max: [13, 'Invalid latitude for Kerala']
      },
      longitude: {
        type: Number,
        min: [74, 'Invalid longitude for Kerala'],
        max: [78, 'Invalid longitude for Kerala']
      }
    }
  },
  farmDetails: {
    totalLandSize: {
      type: Number,
      required: [true, 'Total land size is required'],
      min: [0.1, 'Land size must be at least 0.1 acres']
    },
    landUnit: {
      type: String,
      enum: ['acres', 'hectares', 'cents'],
      default: 'acres'
    },
    soilType: {
      type: String,
      enum: ['Red soil', 'Black soil', 'Laterite', 'Alluvial', 'Sandy', 'Clay', 'Loamy'],
      required: [true, 'Soil type is required']
    },
    irrigationType: {
      type: String,
      enum: ['Rain-fed', 'Drip irrigation', 'Sprinkler', 'Canal irrigation', 'Bore well', 'Open well'],
      required: [true, 'Irrigation type is required']
    },
    crops: [{
      name: {
        type: String,
        required: true
      },
      variety: String,
      area: {
        type: Number,
        required: true
      },
      plantingDate: Date,
      expectedHarvestDate: Date,
      status: {
        type: String,
        enum: ['Planted', 'Growing', 'Flowering', 'Fruiting', 'Ready to harvest', 'Harvested'],
        default: 'Planted'
      }
    }]
  },
  preferences: {
    language: {
      type: String,
      enum: ['malayalam', 'english'],
      default: 'malayalam'
    },
    notifications: {
      weather: { type: Boolean, default: true },
      pests: { type: Boolean, default: true },
      diseases: { type: Boolean, default: true },
      market: { type: Boolean, default: true }
    },
    communicationMethod: {
      type: String,
      enum: ['sms', 'voice', 'app'],
      default: 'app'
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for geospatial queries
farmerSchema.index({ 'location.coordinates': '2dsphere' });

// Hash password before saving
farmerSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Compare password method
farmerSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Calculate total crop area
farmerSchema.methods.getTotalCropArea = function() {
  return this.farmDetails.crops.reduce((total, crop) => total + crop.area, 0);
};

// Get current season crops
farmerSchema.methods.getCurrentSeasonCrops = function() {
  const now = new Date();
  return this.farmDetails.crops.filter(crop => {
    const plantingDate = new Date(crop.plantingDate);
    const harvestDate = new Date(crop.expectedHarvestDate);
    return plantingDate <= now && now <= harvestDate;
  });
};

module.exports = mongoose.model('Farmer', farmerSchema);