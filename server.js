const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const crypto = require('crypto');
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

const app = express();
const PORT = process.env.PORT || 3000;

// Swagger configuration
const swaggerOptions = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Sand Booking Automation API',
            version: '2.0.0',
            description: 'API for managing auth codes, phone registrations, and OTP storage',
            contact: {
                name: 'API Support',
            },
        },
        servers: [
            {
                url: `http://localhost:${PORT}`,
                description: 'Development server',
            },
            {
                url: 'https://your-production-url.com',
                description: 'Production server',
            },
        ],
        components: {
            schemas: {
                AuthCode: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        auth_code: { type: 'string' },
                        label: { type: 'string' },
                        max_users: { type: 'integer' },
                        current_users: { type: 'integer' },
                        status: { type: 'string', enum: ['active', 'inactive'] },
                        created_at: { type: 'string', format: 'date-time' },
                        expires_at: { type: 'string', format: 'date-time' },
                        registered_phones: {
                            type: 'array',
                            items: {
                                type: 'object',
                                properties: {
                                    phone_number: { type: 'string' },
                                    registered_at: { type: 'string', format: 'date-time' },
                                },
                            },
                        },
                    },
                },
                OtpRecord: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        phone_number: { type: 'string' },
                        otp: { type: 'string' },
                        received_at: { type: 'string', format: 'date-time' },
                        expires_at: { type: 'string', format: 'date-time' },
                        consumed: { type: 'integer' },
                        auth_code: { type: 'string' },
                    },
                },
                ErrorResponse: {
                    type: 'object',
                    properties: {
                        error: { type: 'string' },
                        details: { type: 'string' },
                        message: { type: 'string' },
                    },
                },
                SuccessResponse: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean' },
                        message: { type: 'string' },
                    },
                },
            },
            securitySchemes: {
                ApiKeyAuth: {
                    type: 'apiKey',
                    in: 'header',
                    name: 'X-API-Key',
                },
            },
        },
    },
    apis: ['./server.js'], // points to this file
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Middleware
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Initialize SQLite Database
const db = new sqlite3.Database('./sand_booking.db', (err) => {
    if (err) {
        console.error('Database connection error:', err);
        process.exit(1);
    }
    console.log('Connected to SQLite database');
    initializeDatabase();
});

function initializeDatabase() {
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS auth_codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            auth_code TEXT UNIQUE NOT NULL,
            label TEXT DEFAULT '',
            max_users INTEGER DEFAULT 5,
            current_users INTEGER DEFAULT 0,
            status TEXT DEFAULT 'active',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            expires_at DATETIME
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS registered_phones (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            auth_code TEXT NOT NULL,
            phone_number TEXT NOT NULL,
            registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(auth_code, phone_number),
            FOREIGN KEY (auth_code) REFERENCES auth_codes(auth_code)
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS otp_storage (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone_number TEXT NOT NULL,
            otp TEXT NOT NULL,
            received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            expires_at DATETIME NOT NULL,
            consumed INTEGER DEFAULT 0,
            auth_code TEXT NOT NULL
        )`);

        db.run(`CREATE INDEX IF NOT EXISTS idx_phone_otp ON otp_storage(phone_number, consumed)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_auth_code ON auth_codes(auth_code)`);

        db.run('SELECT 1', (err) => {
            if (err) {
                console.error('DB init failed:', err);
                process.exit(1);
            }
            console.log('Database tables initialized');

            setInterval(() => {
                db.run(`DELETE FROM otp_storage WHERE expires_at < datetime('now')`);
            }, 60000);

            app.listen(PORT, () => {
                console.log(`🚀 Server running on port ${PORT}`);
                console.log(`📡 Railway deployment ready`);
                console.log(`🔗 API Base URL: http://localhost:${PORT}`);
                console.log(`📚 Swagger docs: http://localhost:${PORT}/api-docs`);
            });
        });
    });
}

