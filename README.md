# 🏗️ Sand Booking Automation System

Complete automation system for Telangana Sand Booking Portal with OTP reading, form auto-fill, and proxy management.

## 📋 Overview

This system replaces 9 separate Greasemonkey scripts with a unified solution consisting of:

1. **Backend Server (Node.js)** - Manages auth, OTP routing, and user limits
2. **Mobile App (Android)** - Reads OTP from SMS and sends to server
3. **Browser Extension (Pale Moon)** - Automates booking process with proxy support

## ✨ Features

### 🔐 Authentication & Security
- Token-based authentication system
- User limit management per auth code
- Phone number registration
- OTP expiry (5 minutes)
- Secure HTTPS communication

### 📱 Mobile App
- Dual SIM support
- Automatic OTP detection from SMS
- Background monitoring
- Real-time status updates
- Connection testing
- Configuration persistence

### 🌐 Browser Extension
- **All 9 original script features combined**:
  - ✅ Login automation
  - ✅ UI enhancements (larger fields, visible OTP)
  - ✅ Server time synchronization monitoring
  - ✅ Captcha handling
  - ✅ OTP auto-fill and submission
  - ✅ Address auto-fill (District → Mandal → Village)
  - ✅ Interstate booking automation
  - ✅ Stockyard selection with configurable delay
  - ✅ Vehicle OTP auto-submit
- **NEW: Manual proxy configuration**
  - Add/remove proxies via UI
  - Switch between proxies
  - Support for HTTP, HTTPS, SOCKS5
  - Proxy with authentication

### 🖥️ Backend Server
- RESTful API
- SQLite database (lightweight)
- OTP storage with expiry
- Auth code management
- User registration and validation
- Railway.com deployment ready

## 🎯 Quick Start

### Prerequisites
- GitHub account (free)
- Railway account (free - no credit card)
- Android phone (for OTP reading)
- Pale Moon browser
- Android Studio (for building app)

### Deployment (30 minutes)

1. **Deploy Backend** (5 min)
   ```bash
   # Upload to GitHub → Connect to Railway → Get URL
   ```
   → See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) Section 1

2. **Build & Install Mobile App** (15 min)
   ```bash
   # Open in Android Studio → Build APK → Install on phone
   ```
   → See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) Section 2

3. **Install Browser Extension** (10 min)
   ```bash
   # Load in Pale Moon → Configure settings
   ```
   → See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) Section 3

## 📁 Project Structure

```
sand-booking-automation/
├── sand-booking-backend/       # Node.js server
│   ├── server.js              # Main server file
│   ├── package.json           # Dependencies
│   └── README.md              # Backend docs
│
├── sand-booking-android/       # Android app
│   ├── app/
│   │   ├── src/main/
│   │   │   ├── java/          # Java source code
│   │   │   ├── res/           # Resources
│   │   │   └── AndroidManifest.xml
│   │   └── build.gradle
│   └── README.md              # Android app docs
│
├── sand-booking-extension/     # Browser extension
│   ├── manifest.json          # Extension config
│   ├── background.js          # Background script
│   ├── popup/                 # Settings UI
│   │   ├── popup.html
│   │   └── popup.js
│   ├── content/               # Automation scripts
│   │   ├── utils.js
│   │   └── main.js
│   └── icons/                 # Extension icons
│
└── DEPLOYMENT_GUIDE.md        # Complete setup guide
```

## 🔄 How It Works

### OTP Flow
```
1. User triggers booking/login
   ↓
2. Website sends OTP to user's phone via SMS
   ↓
3. Mobile app detects SMS and extracts OTP
   ↓
4. App sends OTP to backend server
   (with auth_code + phone_number)
   ↓
5. Server validates and stores OTP (5 min expiry)
   ↓
6. Browser extension polls server for OTP
   ↓
7. Extension auto-fills OTP in website form
   ↓
8. Extension auto-submits form
   ↓
9. Booking proceeds automatically
```

### Booking Flow
```
1. User navigates to booking page
   ↓
2. Extension detects page type
   ↓
3. Extension fetches config from storage
   ↓
4. Auto-fills form fields:
   - District Code → Triggers Mandal load
   - Mandal Code → Triggers Village load
   - Village Code
   - Purpose, Payment Gateway, etc.
   ↓
5. Waits for stockyard grid to populate
   ↓
6. Auto-clicks target stockyard (with delay)
   ↓
7. Form ready for final submission
```

## 💻 API Endpoints

