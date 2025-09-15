// API Configuration
const API_CONFIG = {
    BASE_URL: 'http://localhost:3000/api',
    TIMEOUT: 30000,
    
    ENDPOINTS: {
        // Authentication
        LOGIN: '/farmers/login',
        REGISTER: '/farmers/register',
        PROFILE: '/farmers/profile',
        
        // Chat
        CHAT_SESSION: '/chat/session',
        CHAT_MESSAGE: '/chat/message',
        CHAT_VOICE: '/chat/voice',
        CHAT_HISTORY: '/chat/history',
        
        // Weather
        WEATHER_CURRENT: '/weather/current',
        WEATHER_FORECAST: '/weather/forecast',
        WEATHER_REFRESH: '/weather/refresh',
        
        // Alerts
        ALERTS: '/alerts',
        ALERT_READ: '/alerts/{id}/read',
        ALERT_STATS: '/alerts/stats',
        
        // Crops
        CROPS: '/farmers/crops'
    }
};

// Application State
const APP_STATE = {
    currentUser: null,
    currentLanguage: localStorage.getItem('language') || 'english',
    currentSession: null,
    isAuthenticated: false,
    token: localStorage.getItem('token') || null,
    
    // UI State
    currentSection: 'login',
    isChatRecording: false,
    isLoading: false
};

// Language Configuration
const LANGUAGE_CONFIG = {
    current: APP_STATE.currentLanguage,
    
    translations: {
        // Navigation
        'Dashboard': {
            malayalam: 'ഡാഷ്‌ബോർഡ്'
        },
        'Chat Assistant': {
            malayalam: 'ചാറ്റ് സഹായി'
        },
        'Weather': {
            malayalam: 'കാലാവസ്ഥ'
        },
        'Profile': {
            malayalam: 'പ്രൊഫൈൽ'
        },
        
        // Authentication
        'Login': {
            malayalam: 'ലോഗിൻ'
        },
        'Register': {
            malayalam: 'രജിസ്റ്റർ'
        },
        'Phone Number': {
            malayalam: 'ഫോൺ നമ്പർ'
        },
        'Password': {
            malayalam: 'പാസ്‌വേഡ്'
        },
        'Full Name': {
            malayalam: 'മുഴുവൻ പേര്'
        },
        
        // Dashboard
        'Welcome back!': {
            malayalam: 'തിരിച്ചുവരവിനെ സ്വാഗതം!'
        },
        'Current Temperature': {
            malayalam: 'നിലവിലെ താപനില'
        },
        'Humidity': {
            malayalam: 'ആർദ്രത'
        },
        'Active Crops': {
            malayalam: 'സജീവ വിളകൾ'
        },
        'New Alerts': {
            malayalam: 'പുതിയ അലേർട്ടുകൾ'
        },
        
        // Chat
        'Type your message...': {
            malayalam: 'നിങ്ങളുടെ സന്ദേശം ടൈപ്പ് ചെയ്യുക...'
        },
        'Listening...': {
            malayalam: 'കേൾക്കുന്നു...'
        },
        
        // Weather
        '7-Day Forecast': {
            malayalam: '7 ദിവസത്തെ പ്രവചനം'
        },
        'Farming Recommendations': {
            malayalam: 'കാർഷിക ശുപാർശകൾ'
        },
        'Refresh': {
            malayalam: 'പുതുക്കുക'
        }
    }
};

// UI Configuration
const UI_CONFIG = {
    ANIMATION_DURATION: 300,
    TOAST_DURATION: 3000,
    LOADING_MIN_DURATION: 1000,
    
    COLORS: {
        primary: '#2E7D32',
        secondary: '#4CAF50',
        accent: '#FFC107',
        success: '#4CAF50',
        warning: '#FF9800',
        error: '#F44336',
        info: '#2196F3'
    },
    
    BREAKPOINTS: {
        mobile: 768,
        tablet: 1024,
        desktop: 1200
    }
};

// Voice Configuration
const VOICE_CONFIG = {
    SUPPORTED: 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window,
    
    RECOGNITION_CONFIG: {
        continuous: false,
        interimResults: false,
        maxAlternatives: 1
    },
    
    SYNTHESIS_CONFIG: {
        rate: 0.8,
        pitch: 1,
        volume: 0.8
    },
    
    LANGUAGES: {
        english: 'en-IN',
        malayalam: 'ml-IN'
    }
};

// Weather Configuration
const WEATHER_CONFIG = {
    UPDATE_INTERVAL: 30 * 60 * 1000, // 30 minutes
    CACHE_DURATION: 60 * 60 * 1000,  // 1 hour
    
    ICONS: {
        '01d': 'fas fa-sun',
        '01n': 'fas fa-moon',
        '02d': 'fas fa-cloud-sun',
        '02n': 'fas fa-cloud-moon',
        '03d': 'fas fa-cloud',
        '03n': 'fas fa-cloud',
        '04d': 'fas fa-cloud',
        '04n': 'fas fa-cloud',
        '09d': 'fas fa-cloud-showers-heavy',
        '09n': 'fas fa-cloud-showers-heavy',
        '10d': 'fas fa-cloud-rain',
        '10n': 'fas fa-cloud-rain',
        '11d': 'fas fa-bolt',
        '11n': 'fas fa-bolt',
        '13d': 'fas fa-snowflake',
        '13n': 'fas fa-snowflake',
        '50d': 'fas fa-smog',
        '50n': 'fas fa-smog'
    }
};

