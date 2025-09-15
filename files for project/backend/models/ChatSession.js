const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  sender: {
    type: String,
    enum: ['farmer', 'assistant'],
    required: true
  },
  content: {
    text: String,
    audio: {
      url: String,
      duration: Number
    },
    type: {
      type: String,
      enum: ['text', 'audio'],
      default: 'text'
    }
  },
  language: {
    type: String,
    enum: ['malayalam', 'english'],
    default: 'malayalam'
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  isRead: {
    type: Boolean,
    default: false
  }
});

const chatSessionSchema = new mongoose.Schema({
  farmerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Farmer',
    required: true
  },
  sessionId: {
    type: String,
    required: true,
    unique: true
  },
  title: {
    type: String,
    default: 'Farming Assistant Chat'
  },
  messages: [messageSchema],
  context: {
    currentTopic: String,
    lastWeatherUpdate: Date,
    cropContext: [{
      cropName: String,
      stage: String,
      issues: [String]
    }],
    locationContext: {
      weather: Object,
      soilConditions: Object,
      seasonalInfo: Object
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastActivity: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for efficient queries
chatSessionSchema.index({ farmerId: 1, lastActivity: -1 });
chatSessionSchema.index({ sessionId: 1 });

// Update last activity on new messages
chatSessionSchema.pre('save', function(next) {
  if (this.isModified('messages')) {
    this.lastActivity = new Date();
  }
  next();
});

// Get recent messages
chatSessionSchema.methods.getRecentMessages = function(limit = 10) {
  return this.messages.slice(-limit);
};

// Add message method
chatSessionSchema.methods.addMessage = function(sender, content, language = 'malayalam') {
  this.messages.push({
    sender,
    content,
    language,
    timestamp: new Date()
  });
  this.lastActivity = new Date();
};

// Get unread messages count
chatSessionSchema.methods.getUnreadCount = function() {
  return this.messages.filter(msg => !msg.isRead && msg.sender === 'assistant').length;
};

module.exports = mongoose.model('ChatSession', chatSessionSchema);