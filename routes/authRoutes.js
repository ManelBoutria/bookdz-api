const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { protect, fetchAuth0Profile } = require("../middleware/auth");
const { loginLimiter } = require("../middleware/rateLimiters");

const router = express.Router();

function publicUser(u) {
  return {
    id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    phone: u.phone || "",
    address: u.address || "",
    shopName: u.shopName || "",
    provider: u.provider || "local",
  };
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, phone, shopName, role } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({ message: "name, email and password are required" });
    }
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: "Email already registered" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    // Anyone can sign up as a buyer ("customer") or as a seller ("admin").
    // A seller can only manage the books they own (see productRoutes).
    const wantsSeller = role === "seller" || role === "admin";
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: wantsSeller ? "admin" : "customer",
      phone: phone || "",
      shopName: wantsSeller ? shopName || "" : "",
    });

    res.status(201).json({
      message: "User registered successfully",
      user: publicUser(user),
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "Email already registered" });
    }
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/auth/login
router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ message: "email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    const valid =
      user && user.passwordHash && (await bcrypt.compare(password, user.passwordHash));
    if (!valid) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.status(200).json({
      message: "Login successful",
      token,
      user: publicUser(user),
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/auth/auth0  { accessToken, role }
// Google sign-in: the app gets an Auth0 token, we swap it for our own JWT
router.post("/auth0", loginLimiter, async (req, res) => {
  try {
    const { accessToken, role } = req.body || {};
    if (!accessToken) return res.status(400).json({ message: "accessToken is required" });

    const profile = await fetchAuth0Profile(accessToken);
    if (!profile || !profile.email) {
      return res.status(401).json({ message: "Invalid Google/Auth0 token" });
    }

    const wantsSeller = role === "seller" || role === "admin";
    let user = await User.findOne({ email: profile.email.toLowerCase() });
    if (!user) {
      user = await User.create({
        name: profile.name || profile.nickname || profile.email,
        email: profile.email,
        passwordHash: "",
        role: wantsSeller ? "admin" : "customer",
        provider: "google",
      });
    }

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });
    res.status(200).json({ message: "Login successful", token, user: publicUser(user) });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/auth/me  (protected: works with a JWT or an OAuth2 access token)
router.get("/me", protect, async (req, res) => {
  try {
    if (req.user.provider !== "local") return res.status(200).json({ user: req.user });
    const user = await User.findById(req.user.id);
    if (!user) return res.status(401).json({ message: "Account no longer exists" });
    res.status(200).json({ user: publicUser(user) });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/auth/me  (edit my profile)
router.put("/me", protect, async (req, res) => {
  try {
    if (req.user.provider !== "local") {
      return res.status(403).json({ message: "Profile editing needs a BookDZ account" });
    }
    const user = await User.findById(req.user.id);
    if (!user) return res.status(401).json({ message: "Account no longer exists" });

    const { name, phone, address, shopName, password } = req.body || {};
    if (name !== undefined) {
      if (!String(name).trim()) return res.status(400).json({ message: "name cannot be empty" });
      user.name = name;
    }
    if (phone !== undefined) user.phone = phone;
    if (address !== undefined) user.address = address;
    if (shopName !== undefined && user.role === "admin") user.shopName = shopName;
    if (password) {
      if (String(password).length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }
      user.passwordHash = await bcrypt.hash(password, 10);
    }
    await user.save();
    res.status(200).json({ user: publicUser(user) });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
