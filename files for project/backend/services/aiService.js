const axios = require('axios');
const fs = require('fs').promises;

class AIService {
  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY || 'your-openai-api-key';
    this.baseURL = 'https://api.openai.com/v1';
  }

  async generateResponse({ message, language, farmer, weatherData, chatHistory, context }) {
    try {
      // Build context for AI
      const systemPrompt = this.buildSystemPrompt(farmer, weatherData, language);
      const conversationHistory = this.buildConversationHistory(chatHistory);

      const response = await axios.post(
        `${this.baseURL}/chat/completions`,
        {
          model: 'gpt-3.5-turbo',
          messages: [
            { role: 'system', content: systemPrompt },
            ...conversationHistory,
            { role: 'user', content: message }
          ],
          max_tokens: 500,
          temperature: 0.7,
          presence_penalty: 0.1,
          frequency_penalty: 0.1
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      const aiResponse = response.data.choices[0].message.content;
      
      // Extract context updates if any
      const updatedContext = this.extractContext(aiResponse, context);

      return {
        text: aiResponse,
        context: updatedContext
      };
    } catch (error) {
      console.error('AI service error:', error);
      
      // Fallback responses based on language
      const fallbackResponses = {
        malayalam: {
          weather: 'കാലാവസ്ഥ വിവരങ്ങൾ ലഭ്യമല്ല. പിന്നീട് വീണ്ടും ശ്രമിക്കുക.',
          general: 'ക്ഷമിക്കുക, ഇപ്പോൾ എനിക്ക് ഉത്തരം നൽകാൻ കഴിയുന്നില്ല. പിന്നീട് വീണ്ടും ശ്രമിക്കുക.',
          crops: 'വിള വിവരങ്ങൾക്കായി നിങ്ങളുടെ പ്രാദേശിക കൃഷി ഓഫീസറെ സമീപിക്കുക.',
          pest: 'കീടങ്ങളെക്കുറിച്ചുള്ള വിവരങ്ങൾക്ക് കൃഷി വിദഗ്ധരുടെ സഹായം തേടുക.'
        },
        english: {
          weather: 'Weather information is not available. Please try again later.',
          general: 'Sorry, I cannot provide an answer right now. Please try again later.',
          crops: 'Please contact your local agriculture officer for crop information.',
          pest: 'Please seek help from agriculture experts for pest-related queries.'
        }
      };

      const responseType = this.detectResponseType(message);
      const fallback = fallbackResponses[language][responseType] || 
                      fallbackResponses[language].general;

      return {
        text: fallback,
        context: context
      };
    }
  }

  buildSystemPrompt(farmer, weatherData, language) {
    const basePrompt = language === 'malayalam' ? `
നിങ്ങൾ കേരളത്തിലെ കർഷകരുടെ AI സഹായകനാണ്. നിങ്ങളുടെ പേര് "കൃഷി മിത്രം".

കർഷകന്റെ വിവരങ്ങൾ:
- പേര്: ${farmer.name}
- സ്ഥലം: ${farmer.location.village}, ${farmer.location.district}
- മൊത്തം ഭൂമി: ${farmer.farmDetails.totalLandSize} ${farmer.farmDetails.landUnit}
- മണ്ണിന്റെ തരം: ${farmer.farmDetails.soilType}
- ജലസേചന രീതി: ${farmer.farmDetails.irrigationType}

${weatherData ? `
നിലവിലെ കാലാവസ്ഥ:
- താപനില: ${weatherData.current.temperature}°C
- ആർദ്രത: ${weatherData.current.humidity}%
- കാലാവസ്ഥ: ${weatherData.current.condition}
- കാറ്റിന്റെ വേഗത: ${weatherData.current.windSpeed} km/h
` : ''}

നിങ്ങൾ ഇനിപ്പറയുന്ന വിഷയങ്ങളിൽ സഹായിക്കണം:
1. കാലാവസ്ഥാ വിവരങ്ങളും മുന്നറിയിപ്പുകളും
2. വിള ശുപാർശകൾ
3. കീടനാശിനി പ്രയോഗം
4. രോഗ നിയന്ത്രണം
5. വിളവെടുപ്പ് സമയം
6. കാർഷിക സാങ്കേതികതകൾ

എല്ലാ ഉത്തരങ്ങളും മലയാളത്തിൽ വ്യക്തമായും ലളിതമായും നൽകുക.` : `
You are an AI farming assistant for Kerala farmers. Your name is "Krishi Mitram".

Farmer Information:
- Name: ${farmer.name}
- Location: ${farmer.location.village}, ${farmer.location.district}
- Total Land: ${farmer.farmDetails.totalLandSize} ${farmer.farmDetails.landUnit}
- Soil Type: ${farmer.farmDetails.soilType}
- Irrigation: ${farmer.farmDetails.irrigationType}

${weatherData ? `
Current Weather:
- Temperature: ${weatherData.current.temperature}°C
- Humidity: ${weatherData.current.humidity}%
- Condition: ${weatherData.current.condition}
- Wind Speed: ${weatherData.current.windSpeed} km/h
` : ''}

You should help with:
1. Weather information and alerts
2. Crop recommendations
3. Pesticide application
4. Disease control
5. Harvest timing
6. Agricultural techniques

Provide all answers in English, clearly and simply.`;

    return basePrompt;
  }

  buildConversationHistory(chatHistory) {
    if (!chatHistory || chatHistory.length === 0) return [];

    return chatHistory.map(msg => ({
      role: msg.sender === 'farmer' ? 'user' : 'assistant',
      content: msg.content.text
    }));
  }

  extractContext(response, currentContext) {
    // Simple context extraction - can be enhanced
    const context = { ...currentContext };
    
    // Extract crop mentions
    const cropMentions = response.match(/(?:rice|paddy|coconut|pepper|cardamom|rubber|tea|coffee|banana|mango|jackfruit)/gi);
    if (cropMentions) {
      context.mentionedCrops = [...new Set(cropMentions.map(c => c.toLowerCase()))];
    }

    // Extract weather context
    if (response.match(/(?:rain|weather|temperature|wind|humidity)/gi)) {
      context.lastWeatherDiscussion = new Date();
    }

    return context;
  }

  detectResponseType(message) {
    const lowerMessage = message.toLowerCase();
    
    if (lowerMessage.match(/(?:weather|rain|temperature|wind|മഴ|കാലാവസ്ഥ)/)) {
      return 'weather';
    }
    
    if (lowerMessage.match(/(?:crop|plant|വിള|ചെടി)/)) {
      return 'crops';
    }
    
    if (lowerMessage.match(/(?:pest|insect|disease|കീടം|രോഗം)/)) {
      return 'pest';
    }
    
    return 'general';
  }

  async speechToText(audioPath, language = 'malayalam') {
    try {
      const audioFile = await fs.readFile(audioPath);
      
      const formData = new FormData();
      formData.append('file', new Blob([audioFile]), 'audio.wav');
      formData.append('model', 'whisper-1');
      formData.append('language', language === 'malayalam' ? 'ml' : 'en');

      const response = await axios.post(
        `${this.baseURL}/audio/transcriptions`,
        formData,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'multipart/form-data'
          }
        }
      );

      return response.data.text;
    } catch (error) {
      console.error('Speech to text error:', error);
      throw new Error('Failed to convert speech to text');
    }
  }

  async textToSpeech(text, language = 'malayalam') {
    try {
      // For now, return a placeholder
      // In production, integrate with a TTS service that supports Malayalam
      return {
        url: '/audio/tts-placeholder.mp3',
        duration: Math.ceil(text.length / 10) // Rough estimation
      };
    } catch (error) {
      console.error('Text to speech error:', error);
      throw new Error('Failed to convert text to speech');
    }
  }

  // Crop recommendation based on weather and season
  getCropRecommendations(weatherData, soilType, season) {
    const recommendations = {
      malayalam: [],
      english: []
    };

    // Simple rule-based recommendations
    if (weatherData.current.temperature > 30 && weatherData.current.humidity > 80) {
      recommendations.malayalam.push('ചൂടുള്ള ആർദ്ര കാലാവസ്ഥയ്ക്ക് അനുയോജ്യമായ നെല്ലിന്റെ ഇനങ്ങൾ തിരഞ്ഞെടുക്കുക');
      recommendations.english.push('Choose rice varieties suitable for hot and humid weather');
    }

    if (weatherData.forecast && weatherData.forecast[0]?.chanceOfRain > 70) {
      recommendations.malayalam.push('മഴ പ്രതീക്ഷിക്കുന്നതിനാൽ വേഗത്തിൽ വളരുന്ന പച്ചക്കറികൾ നടുക');
      recommendations.english.push('Plant fast-growing vegetables as rain is expected');
    }

    return recommendations;
  }
}

module.exports = new AIService();