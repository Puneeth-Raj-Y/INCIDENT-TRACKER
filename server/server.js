require('dotenv').config();
const connectDB = require('./src/config/db');
const app = require('./src/app');

// Port: PORT env var, else the spec default 5000.
// If 5000 is already in use, set PORT=5001 in server/.env instead.
const PORT = process.env.PORT || 5000;

connectDB();
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
