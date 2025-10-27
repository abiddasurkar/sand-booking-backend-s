const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Initialize SQLite Database
const db = new sqlite3.Database('./sand_booking.db', (err) => {
    if (err) {
        console.error('Database connection error:', err);
    } else {
        console.log('Connected to SQLite database');
        initializeDatabase();
    }
});

// Initialize Database Tables
function initializeDatabase() {
    // Auth Codes Table
    db.run(`CREATE TABLE IF NOT EXISTS auth_codes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        auth_code TEXT UNIQUE NOT NULL,
        max_users INTEGER DEFAULT 5,
        current_users INTEGER DEFAULT 0,
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME
    )`);

    // Registered Phones Table
    db.run(`CREATE TABLE IF NOT EXISTS registered_phones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        auth_code TEXT NOT NULL,
        phone_number TEXT NOT NULL,
        registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(auth_code, phone_number),
        FOREIGN KEY (auth_code) REFERENCES auth_codes(auth_code)
    )`);

    // OTP Storage Table (Temporary)
    db.run(`CREATE TABLE IF NOT EXISTS otp_storage (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        phone_number TEXT NOT NULL,
        otp TEXT NOT NULL,
        received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        consumed INTEGER DEFAULT 0,
        auth_code TEXT NOT NULL
    )`);

    // Create indexes
    db.run(`CREATE INDEX IF NOT EXISTS idx_phone_otp ON otp_storage(phone_number, consumed)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_auth_code ON auth_codes(auth_code)`);
    
    console.log('Database tables initialized');
}

// Cleanup expired OTPs (runs every minute)
setInterval(() => {
    db.run(`DELETE FROM otp_storage WHERE expires_at < datetime('now')`, (err) => {
        if (err) console.error('Error cleaning expired OTPs:', err);
    });
}, 60000);

// ==================== ADMIN ENDPOINTS ====================

// Create new Auth Code (Admin Only)
app.post('/api/admin/create-auth-code', (req, res) => {
    const { max_users = 5, expires_in_days = 365 } = req.body;
    
    // Generate unique auth code
    const auth_code = crypto.randomBytes(16).toString('hex').toUpperCase();
    const expires_at = new Date();
    expires_at.setDate(expires_at.getDate() + expires_in_days);
    
    db.run(
        `INSERT INTO auth_codes (auth_code, max_users, expires_at) VALUES (?, ?, ?)`,
        [auth_code, max_users, expires_at.toISOString()],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Failed to create auth code', details: err.message });
            }
            
            res.json({
                success: true,
                auth_code: auth_code,
                max_users: max_users,
                expires_at: expires_at.toISOString(),
                message: 'Auth code created successfully'
            });
        }
    );
});

// Get Auth Code Details
app.get('/api/admin/auth-code/:authCode', (req, res) => {
    const { authCode } = req.params;
    
    db.get(
        `SELECT ac.*, 
         (SELECT COUNT(*) FROM registered_phones WHERE auth_code = ac.auth_code) as current_users
         FROM auth_codes ac WHERE ac.auth_code = ?`,
        [authCode],
        (err, row) => {
            if (err) {
                return res.status(500).json({ error: 'Database error', details: err.message });
            }
            
            if (!row) {
                return res.status(404).json({ error: 'Auth code not found' });
            }
            
            // Get registered phones
            db.all(
                `SELECT phone_number, registered_at FROM registered_phones WHERE auth_code = ?`,
                [authCode],
                (err, phones) => {
                    if (err) {
                        return res.status(500).json({ error: 'Database error', details: err.message });
                    }
                    
                    res.json({
                        success: true,
                        auth_code: row.auth_code,
                        max_users: row.max_users,
                        current_users: row.current_users,
                        status: row.status,
                        created_at: row.created_at,
                        expires_at: row.expires_at,
                        registered_phones: phones
                    });
                }
            );
        }
    );
});

