const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const User = require("../models/User");
const { protect, adminOnly } = require("../middleware/auth");

const router = express.Router();

const ALLOWED = ["name", "description", "price", "category", "imageUrl", "stock"];

// Keep only the fields we accept
function pickFields(body) {
  const data = {};
  ALLOWED.forEach((key) => {
    if (body && body[key] !== undefined) data[key] = body[key];
  });
  return data;
}

const MAX_IMAGE = 3 * 1024 * 1024; // ~3 MB of text

function badImage(data) {
  if (data.imageUrl === undefined || data.imageUrl === "") return null;
  const v = String(data.imageUrl);
  if (v.startsWith("data:image/")) {
    return v.length > MAX_IMAGE ? "Image is too big" : null;
  }
  return /^https?:\/\//i.test(v) ? null : "imageUrl must be an http(s) link or a photo";
}

function validationMessage(err) {
  return Object.values(err.errors).map((e) => e.message).join(", ");
}

function isOwner(product, user) {
  return product.seller && String(product.seller) === String(user.id);
}

// Rejects bad ids before touching the database
function checkId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid product ID" });
  }
  next();
}

// GET /api/products  (public)
router.get("/", async (req, res) => {
  try {
    const filter = {};
    if (req.query.category) filter.category = req.query.category;
    if (req.query.seller && mongoose.isValidObjectId(req.query.seller)) {
      filter.seller = req.query.seller;
    }
    const products = await Product.find(filter).sort({ createdAt: -1 });
    res.status(200).json(products);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/products/:id  (public)
router.get("/:id", checkId, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.status(200).json(product);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/products  (JWT + admin)
router.post("/", protect, adminOnly, async (req, res) => {
  try {
    const data = pickFields(req.body);
    const imgError = badImage(data);
    if (imgError) return res.status(400).json({ message: imgError });
    const me = await User.findById(req.user.id);
    if (!me) return res.status(401).json({ message: "Account no longer exists" });
    data.seller = me._id;
    data.sellerName = me.shopName || me.name;
    const product = await Product.create(data);
    res.status(201).json(product);
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: validationMessage(err) });
    }
    if (err.name === "CastError") {
      return res.status(400).json({ message: "Invalid value for " + err.path });
    }
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/products/:id  (JWT + admin)
router.put("/:id", protect, adminOnly, checkId, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });
    if (!isOwner(product, req.user)) {
      return res.status(403).json({ message: "You can only edit your own books" });
    }
    const data = pickFields(req.body);
    const imgError = badImage(data);
    if (imgError) return res.status(400).json({ message: imgError });
    product.set(data);
    await product.save();
    res.status(200).json(product);
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: validationMessage(err) });
    }
    if (err.name === "CastError") {
      return res.status(400).json({ message: "Invalid value for " + err.path });
    }
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/products/:id  (JWT + admin)
router.delete("/:id", protect, adminOnly, checkId, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });
    if (!isOwner(product, req.user)) {
      return res.status(403).json({ message: "You can only delete your own books" });
    }
    await product.deleteOne();
    res.status(200).json({ message: "Product deleted" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