### Admin Endpoints
```
POST /api/admin/create-auth-code     # Create new auth code
GET  /api/admin/auth-code/:code      # Get auth code details
PUT  /api/admin/auth-code/:code      # Update auth code
```

### Mobile App Endpoints
```
POST /api/mobile/register            # Register phone number
POST /api/mobile/submit-otp          # Submit OTP from SMS
```

### Browser Extension Endpoints
```
POST /api/extension/validate         # Validate credentials
POST /api/extension/get-otp          # Fetch OTP for form
```

## 🧪 Testing

### Test Backend Health
```bash
curl https://your-app.up.railway.app/health
```

### Test OTP Submission
```bash
curl -X POST https://your-app.up.railway.app/api/mobile/submit-otp \
  -H "Content-Type: application/json" \
  -d '{
    "auth_code": "YOUR_CODE",
    "phone_number": "+919876543210",
    "otp": "123456"
  }'
```

### Test OTP Retrieval
```bash
curl -X POST https://your-app.up.railway.app/api/extension/get-otp \
  -H "Content-Type: application/json" \
  -d '{
    "auth_code": "YOUR_CODE",
    "phone_number": "+919876543210"
  }'
```

## 🔒 Security Features

- ✅ Token-based authentication
- ✅ Phone number whitelisting
- ✅ User limits per auth code
- ✅ OTP expiry (5 minutes)
- ✅ HTTPS communication
- ✅ Proxy support for anonymity
- ✅ Local configuration storage

## 💰 Cost (Free Testing!)

| Component | Platform | Free Tier | Cost |
|-----------|----------|-----------|------|
| Backend | Railway | 500 hrs/month | $0 |
| Database | SQLite | Unlimited | $0 |
| Mobile App | Self-hosted | N/A | $0 |
| Extension | Self-hosted | N/A | $0 |
| **Total** | | | **$0/month** |

## 📚 Documentation

- **[DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)** - Complete setup instructions
- **[sand-booking-backend/README.md](sand-booking-backend/README.md)** - Backend API docs
- **[sand-booking-android/README.md](sand-booking-android/README.md)** - Android app guide
- **Extension docs** - Built-in UI with hints

## 🛠️ Technologies Used

### Backend
- Node.js + Express
- SQLite3
- CORS, Body-Parser

### Mobile App
- Java
- Android SDK (API 24+)
- SMS & Phone State APIs

### Browser Extension
- JavaScript (ES6+)
- WebExtension API
- Pale Moon/Firefox compatible

## ⚙️ Configuration

### Extension Settings
Access via toolbar icon (⚙️):
- **Server & Auth**: Configure backend URL and credentials
- **Proxy**: Add/manage proxies
- **Booking**: Set default form values

### Mobile App Settings
- Server URL
- Auth Code
- SIM 1 & SIM 2 phone numbers

### Backend Config
- Max users per auth code
- Auth code expiry
- OTP expiry time (default: 5 min)

## 🚀 Production Deployment

For production use:

1. **Backend**: Upgrade Railway plan ($5/month) for 24/7 uptime
2. **Mobile App**: Publish to Play Store ($25 one-time)
3. **Extension**: Submit to Firefox Add-ons (free)
4. **SSL/TLS**: Included by default on Railway
5. **Monitoring**: Use Railway logs + external monitoring

## 📝 License

This project is for educational and testing purposes.

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Commit changes
4. Push to branch
5. Open pull request

## 🐛 Known Issues

- Extension requires Pale Moon 52.0+
- Android app requires API level 24+ (Android 7.0+)
- Railway free tier sleeps after 5 minutes inactivity (wakes automatically)

## 🔮 Future Enhancements

- [ ] iOS app version
- [ ] Chrome/Firefox extension versions
- [ ] Admin dashboard for auth code management
- [ ] OTP retry mechanism
- [ ] Multiple stockyard selection
- [ ] Booking history tracking
- [ ] Email notifications
- [ ] Telegram bot integration

## 📞 Support

For issues or questions:
1. Check [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)
2. Review component-specific README files
3. Check browser/app logs
4. Verify server is running

## ✅ Checklist Before Using

- [ ] Backend deployed and accessible
- [ ] Auth code generated
- [ ] Mobile app installed and configured
- [ ] Phone numbers registered
- [ ] Extension installed and configured
- [ ] Test OTP flow completed
- [ ] Booking config saved
- [ ] Proxy configured (if needed)

## 🎉 Success!

You now have a complete, automated sand booking system running entirely on **FREE platforms**!

**Ready to automate? Start with [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)!**

---

Made with ❤️ for automated sand booking
