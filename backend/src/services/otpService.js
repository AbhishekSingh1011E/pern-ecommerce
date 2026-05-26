const crypto = require("crypto");
const { query } = require("../config/db");

const OTP_EXPIRY = parseInt(process.env.OTP_EXPIRY_MINUTES) || 5;
const OTP_LENGTH = parseInt(process.env.OTP_LENGTH) || 6;
const MAX_ATTEMPTS = parseInt(process.env.MAX_OTP_ATTEMPTS) || 5;

const generateOTP = () => {
  const digits = crypto.randomInt(10 ** (OTP_LENGTH - 1), 10 ** OTP_LENGTH);
  return digits.toString();
};

const createOTP = async (userId, type) => {
  await query(
    `UPDATE otps SET is_used = TRUE 
     WHERE user_id = $1 AND otp_type = $2 AND is_used = FALSE`,
    [userId, type]
  );

  const otpCode = generateOTP();
  const expiresAt = new Date(Date.now() + OTP_EXPIRY * 60 * 1000);

  await query(
    `INSERT INTO otps (user_id, otp_code, otp_type, expires_at) 
     VALUES ($1, $2, $3, $4)`,
    [userId, otpCode, type, expiresAt]
  );

  return otpCode;
};

const verifyOTP = async (userId, otpCode, type) => {
  const result = await query(
    `SELECT * FROM otps 
     WHERE user_id = $1 AND otp_type = $2 AND is_used = FALSE
     ORDER BY created_at DESC LIMIT 1`,
    [userId, type]
  );

  if (result.rows.length === 0) {
    return { valid: false, message: "No active OTP found. Request a new one." };
  }

  const otp = result.rows[0];

  if (new Date() > new Date(otp.expires_at)) {
    await query(`UPDATE otps SET is_used = TRUE WHERE id = $1`, [otp.id]);
    return { valid: false, message: "OTP has expired. Request a new one." };
  }

  if (otp.attempts >= MAX_ATTEMPTS) {
    await query(`UPDATE otps SET is_used = TRUE WHERE id = $1`, [otp.id]);
    return { valid: false, message: "Too many failed attempts. Request a new OTP." };
  }

  if (otp.otp_code !== otpCode) {
    await query(`UPDATE otps SET attempts = attempts + 1 WHERE id = $1`, [otp.id]);
    const remaining = MAX_ATTEMPTS - otp.attempts - 1;
    return { valid: false, message: `Invalid OTP. ${remaining} attempt(s) remaining.` };
  }

  await query(`UPDATE otps SET is_used = TRUE WHERE id = $1`, [otp.id]);
  return { valid: true, message: "OTP verified successfully." };
};

module.exports = { generateOTP, createOTP, verifyOTP };