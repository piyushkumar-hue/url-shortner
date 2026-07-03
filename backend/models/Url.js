const mongoose = require('mongoose');

const urlSchema = new mongoose.Schema({
  urlCode: String,
  longUrl: String,
  shortUrl: String,
  user: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: false 
  },
  clicks: { type: Number, required: true, default: 0 },
  date: { type: String, default: Date.now },
  expiresAt: { type: Date, required: false },
  
  // 🔥 NEW: Array to log detailed analytics for every click
  analytics: [{
    timestamp: { type: Date, default: Date.now },
    browser: String,
    os: String,
    device: String,
    ip: String
  }]
});

module.exports = mongoose.model('Url', urlSchema);