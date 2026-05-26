const express = require("express");
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/auth");
const {
  register, verifyEmail, login, requestLoginOTP, verifyLoginOTP,
  forgotPassword, resetPassword, refreshAccessToken,
  logout, logoutAll, getProfile,
} = require("../controllers/userController");

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: "Too many attempts. Try again after 15 minutes." },
});

const otpLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 5,
  message: { success: false, message: "Too many OTP requests. Wait 5 minutes." },
});

router.post("/register",          authLimiter, register);
router.post("/verify-email",      authLimiter, verifyEmail);
router.post("/login",             authLimiter, login);
router.post("/login/request-otp", otpLimiter,  requestLoginOTP);
router.post("/login/verify-otp",  authLimiter, verifyLoginOTP);
router.post("/forgot-password",   otpLimiter,  forgotPassword);
router.post("/reset-password",    authLimiter, resetPassword);
router.post("/refresh-token",     refreshAccessToken);

router.post("/logout",            protect, logout);
router.post("/logout-all",        protect, logoutAll);
router.get("/profile",            protect, getProfile);

module.exports = router;