/**
 * @swagger
 * /api/admin/create-auth-code:
 *   post:
 *     summary: Create a new auth code (admin)
 *     tags: [Admin]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               max_users:
 *                 type: integer
 *                 default: 5
 *               expires_in_days:
 *                 type: integer
 *                 default: 365
 *               label:
 *                 type: string
 *                 default: ""
 *     responses:
 *       200:
 *         description: Auth code created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 auth_code: { type: string }
 *                 max_users: { type: integer }
 *                 label: { type: string }
 *                 expires_at: { type: string, format: date-time }
 *       500:
 *         description: Database error
 */
app.post('/api/admin/create-auth-code', (req, res) => {
    const { max_users = 5, expires_in_days = 365, label = '' } = req.body;
    const auth_code = crypto.randomBytes(8).toString('hex').toUpperCase();
    const expires_at = new Date();
    expires_at.setDate(expires_at.getDate() + expires_in_days);

    db.run(
        `INSERT INTO auth_codes (auth_code, label, max_users, expires_at) VALUES (?, ?, ?, ?)`,
        [auth_code, label, max_users, expires_at.toISOString()],
        function(err) {
            if (err) return res.status(500).json({ error: 'Failed to create auth code', details: err.message });
            res.json({ success: true, auth_code, max_users, label, expires_at: expires_at.toISOString() });
        }
    );
});

/**
 * @swagger
 * /api/admin/auth-codes:
 *   get:
 *     summary: Get all auth codes with current user counts (admin)
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: List of auth codes
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 auth_codes:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/AuthCode'
 *       500:
 *         description: Database error
 */
app.get('/api/admin/auth-codes', (req, res) => {
    db.all(
        `SELECT ac.*, 
         (SELECT COUNT(*) FROM registered_phones WHERE auth_code = ac.auth_code) as current_users
         FROM auth_codes ac ORDER BY created_at DESC`,
        [],
        (err, rows) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            res.json({ success: true, auth_codes: rows });
        }
    );
});

/**
 * @swagger
 * /api/admin/auth-code/{authCode}:
 *   get:
 *     summary: Get details of a specific auth code including registered phones (admin)
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: authCode
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Auth code details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthCode'
 *       404:
 *         description: Auth code not found
 *       500:
 *         description: Database error
 */
app.get('/api/admin/auth-code/:authCode', (req, res) => {
    const { authCode } = req.params;
    db.get(
        `SELECT ac.*, (SELECT COUNT(*) FROM registered_phones WHERE auth_code = ac.auth_code) as current_users
         FROM auth_codes ac WHERE ac.auth_code = ?`,
        [authCode],
        (err, row) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            if (!row) return res.status(404).json({ error: 'Auth code not found' });

            db.all(`SELECT phone_number, registered_at FROM registered_phones WHERE auth_code = ?`, [authCode], (err, phones) => {
                if (err) return res.status(500).json({ error: 'Database error' });
                res.json({ success: true, ...row, registered_phones: phones });
            });
        }
    );
});

/**
 * @swagger
 * /api/admin/auth-code/{authCode}:
 *   put:
 *     summary: Update auth code settings (admin)
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: authCode
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               max_users:
 *                 type: integer
 *               status:
 *                 type: string
 *                 enum: [active, inactive]
 *               label:
 *                 type: string
 *     responses:
 *       200:
 *         description: Auth code updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: No updates provided
 *       404:
 *         description: Auth code not found
 *       500:
 *         description: Database error
 */
app.put('/api/admin/auth-code/:authCode', (req, res) => {
    const { authCode } = req.params;
    const { max_users, status, label } = req.body;
    let updates = [], values = [];

    if (max_users !== undefined) { updates.push('max_users = ?'); values.push(max_users); }
    if (status !== undefined) { updates.push('status = ?'); values.push(status); }
    if (label !== undefined) { updates.push('label = ?'); values.push(label); }
    if (updates.length === 0) return res.status(400).json({ error: 'No updates provided' });

    values.push(authCode);
    db.run(`UPDATE auth_codes SET ${updates.join(', ')} WHERE auth_code = ?`, values, function(err) {
        if (err) return res.status(500).json({ error: 'Failed to update' });
        if (this.changes === 0) return res.status(404).json({ error: 'Auth code not found' });
        res.json({ success: true, message: 'Updated successfully' });
    });
});

