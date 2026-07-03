require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const shortid = require('shortid');
const cors = require('cors');
const http = require('http'); 
const { Server } = require('socket.io');
const rateLimit = require('express-rate-limit');
const useragent = require('useragent');

// --- NEW AUTH IMPORTS ---
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../backend/models/User'); // Import the User blueprint
const Url = require('../backend/models/Url');

// Create a secret key for signing tokens 
// (In a real production app, this goes in a hidden .env file!)
const JWT_SECRET = process.env.JWT_SECRET;

const app = express();

// 2. Create the HTTP server and attach Socket.io
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ["http://localhost:5173", "https://linksnap-roan.vercel.app"],
    methods: ["GET", "POST"]
  }
});

app.use(cors({
    origin: ["http://localhost:5173", "https://linksnap-roan.vercel.app"]
}));
app.use(express.json()); 

// 3. Listen for connections
io.on('connection', (socket) => {
  console.log('A dashboard user connected! 🟢');
  
  socket.on('disconnect', () => {
    console.log('User disconnected 🔴');
  });
});

// 1. Define your database connection string
// Note: This assumes you have MongoDB running locally. 


// 2. Connect to the database
mongoose.connect(process.env.MONGO_URI)

  // ==========================================
//           AUTHENTICATION ROUTES
// ==========================================

// Route: Register a new user
// Route: Register a new user
app.post('/api/register', async (req, res) => {
  // 1. Extract username from the request body
  const { username, email, password } = req.body; 

  try {
    let user = await User.findOne({ email });
    if (user) return res.status(400).json({ error: 'Email already exists.' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 2. Save the username to the database
    user = new User({
      username, 
      email,
      password: hashedPassword
    });
    await user.save();

    // 3. Pack the username INSIDE the token!
    const token = jwt.sign({ userId: user._id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    
    res.json({ token, message: 'User registered successfully!' });
  } catch (err) {
    res.status(500).json({ error: 'Server error during registration.' });
  }
});

// Route: Login an existing user
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: 'Invalid email or password.' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: 'Invalid email or password.' });

    // 4. Pack the username INSIDE the token here too!
    const token = jwt.sign({ userId: user._id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    
    res.json({ token, message: 'Logged in successfully!' });
  } catch (err) {
    res.status(500).json({ error: 'Server error during login.' });
  }
});

// Define the rate limit rule
const createLinkLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute window
  max: 5, // Limit each IP to 5 requests per window
  message: { error: 'Too many links created from this IP. Please wait 60 seconds.' },
  standardHeaders: true, 
  legacyHeaders: false,
});

app.post('/api/shorten', createLinkLimiter, async (req, res) => {
  // 1. Extract expiresAt along with longUrl, customAlias, and token
  const { longUrl, customAlias, token, expiresAt } = req.body; 

  try {
    let userId = null;
    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET);
      userId = decoded.userId;
    }

    let urlCode = customAlias || shortid.generate();
    
    const existing = await Url.findOne({ urlCode });
    if (existing) return res.status(400).json({ error: 'Alias taken!' });

    const url = new Url({
      urlCode,
      longUrl,
      shortUrl: `${process.env.BASE_URL || 'http://localhost:5000'}/${urlCode}`,
      user: userId,
      clicks: 0,
      // 2. Pass the expiration date to the database record
      expiresAt: expiresAt ? new Date(expiresAt) : null 
    });

    await url.save();
    res.json(url);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Route: Redirect and log rich analytics
app.get('/:code', async (req, res) => {
  try {
    const url = await Url.findOne({ urlCode: req.params.code });

    if (url) {
      // Check expiration first
      if (url.expiresAt && new Date() > new Date(url.expiresAt)) {
        return res.status(410).send(`
          <div style="font-family: sans-serif; text-align: center; padding: 50px;">
            <h1 style="color: #ef4444; font-size: 48px;">⚠️ This Link Has Expired</h1>
            <p style="color: #64748b; font-size: 18px;">This short URL is no longer active.</p>
          </div>
        `);
      }

      // 1. 🔥 EXTRACT RICH ANALYTICS DATA 🔥
      const reqUserAgent = req.headers['user-agent'] || '';
      const agent = useragent.parse(reqUserAgent);
      
      const clickData = {
        browser: agent.family,                     // e.g., "Chrome", "Safari"
        os: agent.os.family,                       // e.g., "Windows", "iOS"
        device: reqUserAgent.includes('Mobile') || reqUserAgent.includes('Android') ? 'Mobile' : 'Desktop',
        ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1'
      };

      // 2. Increment clicks AND push the log into the array
      url.clicks++;
      url.analytics.push(clickData);
      
      await url.save();
      
      // 3. Broadcast the whole updated object (including analytics) via Socket.io
      io.emit('url_updated', url);

      return res.redirect(url.longUrl);
    } else {
      return res.status(404).json('No URL found');
    }
  } catch (err) {
    console.error(err);
    res.status(500).json('Server error');
  }
});


app.get('/test', (req, res) => {
  res.send('Server is up and running!');
});

app.get('/api/urls', async (req, res) => {
  const { userId } = req.query; // Get userId from the frontend request

  try {
    // If no user is logged in, return all links (or empty, your choice!)
    const query = userId ? { user: userId } : {}; 
    const urls = await Url.find(query).sort({ date: -1 });
    res.json(urls);
  } catch (err) {
    res.status(500).json('Server error');
  }
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});