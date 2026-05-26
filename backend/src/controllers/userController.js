const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { query } = require("../config/db");
const { sendResponse, asyncHandler, ApiError } = require("../utils/helper");
const { generateTokens, storeRefreshToken } = require("../middleware/auth");
const { createOTP, verifyOTP } = require("../services/otpService");
const { sendOTPEmail } = require("../services/emailService");



const register = asyncHandler(async (req, res) => {
  const { email, password, fullName, phone } = req.body;

  if (!email || !password || !fullName) {
    return sendResponse(res, 400, false, "Email, password, and full name are required.");
  }
  if (password.length < 8) {
    return sendResponse(res, 400, false, "Password must be at least 8 characters.");
  }

  const existing = await query(`SELECT id FROM users WHERE email = $1`, [email.toLowerCase()]);
  if (existing.rows.length > 0) {
    return sendResponse(res, 409, false, "Email already registered.");
  }

  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(password, salt);

  const result = await query(
    `INSERT INTO users (email, password_hash, full_name, phone) 
     VALUES ($1, $2, $3, $4) RETURNING id, email, full_name`,
    [email.toLowerCase(), passwordHash, fullName, phone || null]
  );
const user = result.rows[0];

  const otp = await createOTP(user.id, "verify_email");
  await sendOTPEmail(user.email, user.full_name, otp, "verify_email");

  return sendResponse(res, 201, true, "Registration successful. Check email for verification OTP.", {
    userId: user.id,
    email: user.email,
  });
});

const verifyEmail = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return sendResponse(res, 400, false, "Email and OTP are required.");
  }

  const userResult = await query(`SELECT id, full_name FROM users WHERE email = $1`, [email.toLowerCase()]);
  if (userResult.rows.length === 0) {
    return sendResponse(res, 404, false, "User not found.");
  }

  const user = userResult.rows[0];
  const otpResult = await verifyOTP(user.id, otp, "verify_email");

  if (!otpResult.valid) {
    return sendResponse(res, 400, false, otpResult.message);
  }

  await query(`UPDATE users SET is_verified = TRUE WHERE id = $1`, [user.id]);
  return sendResponse(res, 200, true, "Email verified successfully. You can now login.");
});


const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return sendResponse(res, 400, false, "Email and password are required.");
  }

  const result = await query(
    `SELECT id, email, full_name, password_hash, is_verified, is_active, login_attempts, locked_until 
     FROM users WHERE email = $1`,
    [email.toLowerCase()]
  );

  if (result.rows.length === 0) {
    return sendResponse(res, 401, false, "Invalid email or password.");
  }

  const user = result.rows[0];

  if (user.locked_until && new Date() < new Date(user.locked_until)) {
    const minutesLeft = Math.ceil((new Date(user.locked_until) - new Date()) / 60000);
    return sendResponse(res, 423, false, `Account locked. Try again in ${minutesLeft} minute(s).`);
  }

  if (!user.is_active) {
    return sendResponse(res, 403, false, "Account is deactivated. Contact support.");
  }
 const isMatch = await bcrypt.compare(password, user.password_hash);

  if (!isMatch) {
    const newAttempts = user.login_attempts + 1;
    if (newAttempts >= 5) {
      await query(
        `UPDATE users SET login_attempts = $1, locked_until = NOW() + INTERVAL '15 minutes' WHERE id = $2`,
        [newAttempts, user.id]
      );
      return sendResponse(res, 423, false, "Too many failed attempts. Account locked for 15 minutes.");
    }
    await query(`UPDATE users SET login_attempts = $1 WHERE id = $2`, [newAttempts, user.id]);
    return sendResponse(res, 401, false, `Invalid password. ${5 - newAttempts} attempt(s) remaining.`);
  }

  if (!user.is_verified) {
    const otp = await createOTP(user.id, "verify_email");
    await sendOTPEmail(user.email, user.full_name, otp, "verify_email");
    return sendResponse(res, 403, false, "Email not verified. A new verification OTP has been sent.");
  }

  await query(
    `UPDATE users SET login_attempts = 0, locked_until = NULL, last_login = NOW() WHERE id = $1`,
    [user.id]
  );
  const { accessToken, refreshToken } = generateTokens(user.id);
  await storeRefreshToken(user.id, refreshToken, req);

  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return sendResponse(res, 200, true, "Login successful.", {
    accessToken,
    user: { id: user.id, email: user.email, fullName: user.full_name },
  });
});


const requestLoginOTP = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!email) return sendResponse(res, 400, false, "Email is required.");

  const result = await query(
    `SELECT id, email, full_name, is_active FROM users WHERE email = $1`,
    [email.toLowerCase()]
  );
  if (result.rows.length === 0) {
    return sendResponse(res, 200, true, "If account exists, OTP has been sent to your email.");
  }

  const user = result.rows[0];
  if (!user.is_active) {
    return sendResponse(res, 200, true, "If account exists, OTP has been sent to your email.");
  }

  const otp = await createOTP(user.id, "login");
  await sendOTPEmail(user.email, user.full_name, otp, "login");

  return sendResponse(res, 200, true, "If account exists, OTP has been sent to your email.");
});


