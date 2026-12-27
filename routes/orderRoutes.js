const express = require("express");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Product = require("../models/Product");
const User = require("../models/User");
const { protect, adminOnly, customerOnly } = require("../middleware/auth");

const router = express.Router();

// POST /api/orders  (buyer)  { items:[{productId, qty}], phone, note }
// Creates one order per seller.
router.post("/", protect, customerOnly, async (req, res) => {
  try {
    const { items, phone, note } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "Your cart is empty" });
    }
    const buyer = await User.findById(req.user.id);
    if (!buyer) return res.status(401).json({ message: "Account no longer exists" });
    const contact = String(phone || buyer.phone || "").trim();
    if (!contact) {
      return res.status(400).json({ message: "A phone number is required so the seller can reach you" });
    }

    const bySeller = {};
    for (const it of items) {
      const qty = Math.floor(Number(it.qty));
      if (!mongoose.isValidObjectId(it.productId) || !(qty >= 1)) {
        return res.status(400).json({ message: "Invalid item in cart" });
      }
      const product = await Product.findById(it.productId);
      if (!product) return res.status(400).json({ message: "A book in your cart no longer exists" });
      if (!product.seller) return res.status(400).json({ message: `"${product.name}" has no seller` });
      if (product.stock < qty) {
        return res.status(400).json({ message: `Only ${product.stock} left of "${product.name}"` });
      }
      const key = String(product.seller);
      (bySeller[key] = bySeller[key] || []).push({ product, qty });
    }

    const created = [];
    for (const sellerId of Object.keys(bySeller)) {
      const seller = await User.findById(sellerId);
      const lines = bySeller[sellerId];
      const orderItems = lines.map(({ product, qty }) => ({
        product: product._id,
        name: product.name,
        price: product.price,
        qty,
        imageUrl: product.imageUrl && !product.imageUrl.startsWith("data:") ? product.imageUrl : "",
      }));
      const order = await Order.create({
        buyer: buyer._id,
        seller: sellerId,
        buyerName: buyer.name,
        buyerEmail: buyer.email,
        buyerPhone: contact,
        sellerName: seller ? seller.shopName || seller.name : "",
        note: note || "",
        items: orderItems,
        total: orderItems.reduce((s, i) => s + i.price * i.qty, 0),
      });
      for (const { product, qty } of lines) {
        product.stock = product.stock - qty;
        await product.save();
      }
      created.push(order);
    }
    if (!buyer.phone) {
      buyer.phone = contact;
      await buyer.save();
    }
    res.status(201).json({ orders: created });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/orders  → buyer: my orders, seller: orders received
router.get("/", protect, async (req, res) => {
  try {
    if (req.user.provider !== "local") return res.status(200).json([]);
    const filter = req.user.role === "admin" ? { seller: req.user.id } : { buyer: req.user.id };
    if (req.query.status === "new" || req.query.status === "processed") {
      filter.status = req.query.status;
    }
    res.status(200).json(await Order.find(filter).sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

async function loadMine(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ message: "Invalid order ID" });
    return null;
  }
  const order = await Order.findById(req.params.id);
  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return null;
  }
  if (String(order.seller) !== String(req.user.id)) {
    res.status(403).json({ message: "This order is not yours" });
    return null;
  }
  return order;
}

// PATCH /api/orders/:id  (seller)  { status: "new" | "processed" }
router.patch("/:id", protect, adminOnly, async (req, res) => {
  try {
    const status = (req.body || {}).status;
    if (status !== "new" && status !== "processed") {
      return res.status(400).json({ message: "status must be new or processed" });
    }
    const order = await loadMine(req, res);
    if (!order) return;
    order.status = status;
    await order.save();
    res.status(200).json(order);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/orders/:id  (seller)
router.delete("/:id", protect, adminOnly, async (req, res) => {
  try {
    const order = await loadMine(req, res);
    if (!order) return;
    await order.deleteOne();
    res.status(200).json({ message: "Order deleted" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
