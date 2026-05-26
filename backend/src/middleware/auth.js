const jwt = require("jsonwebtoken");
const { query } = require("../config/db");
const { sendResponse } = require("../utils/helper");

const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { userId },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRY || "15m" }
  );

  const refreshToken = jwt.sign(
    { userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRY || "7d" }
  );

  return { accessToken, refreshToken };
};

const storeRefreshToken = async (userId, refreshToken, req) => {
  const crypto = require("crypto");
  const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const deviceInfo = req.headers["user-agent"] || "unknown";
  const ipAddress = req.ip || req.connection.remoteAddress;

  const expiryMs = parseExpiry(process.env.JWT_REFRESH_EXPIRY || "7d");
  const expiresAt = new Date(Date.now() + expiryMs);

  await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, device_info, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, tokenHash, deviceInfo, ipAddress, expiresAt]
  );
};

const parseExpiry = (expiry) => {
  const match = expiry.match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const num = parseInt(match[1]);
  const unit = match[2];
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return num * (multipliers[unit] || 86400000);
};

const protect = async (req, res, next) => {
  let token = null;

  if (req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  } else if (req.cookies?.accessToken) {
    token = req.cookies.accessToken;
  }

  if (!token) {
    return sendResponse(res, 401, false, "Not authorized. No token provided.");
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

    const result = await query(
      `SELECT id, email, full_name, role, is_verified, is_active FROM users WHERE id = $1`,
      [decoded.userId]
    );

    if (result.rows.length === 0) {
      return sendResponse(res, 401, false, "User not found.");
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return sendResponse(res, 403, false, "Account is deactivated.");
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return sendResponse(res, 401, false, "Token expired. Please refresh.");
    }
    return sendResponse(res, 401, false, "Invalid token.");
  }
};

module.exports = { generateTokens, storeRefreshToken, protect };