/**
 * @swagger
 * /api/admin/auth-code/{authCode}:
 *   delete:
 *     summary: Delete an auth code (admin)
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: authCode
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Auth code deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       500:
 *         description: Database error
 */
app.delete('/api/admin/auth-code/:authCode', (req, res) => {
    const { authCode } = req.params;
    db.run(`DELETE FROM auth_codes WHERE auth_code = ?`, [authCode], function(err) {
        if (err) return res.status(500).json({ error: 'Failed to delete' });
        res.json({ success: true, message: 'Deleted successfully' });
    });
});

/**
 * @swagger
 * /api/admin/otp-history:
 *   get:
 *     summary: Get recent OTP submissions (admin)
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: List of recent OTP records
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 history:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/OtpRecord'
 *       500:
 *         description: Database error
 */
app.get('/api/admin/otp-history', (req, res) => {
    db.all(
        `SELECT phone_number, otp, received_at, expires_at, consumed, auth_code 
         FROM otp_storage ORDER BY received_at DESC LIMIT 50`,
        [],
        (err, rows) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            res.json({ success: true, history: rows });
        }
    );
});

// ==================== MOBILE / WEBSITE ENDPOINTS ====================

/**
 * @swagger
 * /api/mobile/register:
 *   post:
 *     summary: Register a phone number with an auth code (mobile/web)
 *     tags: [Mobile]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - auth_code
 *               - phone_number
 *             properties:
 *               auth_code:
 *                 type: string
 *               phone_number:
 *                 type: string
 *     responses:
 *       200:
 *         description: Registration successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 phone_number: { type: string }
 *                 auth_code: { type: string }
 *       400:
 *         description: Missing required fields
 *       403:
 *         description: Invalid/expired auth code or user limit reached
 *       500:
 *         description: Database error
 */
app.post('/api/mobile/register', (req, res) => {
    const { auth_code, phone_number } = req.body;
    if (!auth_code || !phone_number) return res.status(400).json({ error: 'Auth code and phone number required' });

    db.get(
        `SELECT * FROM auth_codes WHERE auth_code = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > datetime('now'))`,
        [auth_code],
        (err, authRow) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            if (!authRow) return res.status(403).json({ error: 'Invalid or expired auth code' });

            db.get(`SELECT COUNT(*) as count FROM registered_phones WHERE auth_code = ?`, [auth_code], (err, countRow) => {
                if (err) return res.status(500).json({ error: 'Database error' });
                if (countRow.count >= authRow.max_users) return res.status(403).json({ error: 'User limit reached' });

                db.run(
                    `INSERT OR IGNORE INTO registered_phones (auth_code, phone_number) VALUES (?, ?)`,
                    [auth_code, phone_number],
                    function(err) {
                        if (err) return res.status(500).json({ error: 'Failed to register' });
                        res.json({ success: true, message: 'Registered successfully', phone_number, auth_code });
                    }
                );
            });
        }
    );
});

/**
 * @swagger
 * /api/mobile/submit-otp:
 *   post:
 *     summary: Submit an OTP received via SMS (mobile/web)
 *     tags: [Mobile]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - auth_code
 *               - phone_number
 *               - otp
 *             properties:
 *               auth_code:
 *                 type: string
 *               phone_number:
 *                 type: string
 *               otp:
 *                 type: string
 *     responses:
 *       200:
 *         description: OTP stored successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 expires_at: { type: string, format: date-time }
 *       400:
 *         description: Missing required fields
 *       403:
 *         description: Phone not registered with this auth code
 *       500:
 *         description: Database error
 */
app.post('/api/mobile/submit-otp', (req, res) => {
    const { auth_code, phone_number, otp } = req.body;
    if (!auth_code || !phone_number || !otp) return res.status(400).json({ error: 'All fields required' });

    db.get(`SELECT * FROM registered_phones WHERE auth_code = ? AND phone_number = ?`, [auth_code, phone_number], (err, row) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!row) return res.status(403).json({ error: 'Phone not registered with this auth code' });

        const expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + 5);

        db.run(
            `INSERT INTO otp_storage (phone_number, otp, expires_at, auth_code) VALUES (?, ?, ?, ?)`,
            [phone_number, otp, expiresAt.toISOString(), auth_code],
            function(err) {
                if (err) return res.status(500).json({ error: 'Failed to store OTP' });
                res.json({ success: true, message: 'OTP stored', expires_at: expiresAt.toISOString() });
            }
        );
    });
});

