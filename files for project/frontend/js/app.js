// Main Application Controller
class KeralaFarmingApp {
    constructor() {
        this.init();
    }

    async init() {
        console.log('Initializing Kerala Farming Assistant...');
        
        // Show loading screen
        Utils.showLoading();
        
        // Initialize components
        await this.initializeComponents();
        
        // Setup event listeners
        this.setupEventListeners();
        
        // Check authentication state
        this.checkAuthState();
        
        // Hide loading screen
        Utils.hideLoading();
    }

    async initializeComponents() {
        // Initialize language system
        this.language = new LanguageManager();
        
        // Initialize authentication
        this.auth = new AuthManager();
        
        // Initialize chat system
        this.chat = new ChatManager();
        
        // Initialize weather system
        this.weather = new WeatherManager();
        
        // Initialize profile system
        this.profile = new ProfileManager();
        
        console.log('All components initialized');
    }

    setupEventListeners() {
        // Navigation event listeners
        this.setupNavigation();
        
        // Global event listeners
        this.setupGlobalEvents();
        
        // Quick action buttons
        this.setupQuickActions();
        
        console.log('Event listeners setup complete');
    }

    setupNavigation() {
        // Navigation menu clicks
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const section = link.dataset.section;
                this.navigateToSection(section);
            });
        });

        // Language toggle
        const languageToggle = document.getElementById('languageToggle');
        if (languageToggle) {
            languageToggle.addEventListener('click', () => {
                this.language.toggleLanguage();
            });
        }

        // Logout button
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                this.auth.logout();
            });
        }
    }

    setupGlobalEvents() {
        // Window resize handler
        window.addEventListener('resize', Utils.debounce(() => {
            this.handleResize();
        }, 250));

        // Online/offline detection
        window.addEventListener('online', () => {
            Utils.showToast('Connection restored', 'success');
            this.handleConnectionRestore();
        });

        window.addEventListener('offline', () => {
            Utils.showToast('Connection lost. Some features may not work.', 'warning', 5000);
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            this.handleKeyboardShortcuts(e);
        });

        // Close modals when clicking outside
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                this.closeModal(e.target.id);
            }
        });
    }

    setupQuickActions() {
        document.querySelectorAll('.action-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const action = btn.dataset.action;
                this.handleQuickAction(action);
            });
        });
    }

    checkAuthState() {
        if (APP_STATE.token && APP_STATE.token !== 'null') {
            // Validate token and get user data
            this.auth.validateToken()
                .then(() => {
                    this.navigateToSection('dashboard');
                    this.loadDashboardData();
                })
                .catch(() => {
                    this.auth.logout();
                });
        } else {
            this.navigateToSection('login');
        }
    }

    navigateToSection(sectionName) {
        // Hide all sections
        document.querySelectorAll('.section').forEach(section => {
            section.classList.remove('active');
        });

        // Show target section
        const targetSection = document.getElementById(sectionName);
        if (targetSection) {
            targetSection.classList.add('active');
            APP_STATE.currentSection = sectionName;
        }

        // Update navigation
        this.updateNavigation(sectionName);

        // Load section-specific data
        this.loadSectionData(sectionName);
    }

    updateNavigation(currentSection) {
        // Update nav links
        document.querySelectorAll('.nav-link').forEach(link => {
            link.classList.remove('active');
            if (link.dataset.section === currentSection) {
                link.classList.add('active');
            }
        });

        // Show/hide navbar based on section
        const navbar = document.getElementById('navbar');
        if (currentSection === 'login') {
            navbar.style.transform = 'translateY(-100%)';
        } else {
            navbar.style.transform = 'translateY(0)';
        }
    }

    async loadSectionData(sectionName) {
        try {
            switch (sectionName) {
                case 'dashboard':
                    await this.loadDashboardData();
                    break;
                case 'chat':
                    await this.chat.initializeChat();
                    break;
                case 'weather':
                    await this.weather.loadWeatherData();
                    break;
                case 'profile':
                    await this.profile.loadProfile();
                    break;
            }
        } catch (error) {
            console.error(`Error loading ${sectionName} data:`, error);
            Utils.showToast(`Failed to load ${sectionName} data`, 'error');
        }
    }

    async loadDashboardData() {
        try {
            // Load weather summary
            const weatherData = await this.weather.getCurrentWeather();
            this.updateWeatherSummary(weatherData);

            // Load recent alerts
            const alerts = await this.loadRecentAlerts();
            this.updateAlertsDisplay(alerts);

            // Update stats
            this.updateDashboardStats();

            // Update welcome message
            this.updateWelcomeMessage();

        } catch (error) {
            console.error('Dashboard data loading error:', error);
        }
    }

    updateWeatherSummary(weatherData) {
        if (weatherData && weatherData.current) {
            document.getElementById('currentTemp').textContent = `${weatherData.current.temperature}°C`;
            document.getElementById('currentHumidity').textContent = `${weatherData.current.humidity}%`;
        }
    }

    async loadRecentAlerts() {
        try {
            const response = await Utils.makeRequest('/alerts?unreadOnly=true');
            return response.data.alerts.slice(0, 5); // Get latest 5 alerts
        } catch (error) {
            console.error('Error loading alerts:', error);
            return [];
        }
    }

    updateAlertsDisplay(alerts) {
        const alertsContainer = document.getElementById('recentAlerts');
        const alertCount = document.getElementById('alertCount');
        
        alertCount.textContent = alerts.length;

        if (alerts.length === 0) {
            alertsContainer.innerHTML = `
                <div class="no-alerts">
                    <i class="fas fa-check-circle"></i>
                    <p data-en="No new alerts" data-ml="പുതിയ അലേർട്ടുകൾ ഇല്ല">No new alerts</p>
                </div>
            `;
            return;
        }

        alertsContainer.innerHTML = alerts.map(alert => `
            <div class="alert-item alert-${alert.severity}">
                <div class="alert-icon">
                    <i class="fas ${this.getAlertIcon(alert.type)}"></i>
                </div>
                <div class="alert-content">
                    <h4>${alert.title[APP_STATE.currentLanguage] || alert.title.english}</h4>
                    <p>${alert.message[APP_STATE.currentLanguage] || alert.message.english}</p>
                    <small>${Utils.formatTime(alert.createdAt)}</small>
                </div>
                <button class="alert-dismiss" onclick="app.dismissAlert('${alert._id}')">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `).join('');

        // Apply language translations
        this.language.updateLanguage();
    }

    getAlertIcon(type) {
        const icons = {
            weather: 'fa-cloud',
            pest: 'fa-bug',
            disease: 'fa-virus',
            market: 'fa-chart-line',
            general: 'fa-info-circle'
        };
        return icons[type] || 'fa-bell';
    }

    updateDashboardStats() {
        // Update total crops
        if (APP_STATE.currentUser && APP_STATE.currentUser.farmDetails) {
            const activeCrops = APP_STATE.currentUser.farmDetails.crops.filter(
                crop => crop.status !== 'Harvested'
            ).length;
            document.getElementById('totalCrops').textContent = activeCrops;
        }
    }

    updateWelcomeMessage() {
        const welcomeMsg = document.getElementById('welcomeMessage');
        const todayDate = document.getElementById('todayDate');
        
        if (APP_STATE.currentUser) {
            const greeting = APP_STATE.currentLanguage === 'malayalam' 
                ? `നമസ്കാരം, ${APP_STATE.currentUser.name}!`
                : `Welcome back, ${APP_STATE.currentUser.name}!`;
            
            welcomeMsg.textContent = greeting;
        }

        // Update date
        todayDate.textContent = Utils.formatDate(new Date(), APP_STATE.currentLanguage);
    }

    handleQuickAction(action) {
        switch (action) {
            case 'chat':
                this.navigateToSection('chat');
                break;
            case 'weather':
                this.navigateToSection('weather');
                break;
            case 'voice':
                this.navigateToSection('chat');
                setTimeout(() => {
                    this.chat.startVoiceRecording();
                }, 500);
                break;
            default:
                console.log('Unknown action:', action);
        }
    }

    handleKeyboardShortcuts(e) {
        // Ctrl/Cmd + shortcuts
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
                case '1':
                    e.preventDefault();
                    this.navigateToSection('dashboard');
                    break;
                case '2':
                    e.preventDefault();
                    this.navigateToSection('chat');
                    break;
                case '3':
                    e.preventDefault();
                    this.navigateToSection('weather');
                    break;
                case '4':
                    e.preventDefault();
                    this.navigateToSection('profile');
                    break;
                case 'l':
                    e.preventDefault();
                    this.language.toggleLanguage();
                    break;
            }
        }

        // Escape key to close modals
        if (e.key === 'Escape') {
            this.closeAllModals();
        }
    }

    handleResize() {
        // Handle responsive design changes
        const width = window.innerWidth;
        
        if (width < UI_CONFIG.BREAKPOINTS.mobile) {
            document.body.classList.add('mobile');
            document.body.classList.remove('tablet', 'desktop');
        } else if (width < UI_CONFIG.BREAKPOINTS.tablet) {
            document.body.classList.add('tablet');
            document.body.classList.remove('mobile', 'desktop');
        } else {
            document.body.classList.add('desktop');
            document.body.classList.remove('mobile', 'tablet');
        }
    }

    handleConnectionRestore() {
        // Refresh data when connection is restored
        if (APP_STATE.currentSection === 'dashboard') {
            this.loadDashboardData();
        } else if (APP_STATE.currentSection === 'weather') {
            this.weather.refreshWeatherData();
        }
    }

    async dismissAlert(alertId) {
        try {
            await Utils.makeRequest(`/alerts/${alertId}/read`, {
                method: 'POST'
            });
            
            // Remove alert from UI
            const alertElement = document.querySelector(`[onclick*="${alertId}"]`).closest('.alert-item');
            alertElement.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => {
                alertElement.remove();
                // Update alert count
                const remainingAlerts = document.querySelectorAll('.alert-item').length - 1;
                document.getElementById('alertCount').textContent = remainingAlerts;
            }, 300);
            
        } catch (error) {
            console.error('Error dismissing alert:', error);
            Utils.showToast('Failed to dismiss alert', 'error');
        }
    }

    openModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'flex';
            setTimeout(() => {
                modal.classList.add('show');
            }, 10);
        }
    }

    closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.remove('show');
            setTimeout(() => {
                modal.style.display = 'none';
            }, 300);
        }
    }

    closeAllModals() {
        document.querySelectorAll('.modal').forEach(modal => {
            this.closeModal(modal.id);
        });
    }

    // Utility method to update UI based on authentication state
    updateAuthUI(isAuthenticated) {
        const navbar = document.getElementById('navbar');
        
        if (isAuthenticated) {
            navbar.style.display = 'block';
        } else {
            navbar.style.display = 'none';
            this.navigateToSection('login');
        }
    }

    // Method to handle app updates/service worker updates
    handleAppUpdate() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js')
                .then((registration) => {
                    registration.addEventListener('updatefound', () => {
                        const newWorker = registration.installing;
                        newWorker.addEventListener('statechange', () => {
                            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                                // Show update notification
                                Utils.showToast(
                                    'New version available! Refresh to update.',
                                    'info',
                                    10000
                                );
                            }
                        });
                    });
                })
                .catch((error) => {
                    console.log('Service worker registration failed:', error);
                });
        }
    }

    // Method to handle deep linking for mobile apps
    handleDeepLink() {
        const urlParams = new URLSearchParams(window.location.search);
        const section = urlParams.get('section');
        
        if (section && APP_STATE.isAuthenticated) {
            setTimeout(() => {
                this.navigateToSection(section);
            }, 1000);
        }
    }

    // Method to handle push notifications (for mobile apps)
    async setupPushNotifications() {
        if ('Notification' in window && 'serviceWorker' in navigator) {
            try {
                const permission = await Notification.requestPermission();
                if (permission === 'granted') {
                    console.log('Push notifications enabled');
                    // Register for push notifications with backend
                    // This would typically involve sending a subscription to the server
                }
            } catch (error) {
                console.error('Push notification setup failed:', error);
            }
        }
    }
}