// Utility Functions
const Utils = {
    // API Helper
    makeRequest: async (endpoint, options = {}) => {
        const url = `${API_CONFIG.BASE_URL}${endpoint}`;
        const defaultOptions = {
            headers: {
                'Content-Type': 'application/json',
                ...(APP_STATE.token && { 'Authorization': `Bearer ${APP_STATE.token}` })
            },
            timeout: API_CONFIG.TIMEOUT
        };

        const finalOptions = {
            ...defaultOptions,
            ...options,
            headers: {
                ...defaultOptions.headers,
                ...options.headers
            }
        };

        try {
            const response = await fetch(url, finalOptions);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Request failed');
            }

            return data;
        } catch (error) {
            console.error('API Request failed:', error);
            throw error;
        }
    },

    // Format date
    formatDate: (date, language = APP_STATE.currentLanguage) => {
        const d = new Date(date);
        if (language === 'malayalam') {
            return d.toLocaleDateString('ml-IN');
        }
        return d.toLocaleDateString('en-IN');
    },

    // Format time
    formatTime: (date, language = APP_STATE.currentLanguage) => {
        const d = new Date(date);
        if (language === 'malayalam') {
            return d.toLocaleTimeString('ml-IN', { 
                hour: '2-digit', 
                minute: '2-digit' 
            });
        }
        return d.toLocaleTimeString('en-IN', { 
            hour: '2-digit', 
            minute: '2-digit',
            hour12: true
        });
    },

    // Show toast notification
    showToast: (message, type = 'info', duration = UI_CONFIG.TOAST_DURATION) => {
        const toast = document.getElementById('toast');
        const toastIcon = toast.querySelector('.toast-icon');
        const toastMessage = toast.querySelector('.toast-message');

        // Set icon based on type
        const icons = {
            success: 'fas fa-check-circle',
            error: 'fas fa-exclamation-circle',
            warning: 'fas fa-exclamation-triangle',
            info: 'fas fa-info-circle'
        };

        toastIcon.className = `toast-icon ${icons[type]}`;
        toastMessage.textContent = message;
        toast.className = `toast toast-${type} show`;

        setTimeout(() => {
            toast.classList.remove('show');
        }, duration);
    },

    // Show loading screen
    showLoading: () => {
        const loadingScreen = document.getElementById('loadingScreen');
        loadingScreen.style.display = 'flex';
        APP_STATE.isLoading = true;
    },

    // Hide loading screen
    hideLoading: () => {
        const loadingScreen = document.getElementById('loadingScreen');
        setTimeout(() => {
            loadingScreen.classList.add('fade-out');
            setTimeout(() => {
                loadingScreen.style.display = 'none';
                loadingScreen.classList.remove('fade-out');
                APP_STATE.isLoading = false;
            }, 500);
        }, UI_CONFIG.LOADING_MIN_DURATION);
    },

    // Debounce function
    debounce: (func, wait) => {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },

    // Validate phone number
    validatePhone: (phone) => {
        const phoneRegex = /^[6-9]\d{9}$/;
        return phoneRegex.test(phone);
    },

    // Validate email
    validateEmail: (email) => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    },

    // Get user's location
    getCurrentLocation: () => {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Geolocation is not supported'));
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (position) => {
                    resolve({
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude
                    });
                },
                (error) => {
                    reject(error);
                },
                {
                    enableHighAccuracy: true,
                    timeout: 10000,
                    maximumAge: 300000 // 5 minutes
                }
            );
        });
    },

    // Convert text to speech
    speak: (text, language = APP_STATE.currentLanguage) => {
        if (!('speechSynthesis' in window)) {
            console.warn('Speech synthesis not supported');
            return;
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = VOICE_CONFIG.LANGUAGES[language] || 'en-IN';
        utterance.rate = VOICE_CONFIG.SYNTHESIS_CONFIG.rate;
        utterance.pitch = VOICE_CONFIG.SYNTHESIS_CONFIG.pitch;
        utterance.volume = VOICE_CONFIG.SYNTHESIS_CONFIG.volume;

        speechSynthesis.speak(utterance);
    },

    // Storage helpers
    setStorage: (key, value) => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            console.error('Storage set error:', error);
        }
    },

    getStorage: (key, defaultValue = null) => {
        try {
            const item = localStorage.getItem(key);
            return item ? JSON.parse(item) : defaultValue;
        } catch (error) {
            console.error('Storage get error:', error);
            return defaultValue;
        }
    },

    removeStorage: (key) => {
        try {
            localStorage.removeItem(key);
        } catch (error) {
            console.error('Storage remove error:', error);
        }
    }
};

// Event system for app-wide communication
const EventBus = {
    events: {},

    on: (event, callback) => {
        if (!this.events[event]) {
            this.events[event] = [];
        }
        this.events[event].push(callback);
    },

    off: (event, callback) => {
        if (this.events[event]) {
            this.events[event] = this.events[event].filter(cb => cb !== callback);
        }
    },

    emit: (event, data) => {
        if (this.events[event]) {
            this.events[event].forEach(callback => callback(data));
        }
    }
};

// Export for use in other modules
window.API_CONFIG = API_CONFIG;
window.APP_STATE = APP_STATE;
window.LANGUAGE_CONFIG = LANGUAGE_CONFIG;
window.UI_CONFIG = UI_CONFIG;
window.VOICE_CONFIG = VOICE_CONFIG;
window.WEATHER_CONFIG = WEATHER_CONFIG;
window.Utils = Utils;
window.EventBus = EventBus;