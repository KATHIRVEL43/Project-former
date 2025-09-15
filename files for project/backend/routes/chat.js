const express = require('express');
const ChatSession = require('../models/ChatSession');
const Farmer = require('../models/Farmer');
const WeatherData = require('../models/WeatherData');
const auth = require('../middleware/auth');
const aiService = require('../services/aiService');
const multer = require('multer');
const path = require('path');

const router = express.Router();

// Configure multer for audio uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/audio/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'audio-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files are allowed'), false);
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

// Create or get chat session
router.post('/session', auth, async (req, res) => {
  try {
    const farmer = await Farmer.findById(req.farmerId);
    if (!farmer) {
      return res.status(404).json({
        success: false,
        message: 'Farmer not found'
      });
    }

    // Check for existing active session
    let session = await ChatSession.findOne({
      farmerId: req.farmerId,
      isActive: true
    });

    if (!session) {
      // Create new session
      const sessionId = `session_${req.farmerId}_${Date.now()}`;
      session = new ChatSession({
        farmerId: req.farmerId,
        sessionId,
        title: 'Kerala Farming Assistant',
        context: {
          locationContext: {
            district: farmer.location.district,
            coordinates: farmer.location.coordinates
          }
        }
      });

      // Add welcome message
      session.addMessage('assistant', {
        text: farmer.preferences.language === 'malayalam' 
          ? 'നമസ്കാരം! കേരളത്തിലെ കൃഷി സഹായകനിലേക്ക് സ്വാഗതം. ഞാൻ നിങ്ങളെ എങ്ങനെ സഹായിക്കാം?'
          : 'Hello! Welcome to Kerala Farming Assistant. How can I help you today?',
        type: 'text'
      }, farmer.preferences.language);

      await session.save();
    }

    res.json({
      success: true,
      data: { session }
    });
  } catch (error) {
    console.error('Session creation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create session',
      error: error.message
    });
  }
});

// Send text message
router.post('/message', auth, async (req, res) => {
  try {
    const { sessionId, message, language = 'malayalam' } = req.body;

    const session = await ChatSession.findOne({
      sessionId,
      farmerId: req.farmerId
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Chat session not found'
      });
    }

    // Add user message
    session.addMessage('farmer', {
      text: message,
      type: 'text'
    }, language);

    // Get farmer context
    const farmer = await Farmer.findById(req.farmerId);
    const weatherData = await WeatherData.findOne({
      'location.district': farmer.location.district
    }).sort({ lastUpdated: -1 });

    // Generate AI response
    const aiResponse = await aiService.generateResponse({
      message,
      language,
      farmer,
      weatherData,
      chatHistory: session.getRecentMessages(5),
      context: session.context
    });

    // Add AI response
    session.addMessage('assistant', {
      text: aiResponse.text,
      type: 'text'
    }, language);

    // Update context if needed
    if (aiResponse.context) {
      session.context = { ...session.context, ...aiResponse.context };
    }

    await session.save();

    res.json({
      success: true,
      data: {
        response: aiResponse.text,
        sessionId: session.sessionId
      }
    });
  } catch (error) {
    console.error('Message processing error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process message',
      error: error.message
    });
  }
});

// Send voice message
router.post('/voice', auth, upload.single('audio'), async (req, res) => {
  try {
    const { sessionId, language = 'malayalam' } = req.body;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Audio file is required'
      });
    }

    const session = await ChatSession.findOne({
      sessionId,
      farmerId: req.farmerId
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Chat session not found'
      });
    }

    // Convert speech to text
    const transcription = await aiService.speechToText(req.file.path, language);

    // Add user voice message
    session.addMessage('farmer', {
      text: transcription,
      audio: {
        url: `/uploads/audio/${req.file.filename}`,
        duration: 0 // You can add audio duration detection here
      },
      type: 'audio'
    }, language);

    // Get farmer context
    const farmer = await Farmer.findById(req.farmerId);
    const weatherData = await WeatherData.findOne({
      'location.district': farmer.location.district
    }).sort({ lastUpdated: -1 });

    // Generate AI response
    const aiResponse = await aiService.generateResponse({
      message: transcription,
      language,
      farmer,
      weatherData,
      chatHistory: session.getRecentMessages(5),
      context: session.context
    });

    // Convert response to speech
    const audioResponse = await aiService.textToSpeech(aiResponse.text, language);

    // Add AI response
    session.addMessage('assistant', {
      text: aiResponse.text,
      audio: {
        url: audioResponse.url,
        duration: audioResponse.duration
      },
      type: 'audio'
    }, language);

    // Update context if needed
    if (aiResponse.context) {
      session.context = { ...session.context, ...aiResponse.context };
    }

    await session.save();

    res.json({
      success: true,
      data: {
        transcription,
        response: aiResponse.text,
        audioResponse: audioResponse.url,
        sessionId: session.sessionId
      }
    });
  } catch (error) {
    console.error('Voice processing error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process voice message',
      error: error.message
    });
  }
});

// Get chat history
router.get('/history/:sessionId', auth, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { page = 1, limit = 50 } = req.query;

    const session = await ChatSession.findOne({
      sessionId,
      farmerId: req.farmerId
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Chat session not found'
      });
    }

    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    const messages = session.messages.slice(-endIndex).slice(-limit);

    res.json({
      success: true,
      data: {
        messages,
        totalMessages: session.messages.length,
        currentPage: parseInt(page),
        hasMore: session.messages.length > endIndex
      }
    });
  } catch (error) {
    console.error('Chat history error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch chat history',
      error: error.message
    });
  }
});

// Get all sessions for farmer
router.get('/sessions', auth, async (req, res) => {
  try {
    const sessions = await ChatSession.find({
      farmerId: req.farmerId
    })
    .select('sessionId title lastActivity messages')
    .sort({ lastActivity: -1 })
    .limit(20);

    const sessionList = sessions.map(session => ({
      sessionId: session.sessionId,
      title: session.title,
      lastActivity: session.lastActivity,
      messageCount: session.messages.length,
      lastMessage: session.messages.length > 0 
        ? session.messages[session.messages.length - 1]
        : null
    }));

    res.json({
      success: true,
      data: { sessions: sessionList }
    });
  } catch (error) {
    console.error('Sessions fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sessions',
      error: error.message
    });
  }
});

// Delete chat session
router.delete('/session/:sessionId', auth, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await ChatSession.findOneAndDelete({
      sessionId,
      farmerId: req.farmerId
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Chat session not found'
      });
    }

    res.json({
      success: true,
      message: 'Chat session deleted successfully'
    });
  } catch (error) {
    console.error('Session deletion error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete session',
      error: error.message
    });
  }
});

module.exports = router;