// Update Auth Code Limits
app.put('/api/admin/auth-code/:authCode', (req, res) => {
    const { authCode } = req.params;
    const { max_users, status } = req.body;
    
    let updates = [];
    let values = [];
    
    if (max_users !== undefined) {
        updates.push('max_users = ?');
        values.push(max_users);
    }
    
    if (status !== undefined) {
        updates.push('status = ?');
        values.push(status);
    }
    
    if (updates.length === 0) {
        return res.status(400).json({ error: 'No updates provided' });
    }
    
    values.push(authCode);
    
    db.run(
        `UPDATE auth_codes SET ${updates.join(', ')} WHERE auth_code = ?`,
        values,
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Failed to update auth code', details: err.message });
            }
            
            if (this.changes === 0) {
                return res.status(404).json({ error: 'Auth code not found' });
            }
            
            res.json({ success: true, message: 'Auth code updated successfully' });
        }
    );
});

// ==================== MOBILE APP ENDPOINTS ====================

// Register Phone Number with Auth Code
app.post('/api/mobile/register', (req, res) => {
    const { auth_code, phone_number } = req.body;
    
    if (!auth_code || !phone_number) {
        return res.status(400).json({ error: 'Auth code and phone number are required' });
    }
    
    // Validate auth code
    db.get(
        `SELECT * FROM auth_codes WHERE auth_code = ? AND status = 'active' 
         AND (expires_at IS NULL OR expires_at > datetime('now'))`,
        [auth_code],
        (err, authRow) => {
            if (err) {
                return res.status(500).json({ error: 'Database error', details: err.message });
            }
            
            if (!authRow) {
                return res.status(403).json({ error: 'Invalid or expired auth code' });
            }
            
            // Check current user count
            db.get(
                `SELECT COUNT(*) as count FROM registered_phones WHERE auth_code = ?`,
                [auth_code],
                (err, countRow) => {
                    if (err) {
                        return res.status(500).json({ error: 'Database error', details: err.message });
                    }
                    
                    if (countRow.count >= authRow.max_users) {
                        return res.status(403).json({ 
                            error: 'User limit reached',
                            max_users: authRow.max_users,
                            current_users: countRow.count
                        });
                    }
                    
                    // Register phone number
                    db.run(
                        `INSERT OR IGNORE INTO registered_phones (auth_code, phone_number) VALUES (?, ?)`,
                        [auth_code, phone_number],
                        function(err) {
                            if (err) {
                                return res.status(500).json({ error: 'Failed to register phone', details: err.message });
                            }
                            
                            res.json({
                                success: true,
                                message: 'Phone number registered successfully',
                                phone_number: phone_number,
                                auth_code: auth_code
                            });
                        }
                    );
                }
            );
        }
    );
});

// Submit OTP from Mobile App
app.post('/api/mobile/submit-otp', (req, res) => {
    const { auth_code, phone_number, otp } = req.body;
    
    if (!auth_code || !phone_number || !otp) {
        return res.status(400).json({ error: 'Auth code, phone number, and OTP are required' });
    }
    
    // Verify phone is registered with this auth code
    db.get(
        `SELECT * FROM registered_phones WHERE auth_code = ? AND phone_number = ?`,
        [auth_code, phone_number],
        (err, row) => {
            if (err) {
                return res.status(500).json({ error: 'Database error', details: err.message });
            }
            
            if (!row) {
                return res.status(403).json({ error: 'Phone number not registered with this auth code' });
            }
            
            // Calculate expiry time (5 minutes from now)
            const expiresAt = new Date();
            expiresAt.setMinutes(expiresAt.getMinutes() + 5);
            
            // Store OTP
            db.run(
                `INSERT INTO otp_storage (phone_number, otp, expires_at, auth_code) VALUES (?, ?, ?, ?)`,
                [phone_number, otp, expiresAt.toISOString(), auth_code],
                function(err) {
                    if (err) {
                        return res.status(500).json({ error: 'Failed to store OTP', details: err.message });
                    }
                    
                    res.json({
                        success: true,
                        message: 'OTP stored successfully',
                        expires_at: expiresAt.toISOString()
                    });
                }
            );
        }
    );
});