// ==================== BROWSER EXTENSION ENDPOINTS ====================

/**
 * @swagger
 * /api/extension/validate:
 *   post:
 *     summary: Validate auth code and phone number for extension
 *     tags: [Extension]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - auth_code
 *               - phone_number
 *             properties:
 *               auth_code:
 *                 type: string
 *               phone_number:
 *                 type: string
 *     responses:
 *       200:
 *         description: Valid credentials
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 phone_number: { type: string }
 *       400:
 *         description: Missing auth code or phone number
 *       403:
 *         description: Invalid credentials or expired
 *       500:
 *         description: Database error
 */
app.post('/api/extension/validate', (req, res) => {
    const { auth_code, phone_number } = req.body;
    if (!auth_code || !phone_number) return res.status(400).json({ error: 'Auth code and phone required' });

    db.get(
        `SELECT rp.*, ac.status, ac.expires_at FROM registered_phones rp
         JOIN auth_codes ac ON rp.auth_code = ac.auth_code
         WHERE rp.auth_code = ? AND rp.phone_number = ?
         AND ac.status = 'active' AND (ac.expires_at IS NULL OR ac.expires_at > datetime('now'))`,
        [auth_code, phone_number],
        (err, row) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            if (!row) return res.status(403).json({ error: 'Invalid credentials or expired' });
            res.json({ success: true, message: 'Valid', phone_number: row.phone_number });
        }
    );
});

/**
 * @swagger
 * /api/extension/get-otp:
 *   post:
 *     summary: Retrieve the latest unread OTP for a phone number (extension)
 *     tags: [Extension]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - auth_code
 *               - phone_number
 *             properties:
 *               auth_code:
 *                 type: string
 *               phone_number:
 *                 type: string
 *     responses:
 *       200:
 *         description: OTP retrieved and marked as consumed
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 otp: { type: string }
 *                 received_at: { type: string, format: date-time }
 *                 expires_at: { type: string, format: date-time }
 *       400:
 *         description: Missing auth code or phone number
 *       403:
 *         description: Phone not registered
 *       404:
 *         description: No OTP available
 *       500:
 *         description: Database error
 */
app.post('/api/extension/get-otp', (req, res) => {
    const { auth_code, phone_number } = req.body;
    if (!auth_code || !phone_number) return res.status(400).json({ error: 'Auth code and phone required' });

    db.get(`SELECT * FROM registered_phones WHERE auth_code = ? AND phone_number = ?`, [auth_code, phone_number], (err, row) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!row) return res.status(403).json({ error: 'Phone not registered' });

        db.get(
            `SELECT * FROM otp_storage WHERE phone_number = ? AND consumed = 0 AND expires_at > datetime('now')
             ORDER BY received_at DESC LIMIT 1`,
            [phone_number],
            (err, otpRow) => {
                if (err) return res.status(500).json({ error: 'Database error' });
                if (!otpRow) return res.status(404).json({ error: 'No OTP available', message: 'Enter OTP manually' });

                db.run(`UPDATE otp_storage SET consumed = 1 WHERE id = ?`, [otpRow.id]);
                res.json({ success: true, otp: otpRow.otp, received_at: otpRow.received_at, expires_at: otpRow.expires_at });
            }
        );
    });
});

// ==================== HEALTH ====================

/**
 * @swagger
 * /:
 *   get:
 *     summary: Root endpoint with service info
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Service status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 service: { type: string }
 *                 status: { type: string }
 *                 version: { type: string }
 */
app.get('/', (req, res) => {
    res.json({ service: 'Sand Booking Automation Server', status: 'running', version: '2.0.0' });
});

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Health check endpoint
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Server health status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: string }
 *                 timestamp: { type: string, format: date-time }
 */
app.get('/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

process.on('SIGTERM', () => {
    db.close(() => process.exit(0));
});