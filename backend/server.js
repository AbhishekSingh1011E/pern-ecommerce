require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { pool } = require("./src/config/db");
const authRoutes    = require("./src/routes/userRoutes");
const productRoutes  = require("./src/routes/product/productRoutes");
const categoryRoutes = require("./src/routes/category/categoryRoutes");
const addressRoutes  = require("./src/routes/address/addressRoutes");
const cartRoutes     = require("./src/routes/cart/cartRoutes");
const orderRoutes    = require("./src/routes/order/orderRoutes");
const paymentRoutes  = require("./src/routes/payment/paymentRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:3000",
  credentials: true,
}));
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (process.env.NODE_ENV !== "production") {
  app.use((req, res, next) => {
    console.log(`${req.method} ${req.path} - ${new Date().toISOString()}`);
    next();
  });
}

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/auth",     authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/addresses",  addressRoutes);
app.use("/api/cart",       cartRoutes);
app.use("/api/orders",     orderRoutes);
app.use("/api/payments",   paymentRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found.` });
});

app.use((err, req, res, next) => {
  console.error("Error:", err.message);
  const statusCode = err.statusCode || 500;
  const message = err.isOperational ? err.message : "Internal server error.";
  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV !== "production" && { stack: err.stack }),
  });
});



app.listen(PORT, () => {
  console.log(`Auth server running on :${PORT} | ENV: ${process.env.NODE_ENV || "development"}`);
});

process.on("SIGTERM", async () => {
  console.log("SIGTERM received. Shutting down...");
  await pool.end();
  process.exit(0);
});
module.exports = app;