// ==================== BROWSER EXTENSION ENDPOINTS ====================

// Get OTP for Browser Extension
app.post('/api/extension/get-otp', (req, res) => {
    const { auth_code, phone_number } = req.body;
    
    if (!auth_code || !phone_number) {
        return res.status(400).json({ error: 'Auth code and phone number are required' });
    }
    
    // Verify phone is registered with this auth code
    db.get(
        `SELECT * FROM registered_phones WHERE auth_code = ? AND phone_number = ?`,
        [auth_code, phone_number],
        (err, row) => {
            if (err) {
                return res.status(500).json({ error: 'Database error', details: err.message });
            }
            
            if (!row) {
                return res.status(403).json({ error: 'Phone number not registered with this auth code' });
            }
            
            // Get latest unconsumed OTP
            db.get(
                `SELECT * FROM otp_storage 
                 WHERE phone_number = ? AND consumed = 0 AND expires_at > datetime('now')
                 ORDER BY received_at DESC LIMIT 1`,
                [phone_number],
                (err, otpRow) => {
                    if (err) {
                        return res.status(500).json({ error: 'Database error', details: err.message });
                    }
                    
                    if (!otpRow) {
                        return res.status(404).json({ 
                            error: 'No OTP available',
                            message: 'Please wait for OTP to arrive on mobile'
                        });
                    }
                    
                    // Mark OTP as consumed
                    db.run(
                        `UPDATE otp_storage SET consumed = 1 WHERE id = ?`,
                        [otpRow.id],
                        (err) => {
                            if (err) {
                                console.error('Failed to mark OTP as consumed:', err);
                            }
                        }
                    );
                    
                    res.json({
                        success: true,
                        otp: otpRow.otp,
                        received_at: otpRow.received_at,
                        expires_at: otpRow.expires_at
                    });
                }
            );
        }
    );
});

// Validate Auth Code and Phone (for extension login)
app.post('/api/extension/validate', (req, res) => {
    const { auth_code, phone_number } = req.body;
    
    if (!auth_code || !phone_number) {
        return res.status(400).json({ error: 'Auth code and phone number are required' });
    }
    
    db.get(
        `SELECT rp.*, ac.status, ac.expires_at 
         FROM registered_phones rp
         JOIN auth_codes ac ON rp.auth_code = ac.auth_code
         WHERE rp.auth_code = ? AND rp.phone_number = ?
         AND ac.status = 'active' 
         AND (ac.expires_at IS NULL OR ac.expires_at > datetime('now'))`,
        [auth_code, phone_number],
        (err, row) => {
            if (err) {
                return res.status(500).json({ error: 'Database error', details: err.message });
            }
            
            if (!row) {
                return res.status(403).json({ 
                    error: 'Invalid credentials',
                    message: 'Auth code or phone number not registered or expired'
                });
            }
            
            res.json({
                success: true,
                message: 'Validation successful',
                phone_number: row.phone_number,
                registered_at: row.registered_at
            });
        }
    );
});

// ==================== HEALTH CHECK ====================

app.get('/', (req, res) => {
    res.json({
        service: 'Sand Booking Automation Server',
        status: 'running',
        version: '1.0.0',
        endpoints: {
            admin: {
                create_auth: 'POST /api/admin/create-auth-code',
                get_auth: 'GET /api/admin/auth-code/:authCode',
                update_auth: 'PUT /api/admin/auth-code/:authCode'
            },
            mobile: {
                register: 'POST /api/mobile/register',
                submit_otp: 'POST /api/mobile/submit-otp'
            },
            extension: {
                validate: 'POST /api/extension/validate',
                get_otp: 'POST /api/extension/get-otp'
            }
        }
    });
});

app.get('/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// ==================== START SERVER ====================

app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📡 Railway deployment ready`);
    console.log(`🔗 API Base URL: http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM signal received: closing HTTP server');
    db.close((err) => {
        if (err) {
            console.error('Error closing database:', err);
        }
        console.log('Database connection closed');
        process.exit(0);
    });
});