const verifyLoginOTP = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) return sendResponse(res, 400, false, "Email and OTP are required.");

  const result = await query(
    `SELECT id, email, full_name, is_verified, is_active FROM users WHERE email = $1`,
    [email.toLowerCase()]
  );

  if (result.rows.length === 0) return sendResponse(res, 401, false, "Invalid credentials.");

  const user = result.rows[0];
  const otpResult = await verifyOTP(user.id, otp, "login");

  if (!otpResult.valid) return sendResponse(res, 400, false, otpResult.message);

  if (!user.is_verified) {
    await query(`UPDATE users SET is_verified = TRUE WHERE id = $1`, [user.id]);
  }

  await query(
    `UPDATE users SET login_attempts = 0, locked_until = NULL, last_login = NOW() WHERE id = $1`,
    [user.id]
  );
   const { accessToken, refreshToken } = generateTokens(user.id);
  await storeRefreshToken(user.id, refreshToken, req);

  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return sendResponse(res, 200, true, "OTP login successful.", {
    accessToken,
    user: { id: user.id, email: user.email, fullName: user.full_name },
  });
});
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!email) return sendResponse(res, 400, false, "Email is required.");

  const result = await query(
    `SELECT id, email, full_name FROM users WHERE email = $1`,
    [email.toLowerCase()]
  );

  if (result.rows.length === 0) {
    return sendResponse(res, 200, true, "If account exists, a reset OTP has been sent.");
  }

  const user = result.rows[0];

  await query(
    `INSERT INTO password_resets (user_id, ip_address) VALUES ($1, $2)`,
    [user.id, req.ip]
  );

  const otp = await createOTP(user.id, "reset_password");
  await sendOTPEmail(user.email, user.full_name, otp, "reset_password");

  return sendResponse(res, 200, true, "If account exists, a reset OTP has been sent.");
});


const resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return sendResponse(res, 400, false, "Email, OTP, and new password are required.");
  }
  if (newPassword.length < 8) {
    return sendResponse(res, 400, false, "New password must be at least 8 characters.");
  }

  const result = await query(`SELECT id, email FROM users WHERE email = $1`, [email.toLowerCase()]);
  if (result.rows.length === 0) return sendResponse(res, 400, false, "Invalid request.");

  const user = result.rows[0];
  const otpResult = await verifyOTP(user.id, otp, "reset_password");

  if (!otpResult.valid) return sendResponse(res, 400, false, otpResult.message);

  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(newPassword, salt);

  await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, user.id]);
  await query(`UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = $1`, [user.id]);
  await query(
    `UPDATE password_resets SET is_completed = TRUE 
     WHERE user_id = $1 AND is_completed = FALSE`,
    [user.id]
  );
   return sendResponse(res, 200, true, "Password reset successful. Please login with your new password.");
});


const refreshAccessToken = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken || req.body?.refreshToken;

  if (!token) return sendResponse(res, 401, false, "Refresh token not found.");

  try {
    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    const result = await query(
      `SELECT * FROM refresh_tokens 
       WHERE token_hash = $1 AND user_id = $2 AND is_revoked = FALSE AND expires_at > NOW()`,
      [tokenHash, decoded.userId]
    );

    if (result.rows.length === 0) {
      return sendResponse(res, 401, false, "Invalid or revoked refresh token.");
    }

    await query(`UPDATE refresh_tokens SET is_revoked = TRUE WHERE token_hash = $1`, [tokenHash]);

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(decoded.userId);
    await storeRefreshToken(decoded.userId, newRefreshToken, req);
 res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return sendResponse(res, 200, true, "Token refreshed.", { accessToken });
  } catch (error) {
    return sendResponse(res, 401, false, "Invalid refresh token.");
  }
});

const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await query(`UPDATE refresh_tokens SET is_revoked = TRUE WHERE token_hash = $1`, [tokenHash]);
  }
  res.clearCookie("refreshToken");
  return sendResponse(res, 200, true, "Logged out successfully.");
});

const logoutAll = asyncHandler(async (req, res) => {
  await query(`UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = $1`, [req.user.id]);
  res.clearCookie("refreshToken");
  return sendResponse(res, 200, true, "Logged out from all devices.");
});

const getProfile = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, email, full_name, phone, is_verified, last_login, created_at 
     FROM users WHERE id = $1`,
    [req.user.id]
  );
  return sendResponse(res, 200, true, "Profile fetched.", result.rows[0]);
});
module.exports = {
  register, verifyEmail, login, requestLoginOTP, verifyLoginOTP,
  forgotPassword, resetPassword, refreshAccessToken,
  logout, logoutAll, getProfile,
};