// Event Bus listeners for cross-component communication
EventBus.on('user-authenticated', (user) => {
    APP_STATE.currentUser = user;
    APP_STATE.isAuthenticated = true;
    app.updateAuthUI(true);
    app.navigateToSection('dashboard');
});

EventBus.on('user-logout', () => {
    APP_STATE.currentUser = null;
    APP_STATE.isAuthenticated = false;
    app.updateAuthUI(false);
});

EventBus.on('language-changed', (language) => {
    APP_STATE.currentLanguage = language;
    // Trigger dashboard refresh if needed
    if (APP_STATE.currentSection === 'dashboard') {
        app.loadDashboardData();
    }
});

EventBus.on('weather-updated', (weatherData) => {
    // Update dashboard weather summary
    if (APP_STATE.currentSection === 'dashboard') {
        app.updateWeatherSummary(weatherData);
    }
});

// Global error handler
window.addEventListener('error', (e) => {
    console.error('Global error:', e);
    Utils.showToast('An unexpected error occurred', 'error');
});

// Unhandled promise rejection handler
window.addEventListener('unhandledrejection', (e) => {
    console.error('Unhandled promise rejection:', e);
    Utils.showToast('Something went wrong. Please try again.', 'error');
});

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // Create global app instance
    window.app = new KeralaFarmingApp();
    
    // Setup additional features
    app.handleAppUpdate();
    app.handleDeepLink();
    app.setupPushNotifications();
});